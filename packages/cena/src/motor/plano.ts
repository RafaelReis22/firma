import type { Agente, DepartamentoId } from '@firma/contrato';

/** Onde fica cada sala, em metros, com o centro do prédio na origem. Atrás é -z. A entrada é na ponta esquerda e as colunas novas nascem à direita. */
export type Ponto = readonly [x: number, z: number];
export const PASSO = 9.12;
export const CORREDOR = -0.06;
export const RECEPCAO: Ponto = [-13.68, 4.66];
export const ACADEMIA: Ponto = [-11.82, -4.66];
export const DIRECAO: Ponto = [-4.56, -4.66];
export const OFICINA: Ponto = [-4.56, 4.66];
export const REUNIAO: Ponto = [4.56, -4.66];
export const CONVIVENCIA: Ponto = [4.56, 4.66];
export const SALAS_DO_PREDIO = 4;
/** Colunas do prédio sem anexo, contando a da entrada. */
export const COLUNAS = 5;

export function centroDaSala(sala: number): Ponto {
  if (sala === 0) return DIRECAO;
  return [4.56 + Math.ceil(sala / 2) * PASSO, sala % 2 === 1 ? -4.66 : 4.66];
}
/** Quantas colunas além das do prédio são precisas para a maior sala ocupada. */
export const colunasNovas = (ocupadas: Iterable<number>): number => Math.max(0, Math.ceil((Math.max(0, ...ocupadas) - SALAS_DO_PREDIO) / 2));

/** Os três jeitos de arrumar seis mesas. Alternam conforme a sala nasce: a de trás, a da frente e as do lado nunca repetem. */
export const ARRANJOS = ['equipe-ilha', 'equipe-bancada', 'equipe-duplas'] as const;
export type Arranjo = (typeof ARRANJOS)[number];
export const arranjoDe = (sala: number): Arranjo => ARRANJOS[(sala - 1) % ARRANJOS.length]!;

export type Canto = 'produto' | 'arquitetura' | 'desenvolvimento' | 'qualidade' | 'neutro';
const CANTO: Partial<Record<DepartamentoId, Canto>> = { produto: 'produto', arquitetura: 'arquitetura', ia: 'arquitetura', frontend: 'desenvolvimento', backend: 'desenvolvimento', infra: 'desenvolvimento', qualidade: 'qualidade', revisao: 'qualidade' };
/** O canto de cada time, no fundo à esquerda da sala. Time sem canto próprio fica com a estante. */
export const cantoDe = (d: DepartamentoId | null): Canto => (d && CANTO[d]) ?? 'neutro';

const FAMILIA: Record<string, readonly DepartamentoId[]> = {
  '#4a6596': ['produto', 'entrega', 'marketing'],
  '#8a4f3c': ['arquitetura', 'ia', 'pesquisa'],
  '#5c4a86': ['frontend', 'backend', 'dados', 'design'],
  '#3f6b55': ['qualidade', 'revisao', 'seguranca'],
  '#3c6a78': ['infra', 'confiabilidade', 'suporte', 'documentacao'],
};
const LINHA: Record<string, string> = { '#4a6596': '#4f8dff', '#8a4f3c': '#ff7d5c', '#5c4a86': '#a98bff', '#3f6b55': '#58d79a', '#3c6a78': '#63cfe6' };
export const TAPETE_LIVRE = '#46546e';
export const tapeteDe = (d: DepartamentoId): string => Object.entries(FAMILIA).find(([, l]) => l.includes(d))?.[0] ?? TAPETE_LIVRE;
/** A linha de luz da parede segue a família do tapete. */
export const linhaDe = (tapete: string): string => LINHA[tapete] ?? '#9cc3ff';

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
