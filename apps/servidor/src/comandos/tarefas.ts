import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import type { CodigoErro, Comando, EventoEscritorio, RespostaComando, ResultadoTarefa } from '@firma/contrato';
import type { criarNormalizador } from '../normalizador/normalizador.ts';
import type { Projeto } from './projetos.ts';

const MAX_AO_MESMO_TEMPO = 2;
const PRAZO_MS = 10 * 60_000;
const GUARDA_MS = 10 * 60_000;
const PACIENCIA_MS = 5000;
/** Saiu, mas alguém que ele abriu ainda segura a saída: não se espera mais que isto. */
const SAIDA_ABERTA_MS = 1000;
const MAX_SAIDA = 4 * 1024 * 1024;
const MAX_RESPOSTAS = 200;

/**
 * Fixos (BASE §10). `--setting-sources user` é o que impede o gancho e o apiKeyHelper do repositório de rodar.
 * `--disallowedTools` aceita vários valores e engoliria o que viesse depois: o texto vai pela entrada padrão.
 */
const argumentos = (sessaoId: string): string[] => [
  '-p', '--session-id', sessaoId, '--setting-sources', 'user', '--safe-mode', '--disable-slash-commands', '--strict-mcp-config',
  '--permission-mode', 'dontAsk', '--max-budget-usd', '0.50', '--output-format', 'json', '--model', 'haiku',
  '--tools', 'Read,Grep,Glob', '--disallowedTools', 'Read(**/.env*)',
];

interface Tarefa {
  id: string; processo: ChildProcess; situacao: ResultadoTarefa['situacao']; comecou: number; saida: Buffer[]; bytes: number;
  /** Quando e por que recebeu SIGINT. */
  parando: { em: number; porque: 'usuario' | 'prazo'; insistiu: boolean } | null;
  saiuEm: number | null; acabou: number; texto: string | null; custoUsd: number | null;
}

/** O que interessa do JSON de `claude -p`. Qualquer coisa fora do esperado é falha, sem dizer qual. */
function lerResposta(saida: Buffer[]): { texto: string | null; custoUsd: number | null } {
  let r: Record<string, unknown>;
  try { r = Object(JSON.parse(Buffer.concat(saida).toString('utf8'))) as Record<string, unknown>; } catch { return { texto: null, custoUsd: null }; }
  const custo = r.total_cost_usd;
  return {
    // Texto puro: sai o que é invisível ou inverte a leitura; ficam quebra de linha, tabulação e o elo dos emojis.
    texto: r.is_error !== true && typeof r.result === 'string' ? r.result.replace(/[^\P{C}\n\t\u200d]/gu, '') : null,
    custoUsd: typeof custo === 'number' && Number.isFinite(custo) && custo >= 0 ? custo : null,
  };
}

export type Tarefas = ReturnType<typeof criarTarefas>;

export function criarTarefas(opcoes: { projetos: Projeto[]; normalizador: ReturnType<typeof criarNormalizador>; publicar: (eventos: EventoEscritorio[]) => void; agora: () => number }) {
  const { normalizador: n, publicar, agora } = opcoes;
  const tarefas = new Map<string, Tarefa>(), respostas = new Map<string, Promise<RespostaComando>>();
  let nascendo = 0, fechando = false;

  const rodando = () => [...tarefas.values()].filter((t) => t.situacao === 'rodando');
  const recusa = (comandoId: string, codigo: CodigoErro, mensagem: string): RespostaComando => ({ aceito: false, comandoId, erro: { codigo, mensagem } });

  /** Só alcança processo que este servidor criou: o sinal vai pelo próprio objeto do processo, nunca por número. */
  const pararProcesso = (t: Tarefa, porque: 'usuario' | 'prazo') => { t.parando = { em: agora(), porque, insistiu: false }; t.processo.kill('SIGINT'); };

  const concluir = (t: Tarefa) => {
    if (t.situacao !== 'rodando') return;
    t.acabou = agora();
    if (t.parando?.porque === 'usuario') { t.situacao = 'parada'; publicar(n.fechou(t.id, t.acabou, 'parado')); return; }
    const { texto, custoUsd } = lerResposta(t.saida), certo = t.parando === null && t.processo.exitCode === 0 && t.bytes <= MAX_SAIDA && texto !== null;
    t.situacao = certo ? 'terminou' : 'falhou'; t.texto = certo ? texto : null; t.custoUsd = custoUsd; t.saida = [];
    publicar(n.entregou(t.id, custoUsd, certo, t.acabou));
  };

  const criar = async (c: Extract<Comando, { tipo: 'tarefa.criar' }>): Promise<RespostaComando> => {
    const projeto = opcoes.projetos.find((p) => p.id === c.projetoId);
    if (!projeto || !statSync(projeto.caminho, { throwIfNoEntry: false })?.isDirectory()) return recusa(c.comandoId, 'nao_encontrado', 'projeto não encontrado: confira ~/.firma/projetos.json');
    if (rodando().length + nascendo >= MAX_AO_MESMO_TEMPO) return recusa(c.comandoId, 'limite', `já há ${MAX_AO_MESMO_TEMPO} tarefas rodando`);
    nascendo++;
    const id = randomUUID(), processo = spawn('claude', argumentos(id), { cwd: projeto.caminho });
    const t: Tarefa = { id, processo, situacao: 'rodando', comecou: agora(), saida: [], bytes: 0, parando: null, saiuEm: null, acabou: 0, texto: null, custoUsd: null };
    processo.stdout.on('data', (pedaco: Buffer) => { t.bytes += pedaco.length; if (t.bytes <= MAX_SAIDA) t.saida.push(pedaco); });
    // Jogado fora: pode citar o pedido ou um arquivo. Precisa ser lido para o processo não travar.
    processo.stderr.resume();
    processo.stdin.on('error', () => {});
    processo.on('exit', () => { t.saiuEm = agora(); });
    processo.on('close', () => concluir(t));
    const nasceu = await new Promise<boolean>((pronto) => { processo.once('spawn', () => pronto(true)); processo.on('error', () => pronto(false)); });
    nascendo--;
    if (!nasceu) return recusa(c.comandoId, 'falha_interna', 'não consegui abrir o claude: ele está instalado e no PATH?');
    tarefas.set(id, t);
    publicar(n.lancou(id, projeto.caminho, c.texto, t.comecou));
    processo.stdin.end(c.texto);
    // O servidor começou a fechar enquanto este nascia.
    if (fechando) pararProcesso(t, 'usuario');
    return { aceito: true, comandoId: c.comandoId, agenteId: id };
  };

  const parar = (c: Extract<Comando, { tipo: 'agente.parar' }>): RespostaComando => {
    const t = tarefas.get(c.agenteId);
    if (!t) return recusa(c.comandoId, 'nao_encontrado', 'só dá para parar tarefa criada pelo escritório');
    if (t.situacao === 'parada' || t.parando?.porque === 'usuario') return recusa(c.comandoId, 'conflito', 'esta tarefa já foi parada');
    if (t.situacao !== 'rodando') { tarefas.delete(t.id); publicar(n.fechou(t.id, agora(), t.situacao === 'terminou' ? 'terminou' : 'falhou')); }
    else if (t.parando) t.parando.porque = 'usuario';
    else pararProcesso(t, 'usuario');
    return { aceito: true, comandoId: c.comandoId, agenteId: t.id };
  };

  const relogio = () => {
    const em = agora();
    for (const t of tarefas.values()) {
      if (t.situacao !== 'rodando') {
        if (em - t.acabou > GUARDA_MS) { tarefas.delete(t.id); if (t.situacao !== 'parada') publicar(n.fechou(t.id, em, t.situacao)); }
      } else if (t.saiuEm !== null) { if (em - t.saiuEm > SAIDA_ABERTA_MS) concluir(t); }
      else if (t.parando === null) { if (em - t.comecou > PRAZO_MS) pararProcesso(t, 'prazo'); }
      else if (!t.parando.insistiu && em - t.parando.em > PACIENCIA_MS) { t.parando.insistiu = true; t.processo.kill('SIGTERM'); }
    }
  };

  return {
    lancada: (sessaoId: string): boolean => tarefas.has(sessaoId),
    /** Mesmo comandoId devolve a mesma resposta, sem executar de novo, mesmo que os dois cheguem juntos. */
    executar(c: Comando): Promise<RespostaComando> {
      const antes = respostas.get(c.comandoId);
      if (antes) return antes;
      const resposta = c.tipo === 'pedido.responder' ? Promise.resolve(recusa(c.comandoId, 'nao_disponivel', 'responda no terminal: pela tela, só na próxima versão'))
        : fechando ? Promise.resolve(recusa(c.comandoId, 'nao_disponivel', 'o servidor está fechando'))
        : c.tipo === 'tarefa.criar' ? criar(c) : Promise.resolve(parar(c));
      respostas.set(c.comandoId, resposta);
      if (respostas.size > MAX_RESPOSTAS) respostas.delete(respostas.keys().next().value!);
      return resposta;
    },
    resultado(agenteId: string): ResultadoTarefa | null {
      const t = tarefas.get(agenteId);
      return t ? { agenteId: t.id, situacao: t.situacao, texto: t.texto, custoUsd: t.custoUsd } : null;
    },
    /** Prazo, insistência e limpeza. Chame a cada ciclo. */
    relogio,
    /** Segundo Ctrl+C: não espera os 5 s. */
    apressar(): void { for (const t of rodando()) if (t.parando) t.parando.em = -Infinity; },
    /** Para o que o servidor criou. `teimosas` = as que continuaram vivas mesmo depois do SIGTERM. */
    async encerrar(): Promise<{ paradas: number; teimosas: number }> {
      fechando = true;
      const vivas = rodando(), limite = agora() + PACIENCIA_MS + 3000;
      for (const t of vivas) if (!t.parando) pararProcesso(t, 'usuario');
      while (nascendo + rodando().length > 0 && agora() < limite) { relogio(); await new Promise((r) => { setTimeout(r, 50); }); }
      return { paradas: vivas.filter((t) => t.situacao !== 'rodando').length, teimosas: rodando().length };
    },
  };
}
