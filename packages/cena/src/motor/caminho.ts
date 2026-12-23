import { CORREDOR } from './plano.ts';

/** Ponto de rota em metros; o terceiro valor marca ponto de corredor. */
export type Passagem = readonly [x: number, z: number, corredor?: boolean];
export interface Trilha { s: [number, number][]; soma: number[]; total: number }

const longe = (a: Passagem, b: Passagem) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** No corredor, cada sentido tem a sua faixa. */
export const mao = (r: readonly Passagem[]): Passagem[] => r.map(([x, z, c], i) => {
  if (!c) return [x, z];
  const depois = r[i + 1], antes = r[i - 1], rumo = depois?.[2] ? depois[0] - x : antes?.[2] ? x - antes[0] : 0;
  return [x, z + Math.sign(rumo) * 0.3];
});

/** Liga os pontos com cantos arredondados e mede o comprimento. */
export function trilha(pontos: readonly Passagem[]): Trilha {
  const p = pontos.filter((a, i) => i === 0 || longe(a, pontos[i - 1]!) > 0.05);
  const inicio = p[0] ?? [0, CORREDOR];
  if (p.length < 2) p.push([inicio[0] + 0.01, inicio[1]]);
  const s: [number, number][] = [[inicio[0], inicio[1]]];
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1]!, b = p[i]!, c = p[i + 1]!, d1 = longe(a, b), d2 = longe(c, b), r = Math.min(0.45, d1 / 2, d2 / 2);
    const e = [b[0] + ((a[0] - b[0]) * r) / d1, b[1] + ((a[1] - b[1]) * r) / d1] as const, f = [b[0] + ((c[0] - b[0]) * r) / d2, b[1] + ((c[1] - b[1]) * r) / d2] as const;
    for (let k = 0; k <= 5; k++) {
      const t = k / 5, u = 1 - t;
      s.push([u * u * e[0] + 2 * u * t * b[0] + t * t * f[0], u * u * e[1] + 2 * u * t * b[1] + t * t * f[1]]);
    }
  }
  const fim = p.at(-1)!;
  s.push([fim[0], fim[1]]);
  const soma = [0];
  for (let i = 1; i < s.length; i++) soma.push(soma[i - 1]! + Math.hypot(s[i]![0] - s[i - 1]![0], s[i]![1] - s[i - 1]![1]));
  return { s, soma, total: soma.at(-1)! };
}
