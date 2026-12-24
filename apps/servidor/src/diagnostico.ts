/**
 * npm run diagnostico                      o que o leitor acha nesta máquina
 * npm run diagnostico -- --acompanhar      conta cada mudança até Ctrl+C (ou por N segundos: --acompanhar 60)
 * A saída pode ser colada em público: sem conversa, título, projeto, caminho nem id.
 */
import { execFileSync } from 'node:child_process';
import { homedir, release } from 'node:os';
import type { EventoEscritorio } from '@firma/contrato';
import { criarCauda } from './leitor/cauda.ts';
import { acharConversa, conferirLinha, conferirRegistro, contarChaves, lerArquivo, lerListaDoComando, lerObjeto, lerRegistro, listarRegistros, listarSubagentes, pastaDoClaude } from './leitor/formato.ts';
import { criarLeitor } from './leitor/leitor.ts';
import { processoVivo } from './leitor/processo.ts';
import { criarRegistros } from './leitor/registros.ts';
import { criarNormalizador } from './normalizador/normalizador.ts';
import { lerConfigDaNuvem } from './nuvem/nuvem.ts';

const pasta = pastaDoClaude();
const dizer = (texto = '') => console.log(texto);
const quantos = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const doClaude = (...args: string[]): string | null => { try { return execFileSync('claude', args, { cwd: homedir(), encoding: 'utf8', timeout: 10_000, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };

const numeros = new Map<string, number>();
const numeroDe = (chave: string, grupo: string): number => {
  const id = `${grupo}/${chave}`;
  if (!numeros.has(id)) numeros.set(id, [...numeros.keys()].filter((k) => k.startsWith(`${grupo}/`)).length + 1);
  return numeros.get(id)!;
};
const quem = (ev: EventoEscritorio) => (ev.agenteId === ev.sessaoId ? 'principal' : `subagente ${numeroDe(ev.agenteId, ev.sessaoId)}`);
const estadoDe = (ev: EventoEscritorio): string | null => {
  const ferramenta = 'ferramenta' in ev.dados && ev.dados.ferramenta ? ` (${ev.dados.ferramenta})` : '';
  return ev.tipo === 'agente.estado' ? `${ev.dados.estado}${ferramenta}` : ev.tipo === 'agente.pediu' ? `aguardando${ferramenta}` : ev.tipo === 'agente.saiu' ? `saiu (${ev.dados.motivo})` : null;
};
const novoLeitor = () => {
  const registros = criarRegistros({ pasta, vivo: processoVivo, agora: Date.now, reserva: () => [] });
  return criarLeitor({ pasta, normalizador: criarNormalizador(), agora: Date.now, registros });
};

function retrato(): void {
  dizer(`Sistema: ${process.platform} ${release()}, Node ${process.version}`);
  dizer(`Claude Code: ${/\d+\.\d+\.\d+/.exec(doClaude('--version') ?? '')?.[0] ?? 'o comando claude não respondeu'}`);
  dizer(`Pasta: ${process.env.CLAUDE_CONFIG_DIR ? 'a de CLAUDE_CONFIG_DIR' : '~/.claude'}`);
  const arquivos = listarRegistros(pasta), lidos = (arquivos ?? []).map((a) => { const texto = lerArquivo(a.caminho), r = lerRegistro(lerObjeto(texto), a.pid); return { texto, r, vivo: processoVivo(a.pid, r?.iniciadaEm ?? null) }; });
  const abertas = lidos.filter((l) => l.vivo && l.r), estranhos = lidos.filter((l) => l.vivo && !l.r), chaves = contarChaves(pasta);
  if (arquivos) dizer(`Registros: ${quantos(arquivos.length, 'arquivo', 'arquivos')}, ${abertas.length} de sessão aberta, ${lidos.filter((l) => !l.vivo).length} de processo encerrado, ${estranhos.length} que não entendi; ${quantos(chaves, 'arquivo .key ao lado, não aberto', 'arquivos .key ao lado, não abertos')}`);
  const lista = lerListaDoComando(doClaude('agents', '--json') ?? '');
  dizer(`claude agents --json: ${lista ? quantos(lista.length, 'sessão entendida', 'sessões entendidas') : 'não respondeu ou não entendi'}`);

  const ultimo = new Map<string, Map<string, string>>();
  for (const ev of novoLeitor().ciclo()) {
    const estado = estadoDe(ev), daSessao = ultimo.get(ev.sessaoId) ?? new Map<string, string>();
    ultimo.set(ev.sessaoId, daSessao);
    if (ev.tipo === 'agente.saiu') daSessao.delete(ev.agenteId); else if (estado) daSessao.set(ev.agenteId, estado);
  }
  for (const { texto, r } of abertas) {
    const c = conferirRegistro(texto), conversa = acharConversa(pasta, r!.sessaoId);
    dizer(`\nSessão ${numeroDe(r!.sessaoId, 'sessao')}: versão ${c.versao}, origem ${c.origem}, tipo ${c.tipo}, situação ${c.situacao}${c.espera ? ` (${c.espera})` : ''}`);
    if (c.estranhos.length > 0) dizer(`  Campos do registro que não conheço: ${c.estranhos.join(', ')}`);
    if (conversa === null) { dizer('  Conversa: não achei (normal antes da primeira mensagem)'); }
    else {
      const cauda = criarCauda(conversa), contagem = new Map<string, number>(), estranhas = new Set<string>();
      for (const linha of cauda.ler()) { const { tipo, conhecida } = conferirLinha(linha); contagem.set(tipo, (contagem.get(tipo) ?? 0) + 1); if (!conhecida) estranhas.add(tipo); }
      const somar = (sim: boolean) => [...contagem].filter(([t]) => estranhas.has(t) === sim).map(([t, n]) => `${t} ${n}`).join(', ') || 'nenhuma';
      dizer(`  Conversa, fim do arquivo: ${somar(false)}${cauda.puladas() > 0 ? `; ${cauda.puladas()} acima de 1 MB, puladas` : ''}`);
      dizer(`  Linhas de tipo que não conheço: ${somar(true)}`);
      const subs = listarSubagentes(conversa);
      dizer(`  ${quantos(subs.length, 'subagente', 'subagentes')}, ${subs.filter((x) => x.meta).length} com meta.json`);
    }
    dizer(`  O escritório mostra: ${[...(ultimo.get(r!.sessaoId) ?? [])].map(([id, estado]) => `${id === r!.sessaoId ? 'principal' : 'subagente'}: ${estado}`).join('; ') || 'nada'}`);
  }

  dizer();
  if (arquivos === null) dizer('Leitura básica: não achei a pasta sessions. A Firma usará claude agents --json a cada 5 s.');
  else if (estranhos.length > 0 && abertas.length === 0) dizer('Leitura básica: há sessões abertas, mas não entendi nenhum registro. A Firma usará claude agents --json a cada 5 s.');
  else dizer(`Leitura completa: ${abertas.length === 0 ? 'nenhuma sessão aberta agora. Abra o Claude Code e rode de novo' : quantos(abertas.length, 'sessão aberta', 'sessões abertas')}.`);
  dizer(lerConfigDaNuvem() ? 'Nuvem ligada. Este diagnóstico só confere os agentes deste computador.' : 'Nuvem desligada. Para ver os agentes de lá, rode "npm run nuvem".');
}

async function acompanhar(segundos: number): Promise<void> {
  const leitor = novoLeitor(), inicio = Date.now(), situacoes = new Map<string, string>();
  dizer('Acompanhando. Ctrl+C encerra. Tempo desde o começo; "depois" é o atraso entre acontecer e aparecer.');
  while (Date.now() - inicio < segundos * 1000) {
    const agora = Date.now(), marca = `${((agora - inicio) / 1000).toFixed(1).padStart(6)} s  `;
    for (const { pid, caminho } of listarRegistros(pasta) ?? []) {
      const texto = lerArquivo(caminho), r = lerRegistro(lerObjeto(texto), pid);
      if (!r || !processoVivo(pid, r.iniciadaEm)) continue;
      const c = conferirRegistro(texto), situacao = `${c.situacao}${c.espera ? ` (${c.espera})` : ''}`;
      if (situacoes.get(r.sessaoId) !== situacao) { situacoes.set(r.sessaoId, situacao); dizer(`${marca}sessão ${numeroDe(r.sessaoId, 'sessao')}: registro ${situacao}`); }
    }
    for (const ev of leitor.ciclo()) {
      const estado = ev.tipo === 'agente.entrou' ? `entrou${ev.dados.titulo ? ', com nome' : ', sem nome'}` : estadoDe(ev);
      if (estado) dizer(`${marca}sessão ${numeroDe(ev.sessaoId, 'sessao')}, ${quem(ev)}: ${estado}, ${agora - Date.parse(ev.em)} ms depois`);
    }
    await new Promise((r) => { setTimeout(r, 300); });
  }
}

dizer('Firma: diagnóstico da leitura. Pode ser colado em público: não há conversa, nome nem caminho aqui.\n');
const pedido = process.argv.indexOf('--acompanhar');
if (pedido < 0) retrato(); else await acompanhar(Number(process.argv[pedido + 1]) || Infinity);
