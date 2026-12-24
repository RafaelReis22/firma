import { DEPARTAMENTOS, SELO_DAILY, contar, daily, duracao, encontros, frase, nomeDe } from '@firma/contrato';
import type { Agente, EstadoEscritorio, Idioma } from '@firma/contrato';
import { horaCurta } from '../idiomas/hora.ts';
import { desdeQuando, fichaDe } from './ficha.ts';
import { filaDeQuemPrecisa, pedidoPorExtenso } from './fila.ts';

export type Achado =
  | { tipo: 'agente' | 'saida'; id: string }
  | { tipo: 'sala'; sala: number }
  | { tipo: 'projeto'; projeto: string }
  | { tipo: 'arquivo'; caminho: string; ids: string[] }
  | { tipo: 'malote'; montado?: boolean }
  | { tipo: PedidoFixo };

type PedidoFixo = 'precisa' | 'rodando' | 'falta' | 'tarefas' | 'daily' | 'passagens' | 'entregas' | 'predio' | 'arquitetura';

export type Leitura = { tipo: 'achou'; achado: Achado } | { tipo: 'opcoes'; opcoes: Achado[] } | { tipo: 'nada' };

const limpar = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Pedidos fixos, nos dois idiomas ao mesmo tempo. A frase inteira conta como uma palavra só. */
const PEDIDOS: Record<PedidoFixo | 'malote', string[]> = {
  precisa: ['quem precisa de mim', 'quem precisa', 'precisa de mim', 'quem me espera', 'who needs me', 'needs me', 'waiting for me'],
  rodando: ['o que esta rodando', 'quem esta rodando', 'quem esta trabalhando', 'o que estao fazendo', 'rodando', 'trabalhando', 'what is running', 'who is working', 'running', 'working'],
  falta: ['o que falta', 'que falta', 'falta', 'what is left', 'what s left', 'whats left', 'left to do'],
  tarefas: ['tarefas', 'lista de tarefas', 'tasks', 'task list'],
  daily: ['daily', 'daily meeting'],
  passagens: ['sala de reuniao', 'reuniao', 'passagem de trabalho', 'passagem', 'passagens', 'meeting room', 'meeting', 'handoff', 'handoffs'],
  entregas: ['o que foi entregue', 'entrega', 'entregas', 'entregue', 'entregues', 'delivered', 'delivery', 'deliveries'],
  predio: ['o predio', 'predio', 'o andar', 'andar', 'planta', 'mapa', 'building', 'the floor', 'floor', 'floor plan', 'map'],
  arquitetura: ['arquitetura da firma', 'arquitetura', 'como a firma funciona', 'como funciona', 'caminho dos dados', 'architecture', 'how firma works', 'how it works', 'data path'],
  malote: ['malote', 'o robo', 'robo', 'robozinho', 'robot', 'the robot'],
};

/** Palavras que dizem o tipo do que se quer: valem como filtro, não como nome. */
const FILTROS: Record<string, Achado['tipo'][]> = {
  sala: ['sala'], room: ['sala'], arquivo: ['arquivo'], file: ['arquivo'], projeto: ['projeto'], project: ['projeto'], agente: ['agente', 'saida'], agent: ['agente', 'saida'],
};
const VAZIAS = new Set('a o as os e de do da dos das em no na nos nas um uma para com the of to and in on an my me abrir abra abre open show mostrar mostra mostre ver veja see go ir entregue entregues delivered'.split(' '));

interface Candidato {
  achado: Achado;
  nomes: string[];
}

const donoDaSala = (dentro: Agente[]) => dentro[0]!.departamentoDaSala ?? dentro[0]!.departamento;

function salas(estado: EstadoEscritorio): { sala: number; dentro: Agente[] }[] {
  const mapa = new Map<number, Agente[]>();
  for (const a of Object.values(estado.agentes)) if (a.sala !== null) mapa.set(a.sala, [...(mapa.get(a.sala) ?? []), a]);
  return [...mapa].map(([sala, dentro]) => ({ sala, dentro })).sort((x, y) => x.sala - y.sala);
}

/** Quem escreveu cada arquivo, do mais novo ao mais antigo no escritório, inclusive quem já saiu. */
function arquivos(estado: EstadoEscritorio): Extract<Achado, { tipo: 'arquivo' }>[] {
  const autores = new Map<string, string[]>();
  for (const { id, arquivos: escritos } of [...Object.values(estado.agentes), ...estado.saidas].toSorted((a, b) => b.entrouEm.localeCompare(a.entrouEm))) {
    for (const caminho of escritos) autores.set(caminho, [...(autores.get(caminho) ?? []), id]);
  }
  return [...autores].map(([caminho, ids]) => ({ tipo: 'arquivo', caminho, ids }));
}

function candidatos(estado: EstadoEscritorio): Candidato[] {
  const projetos = new Set(Object.values(estado.agentes).map((a) => a.projeto));
  return [
    ...Object.values(estado.agentes).map((a): Candidato => ({ achado: { tipo: 'agente', id: a.id }, nomes: [nomeDe(a, 'pt'), nomeDe(a, 'en')] })),
    ...estado.saidas.flatMap((s): Candidato[] => (s.titulo === null ? [] : [{ achado: { tipo: 'saida', id: s.id }, nomes: [s.titulo] }])),
    ...salas(estado).map(({ sala, dentro }): Candidato => {
      const { pt, en } = DEPARTAMENTOS[donoDaSala(dentro)].nome;
      return { achado: { tipo: 'sala', sala }, nomes: sala === 0 ? [pt, en, 'chefe', 'boss'] : [pt, en] };
    }),
    ...[...projetos].map((projeto): Candidato => ({ achado: { tipo: 'projeto', projeto }, nomes: [projeto] })),
    ...arquivos(estado).map((achado): Candidato => ({ achado, nomes: [achado.caminho.split('/').at(-1)!] })),
  ];
}

const contem = (texto: string, termo: string) => ` ${texto} `.includes(` ${termo} `);

/** [palavra mais longa em comum, soma de todas]. Três letras já bastam como começo de palavra. */
function pontos(palavras: string[], nome: string): [number, number] {
  const doNome = limpar(nome).split(' ');
  const batem = palavras.filter((p) => doNome.some((n) => n === p || (p.length >= 3 && n.startsWith(p)))).map((p) => p.length);
  return [Math.max(0, ...batem), batem.reduce((s, n) => s + n, 0)];
}

/** Regra fixa, sem modelo: vence a palavra mais longa; empate no fim devolve as opções, nunca um palpite. */
export function interpretar(texto: string, estado: EstadoEscritorio): Leitura {
  const pedido = limpar(texto);
  if (pedido === '') return { tipo: 'nada' };
  const todas = pedido.split(' ');
  const tipos = todas.flatMap((p) => FILTROS[p] ?? []);
  const palavras = todas.filter((p) => !VAZIAS.has(p) && !(p in FILTROS));

  const fixos = Object.entries(PEDIDOS).map(([tipo, termos]) => {
    const maior = Math.max(0, ...termos.filter((termo) => contem(pedido, termo)).map((termo) => termo.length));
    return { achado: { tipo } as Achado, nota: [maior, maior] as [number, number] };
  });
  const nomeados = candidatos(estado)
    .filter(({ achado }) => tipos.length === 0 || tipos.includes(achado.tipo))
    .map(({ achado, nomes }) => {
      const notas = nomes.map((n): [number, number] => (limpar(n) === palavras.join(' ') || limpar(n) === pedido ? [Infinity, Infinity] : pontos(palavras, n)));
      return { achado, nota: notas.sort((a, b) => b[0] - a[0] || b[1] - a[1])[0]! };
    });

  const vivos = [...(tipos.length > 0 && nomeados.some((n) => n.nota[0] > 0) ? [] : fixos), ...nomeados].filter((c) => c.nota[0] > 0);
  const melhor = vivos.sort((a, b) => b.nota[0] - a.nota[0] || b.nota[1] - a.nota[1])[0];
  if (!melhor) return { tipo: 'nada' };
  const opcoes = vivos.filter((c) => c.nota[0] === melhor.nota[0] && c.nota[1] === melhor.nota[1]).map((c) => c.achado);
  return opcoes.length === 1 ? { tipo: 'achou', achado: opcoes[0]! } : { tipo: 'opcoes', opcoes };
}

const FRASES = {
  pt: {
    nada: 'Não achei. Peça um agente, uma sala, um projeto, um arquivo, "quem precisa de mim", "o que falta" ou "daily".',
    ninguemPrecisa: 'Ninguém precisa de você agora.',
    conta: (n: number, m: number) => `${n} ${n === 1 ? 'agente' : 'agentes'}, ${m} trabalhando.`,
    falta: (n: number, m: number) => `${n} em andamento, ${m} ${m === 1 ? 'travado' : 'travados'}.`,
    tarefas: (n: number, p: number, m: number) => `${n} em andamento, ${p === 0 ? '' : `${p} ${p === 1 ? 'travada' : 'travadas'}, `}${m} ${m === 1 ? 'entregue' : 'entregues'}.`,
    entregas: (n: number) => (n === 0 ? 'Nada entregue ainda.' : `${n} ${n === 1 ? 'entrega' : 'entregas'}.`),
    passagens: (n: number) => (n === 0 ? 'Nenhuma passagem de trabalho ainda.' : `${n} ${n === 1 ? 'passagem' : 'passagens'} de trabalho.`),
    arquivo: (quem: string) => `escrito por ${quem}.`,
    saiu: (quando: string) => `saiu às ${quando}.`,
    rodando: (n: number) => (n === 0 ? 'Ninguém trabalhando agora.' : `${n} trabalhando agora.`),
    predio: 'O andar inteiro',
    arquitetura: 'O leitor só lê os arquivos do Claude Code, o servidor local limpa e junta, e a tela mostra ao vivo.',
    malote: ['O Malote, o robô da Firma, aberto em partes.', 'Malote montado, pronto para rodar.'],
    sala: 'Sala',
    projeto: 'Projeto',
    fixos: { precisa: 'Quem precisa de mim', rodando: 'O que está rodando', predio: 'O prédio', arquitetura: 'Arquitetura da Firma', malote: 'O robô', falta: 'O que falta', tarefas: 'Tarefas', daily: 'Daily', passagens: 'Passagens de trabalho', entregas: 'Entregas' },
  },
  en: {
    nada: 'Not found. Ask for an agent, a room, a project, a file, "who needs me", "what is left" or "daily".',
    ninguemPrecisa: 'Nobody needs you right now.',
    conta: (n: number, m: number) => `${n} ${n === 1 ? 'agent' : 'agents'}, ${m} working.`,
    falta: (n: number, m: number) => `${n} in progress, ${m} stuck.`,
    tarefas: (n: number, p: number, m: number) => `${n} in progress, ${p === 0 ? '' : `${p} stuck, `}${m} delivered.`,
    entregas: (n: number) => (n === 0 ? 'Nothing delivered yet.' : `${n} ${n === 1 ? 'delivery' : 'deliveries'}.`),
    passagens: (n: number) => (n === 0 ? 'No work handoff yet.' : `${n} work ${n === 1 ? 'handoff' : 'handoffs'}.`),
    arquivo: (quem: string) => `written by ${quem}.`,
    saiu: (quando: string) => `left at ${quando}.`,
    rodando: (n: number) => (n === 0 ? 'Nobody is working right now.' : `${n} working right now.`),
    predio: 'The whole floor',
    arquitetura: 'The reader only reads Claude Code files, the local server cleans and merges them, and the screen shows it live.',
    malote: ['Malote, the Firma robot, taken apart.', 'Malote is back together, ready to roll.'],
    sala: 'Room',
    projeto: 'Project',
    fixos: { precisa: 'Who needs me', rodando: 'What is running', predio: 'The building', arquitetura: 'How Firma works', malote: 'The robot', falta: 'What is left', tarefas: 'Tasks', daily: 'Daily', passagens: 'Work handoffs', entregas: 'Deliveries' },
  },
};

export const naoAchei = (idioma: Idioma) => FRASES[idioma].nada;

function nomeDaSala(sala: number, estado: EstadoEscritorio, idioma: Idioma): string {
  const todas = salas(estado);
  const esta = todas.find((s) => s.sala === sala);
  if (!esta) return FRASES[idioma].sala;
  const departamento = donoDaSala(esta.dentro);
  const iguais = todas.filter((s) => donoDaSala(s.dentro) === departamento).map((s) => s.sala);
  return `${DEPARTAMENTOS[departamento].nome[idioma]}${iguais.length > 1 ? ` ${iguais.indexOf(sala) + 1}` : ''}`;
}

/** Nome curto de um achado, para a lista de opções. */
export function nomeDoAchado(achado: Achado, estado: EstadoEscritorio, idioma: Idioma): string {
  const f = FRASES[idioma];
  switch (achado.tipo) {
    case 'agente': return estado.agentes[achado.id] ? nomeDe(estado.agentes[achado.id]!, idioma) : nomeDe({ titulo: null, papel: 'subagente' }, idioma);
    case 'saida': return nomeDe({ titulo: estado.saidas.find((s) => s.id === achado.id)?.titulo ?? null, papel: 'subagente' }, idioma);
    case 'sala': return `${f.sala}: ${nomeDaSala(achado.sala, estado, idioma)}`;
    case 'projeto': return `${f.projeto}: ${achado.projeto}`;
    case 'arquivo': return achado.caminho;
    default: return f.fixos[achado.tipo];
  }
}

/** Uma frase curta com o estado de verdade, refeita a cada mudança. */
export function responder(achado: Achado, estado: EstadoEscritorio, idioma: Idioma, agora: number): string {
  const f = FRASES[idioma];
  const conta = (agentes: Agente[]) => {
    const { total, trabalhando } = contar({ ...estado, agentes: Object.fromEntries(agentes.map((a) => [a.id, a])) });
    return f.conta(total, trabalhando);
  };
  const nome = nomeDoAchado(achado, estado, idioma);
  switch (achado.tipo) {
    case 'agente':
    case 'saida': {
      const a = estado.agentes[achado.id];
      if (a) return `${nome}: ${frase(a, idioma)}, ${duracao(desdeQuando(a), agora)}.`;
      const s = estado.saidas.find((x) => x.id === achado.id);
      return s ? `${nome}: ${f.saiu(horaCurta(s.saiuEm, idioma))}` : f.nada;
    }
    case 'sala': return `${nomeDaSala(achado.sala, estado, idioma)}: ${conta(Object.values(estado.agentes).filter((a) => a.sala === achado.sala))}`;
    case 'projeto': return `${achado.projeto}: ${conta(Object.values(estado.agentes).filter((a) => a.projeto === achado.projeto))}`;
    case 'arquivo': {
      const nomes = achado.ids.map((id) => nomeDe(fichaDe(estado, id) ?? { titulo: null, papel: 'subagente' }, idioma));
      return `${achado.caminho}: ${f.arquivo(new Intl.ListFormat(idioma).format(new Set(nomes)))}`;
    }
    case 'precisa': {
      const [primeiro] = filaDeQuemPrecisa(estado);
      return primeiro ? `${nomeDe(primeiro, idioma)}: ${pedidoPorExtenso(primeiro, idioma)}` : f.ninguemPrecisa;
    }
    case 'rodando': return f.rodando(contar(estado).trabalhando);
    case 'predio': return `${f.predio}: ${conta(Object.values(estado.agentes))}`;
    case 'arquitetura': return f.arquitetura;
    case 'malote': return f.malote[achado.montado ? 1 : 0]!;
    case 'falta': return f.falta(daily(estado).andando.length, daily(estado).travados.length);
    case 'tarefas': return f.tarefas(daily(estado).andando.length, daily(estado).travados.length, daily(estado).terminaram.length);
    case 'entregas': return f.entregas(daily(estado).terminaram.length);
    case 'passagens': return f.passagens(encontros(estado).length);
    case 'daily': return SELO_DAILY[idioma];
  }
}
