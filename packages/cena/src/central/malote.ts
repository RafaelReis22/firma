// O Malote em luz: o mesmo desenho do robô da Oficina, em peças que se soltam, flutuam em volta da mesa e voltam para o lugar.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Tracos, peleDeLuz, prende } from './luz.ts';
import type { P3, PeleDeLuz, Risco } from './luz.ts';
import type { TextosDeLuz } from './textos.ts';

const { PI, sin, cos } = Math, bloco = (w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0): THREE.BufferGeometry => (r ? new RoundedBoxGeometry(w, h, d, 4, r) : new THREE.BoxGeometry(w, h, d).toNonIndexed()).translate(x, y, z), disco = (r: number, l: number, x: number, y: number, z: number, n = 36): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, l, n).rotateZ(PI / 2).translate(x, y, z).toNonIndexed();
/** Corta a caixa em x = 0 e fica com um lado, oco. */
function metade(g: THREE.BufferGeometry, lado: 1 | -1): THREE.BufferGeometry {
  type Vertice = { v: number[]; n: number[] }; const P = g.attributes.position!, N = g.attributes.normal!, p: number[] = [], n: number[] = [], le = (a: typeof P, i: number) => [a.getX(i), a.getY(i), a.getZ(i)], entre = (a: number[], b: number[], m: number) => a.map((x, c) => x + (b[c]! - x) * m);
  for (let i = 0; i < P.count; i += 3) {
    const t = [0, 1, 2].map((k): Vertice => ({ v: le(P, i + k), n: le(N, i + k) })), f: Vertice[] = []; t.forEach((a, k) => { const b = t[(k + 1) % 3]!, da = a.v[0]! * lado, db = b.v[0]! * lado; if (da >= 0) f.push(a); if (da >= 0 !== db >= 0) { const m = da / (da - db); f.push({ v: entre(a.v, b.v, m), n: entre(a.n, b.n, m) }); } });
    for (let k = 1; k + 1 < f.length; k++) for (const q of [f[0]!, f[k]!, f[k + 1]!]) { p.push(...q.v); n.push(...q.n); }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
}
const redondo = (t: Tracos, [x, y, z]: P3, w: number, h: number, r: number, op: Risco, plano: 'xy' | 'xz' | 'yz' = 'yz') => { const s: P3[] = []; for (const [cx, cy, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) for (let k = 0; k <= 5; k++) { const g = (a + k / 5) * PI / 2, u = cx * (w / 2 - r) + cos(g) * r, v = cy * (h / 2 - r) + sin(g) * r; s.push(plano === 'yz' ? [x, y + v, z + u] : plano === 'xy' ? [x + u, y + v, z] : [x + u, y, z + v]); } t.poli([...s, s[0]!], op); };

interface Peca { id: string; nome?: keyof TextosDeLuz['malote']; /** Centro. */ c: P3; /** Para onde flutua. */ vai: P3; /** Onde fica a etiqueta. */ et?: P3; gira?: number; rola?: boolean; solido: number; passo: number; lados?: boolean; ambar?: number; geo: () => THREE.BufferGeometry[]; tr: (t: Tracos) => void }
const CHIPS = [[-.06, .03, .040], [.02, .035, .030], [.066, -.01, .022], [-.03, -.035, .026]] as const;
// a frente é +z; medidas em metros, as mesmas do robô de verdade
const PECAS: readonly Peca[] = [
  { id: 'chassi', c: [0, .125, 0], vai: [0, -.03, 0], solido: .55, passo: 90, geo: () => [bloco(.33, .09, .30, 0, .125, 0, .02), new THREE.SphereGeometry(.038, 20, 14).toNonIndexed().translate(0, .038, .115), disco(.026, .07, -.115, .18, -.015), disco(.026, .07, .115, .18, -.015)], tr(t) { redondo(t, [0, .17, 0], .33, .30, .02, { cor: 'claro', brilho: .8 }, 'xz'); redondo(t, [0, .08, 0], .33, .30, .02, { brilho: .6 }, 'xz'); } },
  { id: 'cascoE', nome: 'casco', c: [-.09, .285, 0], vai: [-.32, .15, -.08], gira: .42, et: [-.13, .20, 0], solido: .9, passo: 74, lados: true, geo: () => [metade(new RoundedBoxGeometry(.36, .25, .32, 4, .052), -1).translate(0, .285, 0)], tr(t) { redondo(t, [0, .285, 0], .32, .25, .052, { cor: 'branco', brilho: 1, grosso: 1.3 }); redondo(t, [-.18, .285, 0], .22, .15, .02, { brilho: .55 }); } },
  { id: 'cascoD', c: [.09, .285, 0], vai: [.32, .15, -.08], gira: -.42, solido: .9, passo: 74, lados: true, geo: () => [metade(new RoundedBoxGeometry(.36, .25, .32, 4, .052), 1).translate(0, .285, 0)], tr(t) { redondo(t, [0, .285, 0], .32, .25, .052, { cor: 'branco', brilho: 1, grosso: 1.3 }); redondo(t, [.18, .285, 0], .22, .15, .02, { brilho: .55 }); t.seg([.15, .40, -.135], [.15, .74, -.135], { cor: 'claro', brilho: .9, grosso: 1.3 }); t.poli([[.15, .735, -.135], [.15, .655, -.135], [.15, .695, -.025], [.15, .735, -.135]], { cor: 'acesa', brilho: 1, grosso: 1.4 }); } },
  { id: 'bandeja', nome: 'bandeja', c: [0, .418, -.01], vai: [0, .145, 0], et: [.24, .10, 0], solido: .6, passo: 160, geo: () => [bloco(.30, .034, .25, 0, .418, -.01, .012)], tr(t) { redondo(t, [0, .436, -.01], .30, .25, .012, { cor: 'claro', brilho: .9 }, 'xz'); redondo(t, [0, .437, -.052], .225, .085, .004, { cor: 'branco', brilho: 1, grosso: 1.2 }, 'xz'); } },
  { id: 'papel', c: [0, .52, -.06], vai: [0, .205, -.02], solido: .25, passo: 6, lados: true, geo: () => [0, 1, 2, 3].map((i) => bloco(.20, .17 - i * .012, .0025, -.012 + i * .006, .515, -.045 - i * .014)), tr(t) { for (let i = 0; i < 4; i++) t.caixa([-.012 + i * .006, .515, -.045 - i * .014], [.20, .17 - i * .012, .0025], { cor: 'branco', brilho: .75 }); for (let l = 0; l < 6; l++) t.seg([-.09, .575 - l * .022, -.043], [-.09 + [.15, .12, .16, .09, .14, .07][l]!, .575 - l * .022, -.043], { cor: l === 0 ? 'acesa' : 'claro', brilho: .8 }); } },
  { id: 'rosto', c: [0, .318, .158], vai: [-.19, -.05, .34], gira: -.12, solido: .7, passo: 150, geo: () => [bloco(.25, .13, .016, 0, .318, .158, .007)], tr(t) { redondo(t, [0, .318, .167], .25, .13, .012, { cor: 'claro', brilho: .95 }, 'xy'); for (const s of [-1, 1]) for (const d of [-.006, 0, .006]) t.seg([s * .052 + d, .297, .169], [s * .052 + d, .339, .169], { cor: 'acesa', brilho: 1, grosso: 2.2 }); } },
  { id: 'placa', nome: 'placa', c: [0, .275, .085], vai: [.19, -.06, .38], gira: .14, et: [.17, -.09, .02], solido: .5, passo: 40, geo: () => [bloco(.21, .135, .006, 0, .275, .085), ...CHIPS.map(([a, b, d]) => bloco(d, d * .8, .008, a, .275 + b, .091))], tr(t) {
    t.caixa([0, .275, .085], [.21, .135, .006], { cor: 'branco', brilho: .95, grosso: 1.2 }); CHIPS.forEach(([a, b, d], i) => t.caixa([a, .275 + b, .091], [d, d * .8, .008], { cor: i ? 'claro' : 'acesa', brilho: 1 })); const z = .089; for (const [a, b, c2, d] of [[-.04, .03, .005, .035], [.035, .03, .066, .0], [-.03, -.022, -.03, .01], [-.017, -.035, .055, -.035], [.066, -.02, .066, -.05], [-.06, .012, -.09, -.02], [-.09, -.02, -.09, -.055], [.02, .02, .02, -.01], [.02, -.01, .055, -.01]] as const) t.seg([a, .275 + b, z], [c2, .275 + d, z], { brilho: .9 }); for (let i = 0; i < 8; i++) t.seg([-.085 + i * .012, .212, z], [-.085 + i * .012, .222, z], { cor: 'acesa', brilho: .9, grosso: 1.4 }); } },
  { id: 'bateria', nome: 'bateria', c: [0, .205, -.05], vai: [.03, .12, -.52], et: [.05, .13, 0], solido: .9, passo: 110, ambar: 1, geo: () => [bloco(.20, .065, .11, 0, .205, -.05, .006), disco(.010, .014, -.107, .215, -.05, 14), disco(.010, .014, .107, .215, -.05, 14)], tr(t) { t.caixa([0, .205, -.05], [.20, .065, .11], { cor: 'acesa', brilho: 1, grosso: 1.3 }); for (const x of [-.05, 0, .05]) t.seg([x, .2385, -.105], [x, .2385, .005], { cor: 'acesa', brilho: .6 }); } },
  ...([-1, 1] as const).map((s): Peca => ({ id: s < 0 ? 'rodaE' : 'rodaD', ...(s < 0 ? { nome: 'rodas' as const } : {}), c: [s * .196, .105, -.015], vai: [s * .37, .0, .08], rola: true, gira: s * -.25, et: [-.12, -.10, .04], solido: .8, passo: 0, geo: () => [disco(.105, .040, s * .196, .105, -.015), disco(.060, .030, s * .208, .105, -.015, 28), disco(.014, .030, s * .214, .105, -.015, 12)], tr(t) { for (const [x, r, b] of [[.176, .105, .8], [.216, .105, 1], [.2235, .060, .9]] as const) t.arco([s * x, .105, -.015], r, { eixo: 'x', n: 36, cor: 'claro', brilho: b }); for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2, y = .105 + cos(a) * .105, z = -.015 + sin(a) * .105; t.seg([s * .176, y, z], [s * .216, y, z], { brilho: .7 }); } for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; t.seg([s * .224, .105 + cos(a) * .018, -.015 + sin(a) * .018], [s * .224, .105 + cos(a) * .056, -.015 + sin(a) * .056], { cor: 'acesa', brilho: .95, grosso: 1.5 }); } } })),
];

export interface EtiquetaDaPeca { nome: keyof TextosDeLuz['malote']; p: P3; lado: number; baixo: boolean }
interface Montada { q: Peca; eixo: THREE.Group; u: PeleDeLuz['u']; ut: Record<string, THREE.IUniform>; i: number }
/** O robô de luz: `quer` 1 abre em peças, 0 monta. */
export class Malote {
  readonly g = new THREE.Group(); readonly etiquetas: EtiquetaDaPeca[] = [];
  /** 0 montado, 1 aberto. */
  aberto = 0; quer: 0 | 1 = 0; forca = 1;
  #partes: Montada[]; #guias: Record<string, THREE.IUniform>;
  constructor() {
    const guias = new Tracos();
    this.#partes = PECAS.map((q, i): Montada => {
      const eixo = new THREE.Group(), pele = peleDeLuz({ solido: q.solido, passo: q.passo || .01, ambar: q.ambar ?? 0, lados: q.lados ?? false }), [cx, cy, cz] = q.c, t = new Tracos(), dentro: P3 = [-cx, -cy, -cz]; q.tr(t);
      const geo = mergeGeometries(q.geo().map((x) => { for (const a of Object.keys(x.attributes)) if (a !== 'position' && a !== 'normal') x.deleteAttribute(a); return x.index ? x.toNonIndexed() : x; })).translate(...dentro);
      const molde = new THREE.Mesh(geo, pele.molde), luz = new THREE.Mesh(geo, pele.luz), tr = t.malha({ larg: 1, prof: .25 }); tr.position.set(...dentro); molde.renderOrder = 1; luz.renderOrder = 2; tr.renderOrder = 3; molde.frustumCulled = luz.frustumCulled = false; pele.u.uMonta.value = 1; pele.u.uAlto.value = 2; eixo.add(molde, luz, tr); this.g.add(eixo);
      const em = (k: number): P3 => [cx + q.vai[0] * k, cy + q.vai[1] * k, cz + q.vai[2] * k], fim = em(1); if (Math.hypot(...q.vai) > .1) for (let k = 0; k < 9; k += 2) guias.seg(em(k / 9), em((k + 1) / 9), { cor: 'claro', brilho: .5, ordem: .1 + i * .03 });
      if (q.nome && q.et) { const [a, b, c] = q.et, p: P3 = [fim[0] + a, fim[1] + b, fim[2] + c]; guias.seg([fim[0] + a * .42, fim[1] + b * .42, fim[2] + c * .42], p, { cor: 'branco', brilho: .9, ordem: .5 }); this.etiquetas.push({ nome: q.nome, p, lado: Math.sign(a), baixo: b < 0 }); }
      return { q, eixo, u: pele.u, ut: tr.material.uniforms, i };
    });
    const mg = guias.malha({ larg: 1.05, prof: .2 }); mg.renderOrder = 4; this.g.add(mg); this.#guias = mg.material.uniforms;
  }
  quadro(t: number, dt: number, ref: number): void {
    this.aberto = this.quer > this.aberto ? Math.min(1, this.aberto + dt / 1.15) : this.quer < this.aberto ? Math.max(0, this.aberto - dt / .95) : this.aberto; const { forca } = this;
    for (const { q, eixo, u, ut, i } of this.#partes) {
      const a = prende(this.aberto * 1.55 - i * .06), s = this.quer ? 1 + 2.4 * (a - 1) ** 3 + 1.4 * (a - 1) ** 2 : a * a * (3 - 2 * a), b = sin(t * .9 + i * 1.7) * .008 * a; // abre com um leve exagero e volta macio
      eixo.position.set(q.c[0] + q.vai[0] * s, q.c[1] + q.vai[1] * s + b, q.c[2] + q.vai[2] * s); eixo.rotation.set(q.rola ? t * .8 * a : 0, (q.gira ?? 0) * s, 0, q.rola ? 'YXZ' : 'XYZ'); eixo.updateWorldMatrix(true, false); u.uRaiz.value.copy(eixo.matrixWorld).invert(); u.uForca.value = forca; ut.uMonta!.value = ut.uForca!.value = forca; ut.uRef!.value = ref;
    }
    this.#guias.uMonta!.value = prende(this.aberto * 1.6 - .6); this.#guias.uForca!.value = forca; this.#guias.uRef!.value = ref;
  }
}
