/**
 * Contrato da Firma: fonte única de verdade entre servidor, web e cena 3D.
 * Sem dependências. Só sintaxe TypeScript apagável (roda direto no Node 22.18+).
 * Mudou algo aqui? Suba VERSAO_CONTRATO e siga docs/processo.md.
 */
import { CARGOS, DEPARTAMENTOS, VIZINHOS } from './catalogo.ts';
import type { DepartamentoId } from './catalogo.ts';

export * from './catalogo.ts';
export * from './encontros.ts';

export const VERSAO_CONTRATO = 3 as const;
/** sessaoId e agenteId dos eventos que são do escritório inteiro, não de um agente. */
export const ESCRITORIO = 'escritorio';
/** Sala = departamento, em módulos de 6 mesas. A sala 0 é a do chefe, com uma mesa; as outras só existem com alguém dentro. */
export const MESAS_POR_SALA = 6;
export const MESAS_DA_DIRECAO = 1;
export const MAX_SALAS = 12;
export const MAX_BATIDAS = 12;
export const MAX_SAIDAS = 20;
export const MAX_TEXTO_TAREFA = 2000;
/** Bash em primeiro plano aberto há mais que isto vira 'esperando': o boneco para de digitar. */
export const COMANDO_LONGO_MS = 10_000;
/** Na fita, o que acontece neste começo entra de uma vez: o demo abre com a sala cheia. */
export const PROLOGO_MS = 10_000;
export const PORTAS = { servidor: 4760, web: 4761, previaDemo: 4762, cena: 4763 } as const;

export type Idioma = 'pt' | 'en';
type Texto = Record<Idioma, string>;

// ---------------------------------------------------------------- estados

export const ESTADOS = [
  'chegando', // acabou de aparecer
  'pensando', // turno aberto, nenhuma ferramenta em uso
  'lendo', // Read, Grep, Glob
  'digitando', // Edit, Write, NotebookEdit
  'executando', // Bash comum, nos primeiros 10 s
  'testando', // Bash de teste, build ou checagem, nos primeiros 10 s
  'esperando', // comando longo, ou deixado rodando depois do turno
  'pesquisando', // WebFetch, WebSearch
  'usando', // MCP e qualquer ferramenta sem estado próprio
  'delegando', // turno parado, equipe trabalhando
  'aguardando', // precisa do usuário: mão levantada
  'erro', // a última ferramenta falhou
  'bloqueado', // o Claude parou de responder: limite de uso, login ou falha da API
  'ocioso', // turno terminou; é a vez do usuário
  'sem_sinal', // o processo existe, mas não dá para saber o que faz
] as const;
export type EstadoAgente = (typeof ESTADOS)[number];

export type Animacao = 'parado' | 'pensando' | 'lendo' | 'digitando' | 'recostado' | 'mao_levantada' | 'abatido';
export type TelaMonitor = 'apagada' | 'neutra' | 'documento' | 'codigo' | 'terminal' | 'testes' | 'web' | 'equipe' | 'alerta';
/** Globo de luz da mesa: aceso = trabalhando; chamando = precisa de você. */
export type Luz = 'apagada' | 'fraca' | 'acesa' | 'chamando';

export interface Aparencia {
  rotulo: Texto;
  animacao: Animacao;
  tela: TelaMonitor;
  luz: Luz;
  /** Tempo mínimo que a cena segura este visual, para não piscar. */
  minimoMs: number;
}

export const APARENCIA: Record<EstadoAgente, Aparencia> = {
  chegando: { rotulo: { pt: 'Chegando', en: 'Arriving' }, animacao: 'parado', tela: 'neutra', luz: 'fraca', minimoMs: 800 },
  pensando: { rotulo: { pt: 'Pensando', en: 'Thinking' }, animacao: 'pensando', tela: 'neutra', luz: 'acesa', minimoMs: 400 },
  lendo: { rotulo: { pt: 'Lendo', en: 'Reading' }, animacao: 'lendo', tela: 'documento', luz: 'acesa', minimoMs: 1200 },
  digitando: { rotulo: { pt: 'Escrevendo', en: 'Writing' }, animacao: 'digitando', tela: 'codigo', luz: 'acesa', minimoMs: 1200 },
  executando: { rotulo: { pt: 'Rodando comando', en: 'Running a command' }, animacao: 'digitando', tela: 'terminal', luz: 'acesa', minimoMs: 1200 },
  testando: { rotulo: { pt: 'Testando', en: 'Testing' }, animacao: 'digitando', tela: 'testes', luz: 'acesa', minimoMs: 1200 },
  esperando: { rotulo: { pt: 'Esperando um comando', en: 'Waiting on a command' }, animacao: 'recostado', tela: 'terminal', luz: 'acesa', minimoMs: 800 },
  pesquisando: { rotulo: { pt: 'Pesquisando', en: 'Researching' }, animacao: 'lendo', tela: 'web', luz: 'acesa', minimoMs: 1200 },
  usando: { rotulo: { pt: 'Usando uma ferramenta', en: 'Using a tool' }, animacao: 'digitando', tela: 'neutra', luz: 'acesa', minimoMs: 1200 },
  delegando: { rotulo: { pt: 'Esperando a equipe', en: 'Waiting for the team' }, animacao: 'recostado', tela: 'equipe', luz: 'fraca', minimoMs: 800 },
  aguardando: { rotulo: { pt: 'Precisa de você', en: 'Needs you' }, animacao: 'mao_levantada', tela: 'alerta', luz: 'chamando', minimoMs: 0 },
  erro: { rotulo: { pt: 'Algo falhou', en: 'Something failed' }, animacao: 'abatido', tela: 'alerta', luz: 'fraca', minimoMs: 2500 },
  bloqueado: { rotulo: { pt: 'Bloqueado', en: 'Blocked' }, animacao: 'abatido', tela: 'alerta', luz: 'chamando', minimoMs: 0 },
  ocioso: { rotulo: { pt: 'Disponível', en: 'Available' }, animacao: 'parado', tela: 'apagada', luz: 'apagada', minimoMs: 400 },
  sem_sinal: { rotulo: { pt: 'Sem notícia', en: 'No signal' }, animacao: 'parado', tela: 'apagada', luz: 'apagada', minimoMs: 400 },
};

// ---------------------------------------------------------------- eventos (servidor -> web)

export type Papel = 'principal' | 'subagente';
/** observado = aberto pelo usuário; lancado = criado pelo escritório. */
export type Origem = 'observado' | 'lancado';
export const MOTIVOS_PEDIDO = ['permissao', 'pergunta', 'dialogo', 'outro'] as const;
export const DETALHES = ['terminou', 'interrompido', 'resposta_pronta', 'planejando', 'limite', 'login', 'falha_api'] as const;
export const MOTIVOS_SAIDA = ['terminou', 'parado', 'falhou', 'fechou'] as const;
export type Detalhe = (typeof DETALHES)[number];
export type MotivoSaida = (typeof MOTIVOS_SAIDA)[number];
/** 'basica' = o registro de sessões do disco não serviu e a situação vem do comando oficial, com atraso. */
export const LEITURAS = ['completa', 'basica'] as const;
export type Leitura = (typeof LEITURAS)[number];

/**
 * alvo: caminho relativo ao projeto, programa com subcomando ("npm test") ou nome do servidor MCP.
 * Códigos que a tela traduz: '#busca', '#internet', '#protegido', '#fora', '#comando'. Nunca conteúdo.
 */
export interface Pedido {
  pedidoId: string;
  motivo: (typeof MOTIVOS_PEDIDO)[number];
  ferramenta: string | null;
  alvo: string | null;
  /** false = só dá para responder no Claude Code (sempre false na v1). */
  respondivel: boolean;
}

interface Envelope {
  v: typeof VERSAO_CONTRATO;
  /** Crescente e único por execução do servidor (ou por fita, no demo). */
  seq: number;
  /** ISO 8601 UTC da ação, não da leitura. */
  em: string;
  sessaoId: string;
  /** Principal: sessaoId. Subagente: `${sessaoId}:${agent_id}`. Use idAgente(). */
  agenteId: string;
}

export interface DadosEntrou {
  papel: Papel;
  origem: Origem;
  paiId: string | null;
  tipoAgente: string;
  projeto: string;
  /** Descrição real da tarefa. null até se saber: nome errado é pior que nome ausente. */
  titulo: string | null;
  /** De classificar(), no servidor. */
  departamento: DepartamentoId;
  cargo: string | null;
}
/** Só o que mudou; null = não mudou. */
export interface DadosFicha {
  titulo: string | null;
  modelo: string | null;
  departamento: DepartamentoId | null;
  cargo: string | null;
}
export interface DadosEstado {
  estado: EstadoAgente;
  /** Nome de ferramenta conhecida, 'MCP' ou 'outra'. */
  ferramenta: string | null;
  alvo: string | null;
  detalhe: Detalhe | null;
}

export type EventoEscritorio =
  | (Envelope & { tipo: 'agente.entrou'; dados: DadosEntrou })
  | (Envelope & { tipo: 'agente.ficha'; dados: DadosFicha })
  | (Envelope & { tipo: 'agente.estado'; dados: DadosEstado })
  | (Envelope & { tipo: 'agente.pediu'; dados: Pedido })
  | (Envelope & { tipo: 'agente.gasto'; dados: { custoUsd: number } })
  | (Envelope & { tipo: 'agente.saiu'; dados: { motivo: MotivoSaida } })
  /** sessaoId e agenteId = ESCRITORIO. */
  | (Envelope & { tipo: 'escritorio.leitura'; dados: { leitura: Leitura } });

export type TipoEvento = EventoEscritorio['tipo'];

// ---------------------------------------------------------------- estado do escritório

/** Linha do cartão de ponto: o que o agente fez e quando começou. */
export interface Batida {
  em: string;
  estado: EstadoAgente;
  alvo: string | null;
  /** Por que parou, bloqueou ou planejava: a frase de uma linha antiga sai igual à da hora. */
  detalhe: Detalhe | null;
}

/** Quem terminou e já saiu: a coluna "Entregue" do quadro. */
export interface Saida {
  id: string;
  paiId: string | null;
  titulo: string | null;
  departamento: DepartamentoId;
  motivo: MotivoSaida;
  entrouEm: string;
  saiuEm: string;
  /** O cartão de ponto como estava na saída: sobrevive a recarregar a página. */
  cargo: string | null;
  projeto: string;
  modelo: string | null;
  batidas: Batida[];
  arquivos: string[];
}

export interface Agente extends DadosEntrou {
  id: string;
  sessaoId: string;
  /** "haiku 4.5". Só se a transcrição trouxer. */
  modelo: string | null;
  estado: EstadoAgente;
  ferramenta: string | null;
  alvo: string | null;
  detalhe: Detalhe | null;
  pedido: Pedido | null;
  /** Lugar: os dois números, ou os dois null = sem mesa (a tela mostra "+N sem mesa"). */
  sala: number | null;
  mesa: number | null;
  /** De quem é a sala em que ele está: a placa da porta. Só difere do departamento dele quando as salas acabaram e ele senta com o vizinho. */
  departamentoDaSala: DepartamentoId | null;
  entrouEm: string;
  estadoDesde: string;
  /** As últimas MAX_BATIDAS, da mais antiga à mais nova. */
  batidas: Batida[];
  /** Os últimos MAX_BATIDAS arquivos que ele escreveu, sem repetir. Só caminho limpo, nunca código de alvo. */
  arquivos: string[];
  /** Só de tarefa lançada pelo escritório; null = não informado. */
  custoUsd: number | null;
}

export type TipoComando = Comando['tipo'];

export interface EstadoEscritorio {
  v: typeof VERSAO_CONTRATO;
  seq: number;
  modo: 'ao_vivo' | 'demo';
  /** Na básica, a tela mostra FRASE_LEITURA_BASICA. */
  leitura: Leitura;
  /** Comandos que a tela pode oferecer. No demo é sempre []. */
  capacidades: TipoComando[];
  /** Só id e nome: o caminho em disco nunca sai do servidor. */
  projetos: { id: string; nome: string }[];
  /** Este computador também busca os agentes da nuvem. */
  nuvem: boolean;
  agentes: Record<string, Agente>;
  /** Os últimos MAX_SAIDAS subagentes que saíram, do mais antigo ao mais novo. */
  saidas: Saida[];
}

export function estadoInicial(
  modo: EstadoEscritorio['modo'],
  capacidades: TipoComando[] = [],
  projetos: EstadoEscritorio['projetos'] = [],
  nuvem = false,
): EstadoEscritorio {
  return { v: VERSAO_CONTRATO, seq: 0, modo, leitura: 'completa', capacidades: modo === 'demo' ? [] : capacidades, projetos, nuvem, agentes: {}, saidas: [] };
}

/** Sessão da nuvem tem o nome começado assim. Nenhuma sessão deste computador tem. */
export const daNuvem = (agenteId: string): boolean => agenteId.startsWith('nuvem-');

export function idAgente(sessaoId: string, agentId?: string | null): string {
  return agentId ? `${sessaoId}:${agentId}` : sessaoId;
}

export function podeParar(agente: Agente): boolean {
  return agente.origem === 'lancado' && agente.papel === 'principal';
}

/** O agente e todos os que ele chamou, direta ou indiretamente. */
function comEquipe(agentes: Record<string, Agente>, id: string): Set<string> {
  const equipe = new Set([id]);
  for (const chefe of equipe) {
    for (const a of Object.values(agentes)) if (a.paiId === chefe) equipe.add(a.id);
  }
  return equipe;
}

/**
 * Dá lugar a quem não tem, por ordem de chegada. Quem já sentou não muda de lugar.
 * Primeiro a sala do departamento; encheu, abre outra; acabaram as salas, senta com o vizinho mais próximo (VIZINHOS)
 * e, em último caso, onde houver mesa. A primeira sessão aberta fica na sala do chefe, que é só da Direção;
 * as outras principais dividem uma sala comum da Direção.
 */
function acomodar(agentes: Record<string, Agente>): Record<string, Agente> {
  const fila = Object.values(agentes).filter((a) => a.mesa === null).sort((a, b) => a.entrouEm.localeCompare(b.entrouEm));
  if (fila.length === 0) return agentes;
  const novo = { ...agentes };
  for (const agente of fila) {
    const salas = Array.from({ length: MAX_SALAS }, (_, sala) => {
      const dentro = Object.values(novo).filter((a) => a.sala === sala);
      const dono = sala === 0 ? 'direcao' : (dentro[0]?.departamentoDaSala ?? null);
      return { sala, dono, livre: Array.from({ length: sala === 0 ? MESAS_DA_DIRECAO : MESAS_POR_SALA }, (_, m) => m).find((m) => !dentro.some((a) => a.mesa === m)) };
    }).filter((s) => s.livre !== undefined);
    const de = (dono: DepartamentoId | null) => salas.find((s) => s.dono === dono);
    const lugar = de(agente.departamento) ?? de(null) ?? VIZINHOS[agente.departamento].map(de).find((s) => s !== undefined) ?? salas.find((s) => s.sala !== 0);
    if (lugar) novo[agente.id] = { ...agente, sala: lugar.sala, mesa: lugar.livre ?? null, departamentoDaSala: lugar.dono ?? agente.departamento };
  }
  return novo;
}

const tem = (agentes: Record<string, Agente>, id: string): boolean => Object.hasOwn(agentes, id);

/**
 * Único lugar que transforma evento em estado. Servidor, web ao vivo e demo usam esta função.
 * Pura: não lê relógio, não altera a entrada. Evento repetido, velho ou de agente desconhecido é ignorado.
 */
export function reduzir(atual: EstadoEscritorio, evento: EventoEscritorio): EstadoEscritorio {
  if (evento.seq <= atual.seq) return atual;
  const base = { ...atual, seq: evento.seq };
  const { agenteId: id, em } = evento;

  if (evento.tipo === 'escritorio.leitura') return { ...base, leitura: evento.dados.leitura };
  if (evento.tipo === 'agente.entrou') {
    if (tem(atual.agentes, id)) return base;
    const novo: Agente = {
      ...evento.dados,
      id,
      sessaoId: evento.sessaoId,
      modelo: null,
      estado: 'chegando',
      ferramenta: null,
      alvo: null,
      detalhe: null,
      pedido: null,
      sala: null,
      mesa: null,
      departamentoDaSala: null,
      entrouEm: em,
      estadoDesde: em,
      batidas: [{ em, estado: 'chegando', alvo: null, detalhe: null }],
      arquivos: [],
      custoUsd: null,
    };
    return { ...base, agentes: acomodar({ ...atual.agentes, [id]: novo }) };
  }

  if (!tem(atual.agentes, id)) return base;
  const agente = atual.agentes[id]!;
  const trocar = (parte: Partial<Agente>): EstadoEscritorio => ({ ...base, agentes: { ...atual.agentes, [id]: { ...agente, ...parte } } });
  const mudar = (estado: EstadoAgente, alvo: string | null, resto: Partial<Agente> & { detalhe: Detalhe | null }): EstadoEscritorio => {
    const ultima = agente.batidas.at(-1), { detalhe } = resto;
    // "Pensando" fica entre uma ação e outra: não vira linha do cartão. Comando que demorou é a mesma linha. Outro motivo de bloqueio é outra.
    const mesma = ultima?.alvo === alvo && (ultima.estado === estado ? estado !== 'bloqueado' || ultima.detalhe === detalhe : estado === 'esperando' && (ultima.estado === 'executando' || ultima.estado === 'testando'));
    const batidas = estado === 'pensando' ? agente.batidas : mesma ? [...agente.batidas.slice(0, -1), { ...ultima, detalhe }] : [...agente.batidas, { em, estado, alvo, detalhe }].slice(-MAX_BATIDAS);
    const escreveu = estado === 'digitando' && alvo !== null && !alvo.startsWith('#');
    return trocar({
      ...resto,
      estado,
      alvo,
      estadoDesde: estado === agente.estado && alvo === agente.alvo ? agente.estadoDesde : em,
      batidas,
      arquivos: escreveu ? [...agente.arquivos.filter((x) => x !== alvo), alvo].slice(-MAX_BATIDAS) : agente.arquivos,
    });
  };

  switch (evento.tipo) {
    case 'agente.ficha': {
      const d = evento.dados, mudou = d.departamento !== null && d.departamento !== agente.departamento;
      const ficha = { titulo: d.titulo ?? agente.titulo, modelo: d.modelo ?? agente.modelo, departamento: d.departamento ?? agente.departamento, cargo: d.cargo ?? agente.cargo };
      const depois = trocar({ ...ficha, ...(mudou ? { sala: null, mesa: null, departamentoDaSala: null } : {}) });
      return mudou ? { ...depois, agentes: acomodar(depois.agentes) } : depois;
    }
    case 'agente.estado':
      return mudar(evento.dados.estado, evento.dados.alvo, { ferramenta: evento.dados.ferramenta, detalhe: evento.dados.detalhe, pedido: null });
    case 'agente.pediu':
      return mudar('aguardando', evento.dados.alvo, { ferramenta: evento.dados.ferramenta, detalhe: null, pedido: evento.dados });
    case 'agente.gasto':
      return trocar({ custoUsd: (agente.custoUsd ?? 0) + evento.dados.custoUsd });
    case 'agente.saiu': {
      // Quem sai leva junto a equipe inteira, inclusive subagentes de subagentes.
      const saem = comEquipe(atual.agentes, id);
      const saida: Saida = { id, paiId: agente.paiId, titulo: agente.titulo, departamento: agente.departamento, motivo: evento.dados.motivo, entrouEm: agente.entrouEm, saiuEm: em, cargo: agente.cargo, projeto: agente.projeto, modelo: agente.modelo, batidas: agente.batidas, arquivos: agente.arquivos };
      return {
        ...base,
        saidas: agente.papel === 'subagente' ? [...atual.saidas, saida].slice(-MAX_SAIDAS) : atual.saidas,
        agentes: acomodar(Object.fromEntries(Object.entries(atual.agentes).filter(([outro]) => !saem.has(outro)))),
      };
    }
  }
}

export type Grupo = 'precisa' | 'trabalhando' | 'parou' | 'disponivel' | 'sem_noticia';
/** Em que pé o agente está. Topo, lista, quadro, placas e Central perguntam aqui, para nunca dizerem números diferentes. */
export function grupoDe(a: Pick<Agente, 'estado' | 'ferramenta'>): Grupo {
  if (APARENCIA[a.estado].luz === 'chamando') return 'precisa';
  if (a.estado === 'ocioso') return 'disponivel';
  if (a.estado === 'sem_sinal') return 'sem_noticia';
  // Uma ferramenta que falha não para ninguém: ele tenta de novo. Sem ferramenta, foi a tarefa inteira que falhou.
  return a.estado === 'erro' && a.ferramenta === null ? 'parou' : 'trabalhando';
}

/** Contagem única para topo, aba e leitor de tela. */
export function contar(estado: EstadoEscritorio): { total: number; trabalhando: number; precisam: number; bloqueados: number; semMesa: number } {
  const todos = Object.values(estado.agentes);
  return {
    total: todos.length,
    trabalhando: todos.filter((a) => grupoDe(a) === 'trabalhando').length,
    precisam: todos.filter((a) => a.estado === 'aguardando').length,
    bloqueados: todos.filter((a) => a.estado === 'bloqueado').length,
    semMesa: todos.filter((a) => a.mesa === null).length,
  };
}

/** Desenho verdadeiro do projeto para o quadro: pastas mexidas pelos agentes presentes, da mais à menos citada. */
export function pastasMexidas(estado: EstadoEscritorio, projeto: string | null = null): { pasta: string; vezes: number }[] {
  const soma = new Map<string, number>();
  for (const a of Object.values(estado.agentes)) {
    if (projeto !== null && a.projeto !== projeto) continue;
    for (const b of a.batidas) {
      if ((b.estado !== 'lendo' && b.estado !== 'digitando') || b.alvo === null || b.alvo.startsWith('#')) continue;
      const partes = b.alvo.split('/'), pasta = partes.length > 1 ? partes.slice(0, Math.min(2, partes.length - 1)).join('/') : '.';
      soma.set(pasta, (soma.get(pasta) ?? 0) + 1);
    }
  }
  return [...soma].map(([pasta, vezes]) => ({ pasta, vezes })).sort((a, b) => b.vezes - a.vezes || a.pasta.localeCompare(b.pasta)).slice(0, 8);
}

// ---------------------------------------------------------------- textos (rótulo, cartão, monitor, lista e leitor de tela)

const ALVOS: Record<string, Texto> = {
  '#busca': { pt: 'nos arquivos', en: 'through the files' },
  '#internet': { pt: 'na internet', en: 'on the web' },
  '#protegido': { pt: 'um arquivo protegido', en: 'a protected file' },
  '#fora': { pt: 'um arquivo fora do projeto', en: 'a file outside the project' },
  '#comando': { pt: 'um comando', en: 'a command' },
};

export function textoDoAlvo(alvo: string | null, idioma: Idioma): string | null {
  return alvo === null ? null : (ALVOS[alvo]?.[idioma] ?? alvo);
}

/** Nome mostrado: a descrição real da tarefa. Sem ela, o papel, nunca "general-purpose 7". */
export function nomeDe(a: Pick<Agente, 'titulo' | 'papel'>, idioma: Idioma): string {
  if (a.titulo) return a.titulo;
  if (a.papel === 'principal') return idioma === 'pt' ? 'Sessão principal' : 'Main session';
  return idioma === 'pt' ? 'Subagente' : 'Subagent';
}

/** O que está acontecendo, em uma frase do dia a dia. */
export function frase(a: Pick<Agente, 'estado' | 'ferramenta' | 'alvo' | 'detalhe' | 'pedido' | 'departamento'>, idioma: Idioma): string {
  const pt = idioma === 'pt';
  const alvo = textoDoAlvo(a.alvo, idioma);
  const rotulo = APARENCIA[a.estado].rotulo[idioma];
  const com = (p: string, e: string) => (alvo === null ? rotulo : `${pt ? p : e} ${alvo}`);
  switch (a.estado) {
    case 'pensando': return a.detalhe === 'planejando' ? (pt ? 'Planejando' : 'Planning') : rotulo;
    case 'lendo': return a.alvo === '#busca' ? com('Procurando', 'Searching') : a.departamento === 'revisao' ? com('Revisando', 'Reviewing') : com('Lendo', 'Reading');
    case 'digitando': return com('Escrevendo', 'Writing');
    case 'executando': return com('Rodando', 'Running');
    case 'testando': return com('Testando com', 'Testing with');
    case 'esperando': return com('Esperando', 'Waiting on');
    case 'pesquisando': return com('Pesquisando', 'Searching');
    case 'usando': return a.ferramenta === 'SendMessage' ? (pt ? 'Falando com outro agente' : 'Messaging another agent') : com('Usando', 'Using');
    case 'aguardando': {
      if (a.pedido?.motivo === 'pergunta') return pt ? 'Fez uma pergunta no Claude Code' : 'Asked a question in Claude Code';
      if (a.pedido?.motivo === 'dialogo') return pt ? 'Há um diálogo aberto no Claude Code' : 'A dialog is open in Claude Code';
      if (alvo === null || a.pedido?.motivo !== 'permissao') return pt ? 'Espera sua resposta no Claude Code' : 'Waiting for your answer in Claude Code';
      const editar = a.ferramenta === 'Edit' || a.ferramenta === 'Write' || a.ferramenta === 'NotebookEdit';
      const verbo = a.ferramenta === 'Bash' ? ['rodar', 'run'] : editar ? ['editar', 'edit'] : a.ferramenta === 'Read' ? ['ler', 'read'] : ['usar', 'use'];
      return pt ? `Quer ${verbo[0]} ${alvo}` : `Wants to ${verbo[1]} ${alvo}`;
    }
    case 'bloqueado':
      if (a.detalhe === 'limite') return pt ? 'Parado: limite de uso atingido' : 'Stopped: usage limit reached';
      if (a.detalhe === 'login') return pt ? 'Parado: entre na sua conta de novo' : 'Stopped: sign in again';
      return pt ? 'Parado: o Claude não respondeu' : 'Stopped: Claude did not respond';
    case 'ocioso':
      if (a.detalhe === 'resposta_pronta') return pt ? 'Resposta pronta' : 'Answer ready';
      if (a.detalhe === 'interrompido') return pt ? 'Interrompido por você' : 'Interrupted by you';
      return rotulo;
    default: return rotulo;
  }
}

export const TEXTO_DA_SAIDA: Record<MotivoSaida, Texto> = {
  terminou: { pt: 'Entregou', en: 'Delivered' },
  parado: { pt: 'Parado por você', en: 'Stopped by you' },
  falhou: { pt: 'Falhou', en: 'Failed' },
  fechou: { pt: 'Sessão fechada', en: 'Session closed' },
};
export const FRASE_LEITURA_BASICA: Texto = {
  pt: 'Leitura básica: a situação dos agentes pode chegar com alguns segundos de atraso.',
  en: 'Basic reading: agent status may arrive a few seconds late.',
};

/** "40 s", "3 min", "2 h 05". `agora` vem da fonte: no demo é o relógio da fita, nunca Date.now(). */
export function duracao(desde: string, agora: number): string {
  const s = Math.max(0, Math.floor((agora - Date.parse(desde)) / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- comandos (web -> servidor)

export type Comando =
  | { tipo: 'tarefa.criar'; comandoId: string; projetoId: string; texto: string; confirmado: true } // v1
  | { tipo: 'agente.parar'; comandoId: string; agenteId: string; confirmado: true } // v1: para se estiver rodando e tira da sala
  | { tipo: 'pedido.responder'; comandoId: string; pedidoId: string; decisao: 'permitir' | 'negar'; mensagem?: string }; // v1.1

export type CodigoErro =
  | 'comando_invalido' // 400
  | 'nao_autorizado' // 401
  | 'origem_recusada' // 403
  | 'nao_encontrado' // 404
  | 'conflito' // 409: já parado, já respondido
  | 'limite' // 429: tarefas demais ao mesmo tempo
  | 'nao_disponivel' // 501: comando de versão futura
  | 'falha_interna'; // 500

export type RespostaComando =
  | { aceito: true; comandoId: string; agenteId: string | null }
  | { aceito: false; comandoId: string | null; erro: { codigo: CodigoErro; mensagem: string } };

/** GET /api/tarefas/:agenteId. Só tarefa lançada pelo escritório. Texto puro; nunca vai em evento nem em fita. */
export interface ResultadoTarefa {
  agenteId: string;
  situacao: 'rodando' | 'terminou' | 'falhou' | 'parada';
  texto: string | null;
  custoUsd: number | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const textoCurto = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

const FECHA_ASPAS: Record<string, string> = { '"': '"', "'": "'", '`': '`', '“': '”', '‘': '’', '«': '»' };
/** Forma larga, dois pontos num caractere só e letra invisível viram o texto comum que escondem. */
const semDisfarce = (t: string): string => t.normalize('NFKC').replace(/\p{Cf}/gu, '');
/** "%2e%2e" e "%252e" voltam a ser "..". Cada volta encurta o texto, então acaba. */
const semPorcento = (t: string): string => {
  const d = t.replace(/%([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  return d === t ? semDisfarce(t) : semPorcento(d);
};
/** O que vem depois de cada "@": até o espaço ou, entre aspas, até elas fecharem. */
const citados = (t: string): string[] => [...t.matchAll(/@/g)].map(({ index }) => {
  const resto = t.slice(index + 1), fecha = FECHA_ASPAS[resto[0] ?? ''];
  return fecha === undefined ? /^\S*/.exec(resto)![0] : resto.slice(1).split(fecha)[0]!.trim();
});

/**
 * "@/pasta/arquivo" anexa o arquivo ao pedido, mesmo de fora do projeto. Testado na 2.1.222.
 * Só passa caminho relativo que nunca sobe de pasta, venha o que vier antes do "@".
 */
export function arrobaProibida(texto: string): 'fora' | 'protegido' | null {
  const claro = semDisfarce(texto), caminhos = [...citados(claro), ...citados(semPorcento(claro))].flatMap((c) => [c, semPorcento(c)]);
  if (caminhos.some((c) => /^\/|\.\.|~|\\|^[a-z]:\/|^[a-z][a-z\d+.-]*:\/\//i.test(c))) return 'fora';
  return caminhos.some((c) => /(^|\/)\.env/i.test(c)) ? 'protegido' : null;
}

/** Validação de fronteira: o servidor só age sobre o que passar por aqui. */
export function lerComando(valor: unknown): { ok: true; comando: Comando } | { ok: false; mensagem: string } {
  const falha = (mensagem: string) => ({ ok: false as const, mensagem });
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return falha('corpo precisa ser um objeto');
  const c = valor as Record<string, unknown>;
  if (typeof c.comandoId !== 'string' || !UUID.test(c.comandoId)) return falha('comandoId precisa ser um UUID');
  const comandoId = c.comandoId;
  switch (c.tipo) {
    case 'tarefa.criar':
      if (!textoCurto(c.projetoId, 80)) return falha('projetoId ausente');
      if (!textoCurto(c.texto, MAX_TEXTO_TAREFA)) return falha(`texto deve ter de 1 a ${MAX_TEXTO_TAREFA} caracteres`);
      // "/algo" abriria um comando salvo no repositório em vez de um pedido escrito.
      if (/^\s*\//.test(c.texto)) return falha('o texto não pode começar com "/"');
      switch (arrobaProibida(c.texto)) {
        case 'fora': return falha('o texto não pode citar arquivo de fora do projeto com "@"');
        case 'protegido': return falha('o texto não pode citar arquivo protegido com "@"');
      }
      if (c.confirmado !== true) return falha('falta a confirmação do usuário');
      return { ok: true, comando: { tipo: c.tipo, comandoId, projetoId: c.projetoId, texto: c.texto.trim(), confirmado: true } };
    case 'agente.parar':
      if (!textoCurto(c.agenteId, 200)) return falha('agenteId ausente');
      if (c.confirmado !== true) return falha('falta a confirmação do usuário');
      return { ok: true, comando: { tipo: c.tipo, comandoId, agenteId: c.agenteId, confirmado: true } };
    case 'pedido.responder': {
      if (!textoCurto(c.pedidoId, 200)) return falha('pedidoId ausente');
      if (c.decisao !== 'permitir' && c.decisao !== 'negar') return falha('decisao deve ser permitir ou negar');
      if (c.mensagem !== undefined && !textoCurto(c.mensagem, 500)) return falha('mensagem inválida');
      const comando: Comando = { tipo: c.tipo, comandoId, pedidoId: c.pedidoId, decisao: c.decisao };
      return { ok: true, comando: typeof c.mensagem === 'string' ? { ...comando, mensagem: c.mensagem } : comando };
    }
    default:
      return falha('tipo de comando desconhecido');
  }
}

// ---------------------------------------------------------------- porta de saída

/** Caminho absoluto ou cara de segredo. "src/pages/home/x.tsx" é relativo e passa. */
const PROIBIDO = /(^|[\s"'(=:])\/(Users|home|root|private|etc|var|tmp|opt|Volumes)\/|-----BEGIN|\bsk[-_][\w-]{8}|\bgh[pousr]_\w{8}|\bgithub_pat_|\bAKIA[0-9A-Z]{12}|\bAIza[\w-]{20}|\beyJ[\w-]{8}/;

/**
 * Última barreira. Reconstrói o evento campo a campo: chave a mais, texto longo, caractere de controle,
 * caminho absoluto ou cara de segredo reprovam o evento inteiro (devolve null). O servidor passa tudo por
 * aqui antes de transmitir; a web, antes de aceitar uma fita.
 */
export function lerEvento(valor: unknown): EventoEscritorio | null {
  const o = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  let ok = true;
  const texto = (v: unknown, max = 120): string => {
    if (typeof v === 'string' && v.length > 0 && v.length <= max && !/[\p{Cc}\p{Cf}]/u.test(v) && !PROIBIDO.test(v)) return v;
    ok = false;
    return '';
  };
  const ouNulo = (v: unknown, max?: number): string | null => (v === null ? null : texto(v, max));
  const um = <T extends string>(v: unknown, lista: readonly T[]): T => {
    if (!lista.includes(v as T)) ok = false;
    return v as T;
  };
  const departamentos = Object.keys(DEPARTAMENTOS) as DepartamentoId[];
  const cargo = (v: unknown): string | null => { if (v !== null && !CARGOS.has(String(v))) ok = false; return v === null ? null : String(v); };
  const e = o(valor), d = o(e.dados);
  if (e.v !== VERSAO_CONTRATO || !Number.isSafeInteger(e.seq) || typeof e.em !== 'string' || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(e.em)) return null;
  const env = { v: VERSAO_CONTRATO, seq: e.seq as number, em: e.em, sessaoId: texto(e.sessaoId, 80), agenteId: texto(e.agenteId, 160) };
  if (env.agenteId !== env.sessaoId && !env.agenteId.startsWith(`${env.sessaoId}:`)) return null;
  let ev: EventoEscritorio;
  switch (e.tipo) {
    case 'agente.entrou':
      ev = { ...env, tipo: e.tipo, dados: { papel: um(d.papel, ['principal', 'subagente']), origem: um(d.origem, ['observado', 'lancado']), paiId: ouNulo(d.paiId, 160), tipoAgente: texto(d.tipoAgente, 60), projeto: texto(d.projeto, 60), titulo: ouNulo(d.titulo, 80), departamento: um(d.departamento, departamentos), cargo: cargo(d.cargo) } };
      break;
    case 'agente.ficha':
      ev = { ...env, tipo: e.tipo, dados: { titulo: ouNulo(d.titulo, 80), modelo: ouNulo(d.modelo, 40), departamento: d.departamento === null ? null : um(d.departamento, departamentos), cargo: cargo(d.cargo) } };
      break;
    case 'agente.estado':
      ev = { ...env, tipo: e.tipo, dados: { estado: um(d.estado, ESTADOS), ferramenta: ouNulo(d.ferramenta, 40), alvo: ouNulo(d.alvo), detalhe: d.detalhe === null ? null : um(d.detalhe, DETALHES) } };
      break;
    case 'agente.pediu':
      ev = { ...env, tipo: e.tipo, dados: { pedidoId: texto(d.pedidoId, 200), motivo: um(d.motivo, MOTIVOS_PEDIDO), ferramenta: ouNulo(d.ferramenta, 40), alvo: ouNulo(d.alvo), respondivel: d.respondivel === true } };
      break;
    case 'agente.gasto':
      if (typeof d.custoUsd !== 'number' || !Number.isFinite(d.custoUsd) || d.custoUsd < 0) return null;
      ev = { ...env, tipo: e.tipo, dados: { custoUsd: d.custoUsd } };
      break;
    case 'agente.saiu':
      ev = { ...env, tipo: e.tipo, dados: { motivo: um(d.motivo, MOTIVOS_SAIDA) } };
      break;
    case 'escritorio.leitura':
      ev = { ...env, tipo: e.tipo, dados: { leitura: um(d.leitura, LEITURAS) } };
      break;
    default:
      return null;
  }
  return ok ? ev : null;
}

// ---------------------------------------------------------------- interface entre web e cena 3D

/** Props do componente <Cena/> exportado por packages/cena. A cena não conhece rede nem comandos. */
export interface PropsCena {
  estado: EstadoEscritorio;
  selecionadoId: string | null;
  aoSelecionar: (agenteId: string | null) => void;
  /** 'andar' mostra todas as salas; 'sala' enquadra salaEmFoco; 'mesa' chega perto da mesa do selecionado. */
  vista: 'andar' | 'sala' | 'mesa';
  salaEmFoco: number | null;
  /** Clique na placa de uma sala. */
  aoEntrarNaSala: (sala: number) => void;
  /** O que "Abrir…" pediu. A tela usa para escolher a vista; a cena ainda não desenha nada com isto. null = nada. */
  aberto: { tipo: 'agente'; id: string } | { tipo: 'sala'; sala: number } | { tipo: 'projeto'; projeto: string } | { tipo: 'daily' } | null;
  idioma: Idioma;
  /** Relógio da fonte, em ms. Use em toda duração mostrada. */
  agora: () => number;
  /** Vem de prefers-reduced-motion: troca animação por pose parada. */
  movimentoReduzido: boolean;
  qualidade: 'alta' | 'baixa';
}

/** Quem alimenta a web: SSE ao vivo ou fita do demo. A web só fala com esta interface. */
export interface FonteDeEventos {
  iniciar(ouvinte: {
    aoInstantaneo: (estado: EstadoEscritorio) => void;
    aoEvento: (evento: EventoEscritorio) => void;
    aoConexao: (situacao: 'conectando' | 'conectado' | 'sem_conexao') => void;
  }): () => void;
  /** Ao vivo: Date.now(). Demo: posição da fita, na data da fita. */
  agora(): number;
}
