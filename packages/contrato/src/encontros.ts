/**
 * Encontros e daily: contas puras sobre o estado, sem evento novo.
 * Regra: separar conversa real de animação. Nada aqui inventa fala, ata ou reunião.
 *   - Encontro só existe quando o chefe chama dois ou mais agentes de uma vez. Isso aconteceu de verdade.
 *   - Daily é montada do histórico. Ninguém conversou, e a tela diz isso (SELO_DAILY).
 */
import type { Agente, EstadoEscritorio, Saida } from './contrato.ts';
import type { Bilingue } from './catalogo.ts';

export const SELO_DAILY: Bilingue = { pt: 'Montada a partir do histórico. Ninguém conversou.', en: 'Built from the activity log. Nobody talked.' };
/** Chamadas do mesmo chefe com até este intervalo entre uma e outra são a mesma passagem. */
export const INTERVALO_DA_PASSAGEM_MS = 5000;

/** Só 'passagem' e 'daily' existem na v1. As outras são nomes reservados para a v1.2: gastam uso e pedem confirmação com custo. */
export const TIPOS_DE_ENCONTRO = {
  passagem: { nome: { pt: 'Passagem de trabalho', en: 'Work handoff' }, versao: 'v1' },
  daily: { nome: { pt: 'Daily', en: 'Daily' }, versao: 'v1' },
  sprint: { nome: { pt: 'Planejamento da sprint', en: 'Sprint planning' }, versao: 'v1.2' },
  retrospectiva: { nome: { pt: 'Retrospectiva', en: 'Retrospective' }, versao: 'v1.2' },
  arquitetura: { nome: { pt: 'Revisão de arquitetura', en: 'Architecture review' }, versao: 'v1.2' },
} as const satisfies Record<string, { nome: Bilingue; versao: string }>;

/** Placa da porta. Na v1 só 'em_andamento' e 'concluida' têm origem real; as outras esperam a v1.2. */
export type SituacaoDoEncontro = 'marcada' | 'comecando' | 'em_andamento' | 'concluida' | 'cancelada';

export interface Encontro {
  id: string;
  tipo: 'passagem';
  chefeId: string;
  /** Pauta = título da tarefa de cada um. */
  participantes: { id: string; titulo: string | null; resultado: 'trabalhando' | 'entregou' | 'falhou' }[];
  /** Primeira e última chamada. O encontro é a distribuição, não o trabalho que vem depois. */
  inicio: string;
  fim: string;
  /** 'em_andamento' até todos entregarem ou saírem. */
  situacao: Extract<SituacaoDoEncontro, 'em_andamento' | 'concluida'>;
}

export const TEXTO_DA_SITUACAO: Record<Encontro['situacao'], Bilingue> = {
  em_andamento: { pt: 'Em andamento', en: 'In progress' },
  concluida: { pt: 'Concluída', en: 'Done' },
};
export const TEXTO_DO_RESULTADO: Record<Encontro['participantes'][number]['resultado'], Bilingue> = {
  trabalhando: { pt: 'trabalhando', en: 'working' },
  entregou: { pt: 'entregou', en: 'delivered' },
  falhou: { pt: 'falhou', en: 'failed' },
};

/** Do mais novo ao mais antigo. */
export function encontros(estado: EstadoEscritorio): Encontro[] {
  const presentes = Object.values(estado.agentes).filter((a) => a.papel === 'subagente' && a.paiId !== null).map((a: Agente) => ({ id: a.id, paiId: a.paiId!, titulo: a.titulo, em: a.entrouEm, resultado: 'trabalhando' as const }));
  const sairam = estado.saidas.filter((s: Saida) => s.paiId !== null).map((s) => ({ id: s.id, paiId: s.paiId!, titulo: s.titulo, em: s.entrouEm, resultado: s.motivo === 'terminou' ? ('entregou' as const) : ('falhou' as const) }));
  const grupos: (typeof presentes[number] | typeof sairam[number])[][] = [];
  for (const p of [...presentes, ...sairam].sort((a, b) => a.paiId.localeCompare(b.paiId) || a.em.localeCompare(b.em))) {
    const ultimo = grupos.at(-1)?.at(-1);
    if (ultimo && ultimo.paiId === p.paiId && Date.parse(p.em) - Date.parse(ultimo.em) <= INTERVALO_DA_PASSAGEM_MS) grupos.at(-1)!.push(p);
    else grupos.push([p]);
  }
  return grupos.filter((g) => g.length >= 2).map((g): Encontro => ({
    id: `passagem:${g[0]!.id}`, tipo: 'passagem', chefeId: g[0]!.paiId, inicio: g[0]!.em, fim: g.at(-1)!.em,
    participantes: g.map(({ id, titulo, resultado }) => ({ id, titulo, resultado })),
    situacao: g.some((p) => p.resultado === 'trabalhando') ? 'em_andamento' : 'concluida',
  })).sort((a, b) => b.inicio.localeCompare(a.inicio));
}

export interface Daily {
  terminaram: Saida[];
  andando: Agente[];
  /** Esperam o usuário, estão bloqueados ou acabaram de falhar. */
  travados: Agente[];
}

/** Título de cada coluna. */
export const TEXTO_DA_DAILY: Record<keyof Daily, Bilingue> = {
  terminaram: { pt: 'Entregue', en: 'Delivered' },
  andando: { pt: 'Em andamento', en: 'In progress' },
  travados: { pt: 'Travado', en: 'Stuck' },
};

export function daily(estado: EstadoEscritorio): Daily {
  const todos = Object.values(estado.agentes);
  const travado = (a: Agente) => a.estado === 'aguardando' || a.estado === 'bloqueado' || a.estado === 'erro';
  return {
    terminaram: estado.saidas.filter((s) => s.motivo === 'terminou'),
    andando: todos.filter((a) => !travado(a) && a.estado !== 'ocioso' && a.estado !== 'sem_sinal'),
    travados: todos.filter(travado),
  };
}
