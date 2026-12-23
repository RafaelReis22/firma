import type { Agente, DepartamentoId } from '@firma/contrato';

/** Onde fica cada sala, em metros, com o centro do prédio na origem. Atrás é -z. As colunas novas nascem à esquerda. */
export type Ponto = readonly [x: number, z: number];
export const PASSO = 9.12;
export const CORREDOR = -0.06;
export const DIRECAO: Ponto = [4.56, -4.66];
export const REUNIAO: Ponto = [4.56, 4.66];
export const CONVIVENCIA: Ponto = [13.68, 4.66];
/** Anexo ligado pela recepção. */
export const ACADEMIA: Ponto = [17.76, -4.76];
export const SALAS_DO_PREDIO = 4;

export function centroDaSala(sala: number): Ponto {
  if (sala === 0) return DIRECAO;
  const coluna = Math.ceil(sala / 2);
  return [4.56 - coluna * PASSO, sala % 2 === 1 ? -4.66 : 4.66];
}

/** Quantas colunas além das do prédio são precisas para a maior sala ocupada. */
export const colunasNovas = (ocupadas: Iterable<number>): number => Math.max(0, Math.ceil((Math.max(0, ...ocupadas) - SALAS_DO_PREDIO) / 2));

const FAMILIA: Record<string, readonly DepartamentoId[]> = {
  '#b5754f': ['produto', 'entrega', 'marketing'],
  '#7d8ea8': ['arquitetura', 'design', 'pesquisa'],
  '#c79a3a': ['frontend', 'backend', 'dados', 'ia'],
  '#8a8f63': ['qualidade', 'revisao', 'seguranca'],
  '#8a5f66': ['infra', 'confiabilidade', 'suporte', 'documentacao'],
};
export const tapeteDe = (d: DepartamentoId): string => Object.entries(FAMILIA).find(([, l]) => l.includes(d))?.[0] ?? '#8f8a80';

/** Quem está em cada lugar: "sala-mesa" -> agente. Sem mesa, fica de fora. */
export function lugares(agentes: Iterable<Agente>): Map<string, Agente> {
  const m = new Map<string, Agente>();
  for (const a of agentes) if (a.sala !== null && a.mesa !== null) m.set(`${a.sala}-${a.mesa}`, a);
  return m;
}

/** Número estável tirado do id: o mesmo agente tem sempre o mesmo corpo. */
export function sorteDe(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}
