import { APARENCIA, grupoDe } from '@firma/contrato';
import type { Agente, DepartamentoId, EstadoEscritorio } from '@firma/contrato';
import { ACADEMIA, CONVIVENCIA, OFICINA, RECEPCAO, REUNIAO, SALAS_DO_PREDIO, arranjoDe, centroDaSala, colunasNovas } from '../motor/plano.ts';
import type { Ponto } from '../motor/plano.ts';
import { FICHAS } from '../motor/recursos.ts';
import { ARESTAS } from './luz.ts';
import type { P3 } from './luz.ts';
import type { Tom } from './papel.ts';

// O prédio em caixas, para desenhar só com linhas, e as contas que os anéis mostram. Nada aqui depende da placa de vídeo.
/** Centro, tamanho e giro em graus. Medidas em metros, como em andar.json: x para a direita, y para o fundo, z para cima. */
export type Caixa = readonly [x: number, y: number, z: number, w: number, d: number, h: number, giro?: number];
type Aresta = readonly [P3, P3];

export const tomDe = (a: Pick<Agente, 'estado' | 'ferramenta'>): Tom => { const grupo = grupoDe(a); return grupo === 'trabalhando' ? 'acesa' : grupo === 'precisa' ? 'chama' : 'quieta'; };

/** As doze arestas de cada caixa, com y para cima. `menor` deixa de fora o que seria só ruído de longe. */
export function arestas(caixas: readonly Caixa[], menor = 0): Aresta[] {
  return caixas.flatMap(([x, y, z, w, d, h, giro = 0]) => {
    const s = Math.sin((giro * Math.PI) / 180), c = Math.cos((giro * Math.PI) / 180);
    const canto = (i: number): P3 => { const a = (i & 1 ? 0.5 : -0.5) * w, b = (i & 2 ? 0.5 : -0.5) * d; return [x + a * c - b * s, z + (i & 4 ? 0.5 : -0.5) * h, -(y + a * s + b * c)]; };
    return ARESTAS.map(([i, j]): Aresta => [canto(i), canto(j)]).filter(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) >= menor);
  });
}

/** Mesa de equipe com a cadeira e as telas, em volta do centro dela. Quem senta olha para -x. */
export const MESA: readonly Caixa[] = [
  [0, 0, 0.735, 0.8, 1.6, 0.03], ...([[-0.35, -0.75], [-0.35, 0.75], [0.35, -0.75], [0.35, 0.75]] as const).map(([x, y]): Caixa => [x, y, 0.36, 0.035, 0.035, 0.72]),
  [0.12, 0, 0.759, 0.135, 0.37, 0.012], [-0.06, 0.6, 0.245, 0.42, 0.2, 0.45], [-0.02, -0.58, 0.29, 0.46, 0.4, 0.54], [0.6, 0, 0.475, 0.48, 0.5, 0.07], [0.845, 0, 0.8, 0.05, 0.46, 0.48],
  [-0.26, 0, 1.13, 0.02, 0.614, 0.354], [-0.124, -0.575, 1.13, 0.02, 0.544, 0.314, 28],
];
export const MESA_DO_CHEFE: readonly Caixa[] = [
  [-0.12, 0, 0.728, 1.04, 2.5, 0.044], [-0.12, -1.14, 0.353, 0.92, 0.05, 0.706], [-0.12, 1.14, 0.353, 0.92, 0.05, 0.706], [-0.5, 0, 0.45, 0.03, 2.23, 0.46], [0.12, 0, 0.759, 0.135, 0.37, 0.012],
  [-0.29, 0, 1.16, 0.02, 0.714, 0.409], [-0.139, -0.66, 1.16, 0.02, 0.614, 0.354, 28], [-0.139, 0.66, 1.16, 0.02, 0.614, 0.354, -28], [0.62, 0, 0.475, 0.48, 0.5, 0.07], [0.865, 0, 0.9, 0.05, 0.46, 0.74],
];
const girada = (caixas: readonly Caixa[], [X, Y, giro = 0]: readonly [number, number, number?]): Caixa[] => { const s = Math.sin((giro * Math.PI) / 180), c = Math.cos((giro * Math.PI) / 180); return caixas.map(([x, y, z, w, d, h, g = 0]) => [X + x * c - y * s, Y + x * s + y * c, z, w, d, h, g + giro]); };

const CASCA: readonly Caixa[] = [[0, 0, 0, 9, 7, 0.02], [0, 3.5, 1.5, 9, 0.12, 3]];
const JANELAS: readonly Caixa[] = [[-4.5, 0, 1.5, 0.1, 7, 3], [-4.5, 0, 2.1, 0.06, 7, 0.03], ...[-2.08, -0.69, 0.69, 2.08].map((y): Caixa => [-4.5, y, 1.5, 0.06, 0.05, 3])];
const cadeira = (x: number, y: number, giro: number): Caixa => [x, y, 0.45, 0.5, 0.5, 0.9, giro];
const FIXAS: Record<string, { centro: Ponto; caixas: readonly Caixa[] }> = {
  recepcao: { centro: RECEPCAO, caixas: [...CASCA, [-1.95, 1.55, 0.53, 3.1, 0.56, 1.06], [-3.88, -1.55, 0.4, 0.82, 2.1, 0.7], [-2.62, -1.55, 0.38, 0.6, 0.95, 0.03]] },
  academia: { centro: ACADEMIA, caixas: [[-1.86, 0, 0, 9.12, 7, 0.02], [-1.92, 3.5, 1.5, 9.24, 0.12, 3], [-6.4, 0, 1.5, 0.1, 7, 3], [1.42, 2.05, 0.65, 1.72, 0.72, 1.3], [1.42, 0.95, 0.65, 1.72, 0.72, 1.3], [1.57, -0.3, 0.6, 1.2, 0.5, 1.2], [-1.62, 1.45, 0.95, 1.04, 0.07, 1.9], [0.75, -1.8, 0.012, 1.8, 0.64, 0.02], [0.75, -2.62, 0.012, 1.8, 0.64, 0.02]] },
  oficina: { centro: OFICINA, caixas: [[0, -0.75, 0, 9.12, 8.5, 0.02], [0, 3.5, 1.5, 9.12, 0.12, 3], [-4.5, -0.75, 1.5, 0.1, 8.5, 3], [-1.15, 3.12, 0.45, 5.9, 0.72, 0.9], [-4.27, 1.3, 1, 0.42, 2.2, 2], [-4.1, -4.06, 0.37, 0.74, 1.7, 0.74], [-2.58, -2.78, 0.5, 2.2, 0.7, 1, 7], [4.22, -1.22, 0.66, 0.46, 0.86, 1.32], ...[0, 30, 60].map((g): Caixa => [0.35, -0.55, 0.33, 1.24, 1.24, 0.66, g])] },
  reuniao: { centro: REUNIAO, caixas: [...CASCA, [-4.5, 0, 1.5, 0.12, 7, 3], [0.55, -0.35, 0.735, 1.4, 4.1, 0.04], [0.55, 3.455, 1.5, 2.3, 0.05, 1.3], ...[-1.82, -0.84, 0.14, 1.12].flatMap((y) => [cadeira(1.6, y, 0), cadeira(-0.5, y, 0)])] },
  convivencia: { centro: CONVIVENCIA, caixas: [...CASCA, [-4.5, 0, 1.5, 0.12, 7, 3], [1.75, 3.19, 0.46, 3.5, 0.6, 0.9], [1.7, 0.85, 0.53, 0.8, 0.8, 1.06], [-1.85, 0.95, 0.4, 0.88, 2.1, 0.8], [-4.26, 0.95, 0.27, 0.42, 2, 0.34], [-2.9, -2.05, 0.44, 0.86, 0.86, 0.04], [2.45, -1.95, 0.8, 1.4, 0.76, 0.24]] },
};
export interface Posto { sala: number; mesa: number; /** Centro da mesa, no mundo. */ x: number; z: number; caixas: readonly Caixa[] }
export interface SalaDeLuz { chave: string; numero: number | null; centro: Ponto; caixas: readonly Caixa[]; postos: Posto[] }

/** As salas do prédio de agora: as fixas, as quatro de equipe e as que nasceram depois. */
export function salasDeLuz(ocupadas: Iterable<number>): SalaDeLuz[] {
  const total = SALAS_DO_PREDIO + colunasNovas(ocupadas) * 2, equipe = Array.from({ length: Math.min(total, 11) }, (_, i) => i + 1);
  const numerada = (numero: number, caixas: readonly Caixa[]): SalaDeLuz => {
    const centro = centroDaSala(numero), { postos } = FICHAS[numero === 0 ? 'direcao' : arranjoDe(numero)];
    return { chave: String(numero), numero, centro, caixas, postos: postos.map((p, mesa) => ({ sala: numero, mesa, x: centro[0] + p[0], z: centro[1] - p[1], caixas: girada(numero === 0 ? MESA_DO_CHEFE : MESA, p) })) };
  };
  return [
    ...Object.entries(FIXAS).map(([chave, s]): SalaDeLuz => ({ chave, numero: null, ...s, postos: [] })),
    numerada(0, [...CASCA, ...JANELAS, [-2.85, 3.3, 1.1, 2.7, 0.36, 2.2], [-3.9, -1.75, 0.4, 0.86, 2.2, 0.7], [-2.45, -1.75, 0.36, 0.7, 1.2, 0.04]]),
    ...equipe.map((n) => numerada(n, [...CASCA, ...JANELAS])),
  ];
}

export interface Marca { /** Minutos atrás, de 0 a 60. */ ha: number; tipo: 'batida' | 'chamou' | 'saiu' }
/** A última hora do escritório: cada batida do cartão de ponto, cada pedido e cada saída, na hora em que aconteceu. */
export function ultimaHora(estado: EstadoEscritorio, agora: number): Marca[] {
  const marcas = [
    ...Object.values(estado.agentes).flatMap((a) => a.batidas.map((b) => ({ em: b.em, tipo: APARENCIA[b.estado].luz === 'chamando' ? ('chamou' as const) : ('batida' as const) }))),
    ...estado.saidas.flatMap((s) => [...s.batidas.map((b) => ({ em: b.em, tipo: 'batida' as const })), { em: s.saiuEm, tipo: 'saiu' as const }]),
  ];
  const peso = { saiu: 2, chamou: 1, batida: 0 }, porVez = new Map<number, Marca>(); // uma marca a cada 12 s: a mais importante
  for (const { em, tipo } of marcas) { const ha = (agora - Date.parse(em)) / 60_000, vez = Math.round(ha * 5); if (ha < 0 || ha > 59) continue; const antes = porVez.get(vez); if (!antes || peso[antes.tipo] < peso[tipo]) porVez.set(vez, { ha, tipo }); }
  return [...porVez.values()].sort((a, b) => a.ha - b.ha);
}

export interface Time { departamento: DepartamentoId; total: number; acesos: number; tom: Tom }
/** Quantas pessoas de cada departamento estão aqui, do maior para o menor. */
export function times(agentes: Iterable<Agente>): Time[] {
  const m = new Map<DepartamentoId, Time>();
  for (const a of agentes) { const tom = tomDe(a), t = m.get(a.departamento) ?? { departamento: a.departamento, total: 0, acesos: 0, tom: 'quieta' }; m.set(a.departamento, { ...t, total: t.total + 1, acesos: t.acesos + Number(tom === 'acesa'), tom: t.tom === 'chama' || tom === 'chama' ? 'chama' : t.tom === 'acesa' ? 'acesa' : tom }); }
  return [...m.values()].sort((a, b) => b.total - a.total || a.departamento.localeCompare(b.departamento));
}
