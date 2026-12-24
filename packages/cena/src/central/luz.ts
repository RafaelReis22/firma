// A luz da Central: linhas com brilho, pontos, feixe, véu e gente em luz. Só desenha o que o palco pede; nada aqui conhece os agentes.
import * as THREE from 'three';

export const COR = { azul: '#5c8dff', fundo: '#2f5fe6', claro: '#b5ccff', branco: '#ffffff', acesa: '#ffd44a', chama: '#ff9130' } as const;
export type Cor = keyof typeof COR;
export type P3 = readonly [x: number, y: number, z: number];
type Rgb = [number, number, number];
export type Malha = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
export type Poeira = THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
const LINEAR = Object.fromEntries(Object.entries(COR).map(([n, h]) => [n, [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)])) as Record<Cor, Rgb>; // já na cor da tela: estes materiais não passam pela curva de exposição
export const U = { uTempo: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 } };
export const suave = (t: number) => t * t * (3 - 2 * t), prende = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const SOMA = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

// ---------- traços: cada segmento é uma faixa com miolo aceso e halo, que cresce de uma ponta à outra
const VT_TRACO = `attribute vec3 a, b; attribute vec4 c, o; uniform vec2 uRes; uniform float uLarg, uMonta, uForca, uRef, uProf, uDpr;
varying vec4 vC; varying vec4 vP; varying vec3 vF;
void main() {
  float e = clamp((uMonta * 1.4 - o.x) / .4, 0., 1.); e = 1. - (1. - e) * (1. - e);
  vec4 A = modelViewMatrix * vec4(a, 1.), B = modelViewMatrix * vec4(mix(a, b, e), 1.); const float n = -.3;
  if (e <= 0. || (A.z > n && B.z > n)) { gl_Position = vec4(2., 2., 2., 1.); vC = vec4(0.); vP = vec4(1.); vF = vec3(-1.); return; }
  if (A.z > n) A = mix(A, B, (A.z - n) / (A.z - B.z)); else if (B.z > n) B = mix(B, A, (B.z - n) / (B.z - A.z));
  vec4 pA = projectionMatrix * A, pB = projectionMatrix * B; vec2 d = (pB.xy / pB.w - pA.xy / pA.w) * uRes * .5; float L = length(d); d = L > .001 ? d / L : vec2(1., 0.);
  bool fim = position.x > .5; vec4 P = fim ? pB : pA; float z = fim ? -B.z : -A.z, lar = uLarg * o.y * uDpr * clamp(uRef / z, .7, 1.7), W = lar * 3.6 + 1.5;
  P.xy += (d * (fim ? W : -W) + vec2(-d.y, d.x) * position.y * W) / uRes * 2. * P.w; gl_Position = P;
  vP = vec4(fim ? L + W : -W, position.y * W, lar, 1.) * P.w; vF = vec3(o.zw.x, o.w, L); vF.x = o.z < 0. ? -1. : mix(o.z, o.w, fim ? 1. : 0.);
  vC = c; vC.a *= uForca * (1. - uProf * smoothstep(-1., 1., (z - uRef) / max(uRef * .16, .3))) * (1. + (1. - e) * 1.6);
}`;
const FT_TRACO = `uniform float uTempo; varying vec4 vC; varying vec4 vP; varying vec3 vF;
void main() {
  vec3 q = vP.xyz / vP.w; float d = length(vec2(max(max(-q.x, q.x - vF.z), 0.), q.y)), miolo = 1. - smoothstep(q.z * .5 - .5, q.z * .5 + .75, d), halo = exp(-d * d / (q.z * q.z * 1.9)) * .4, i = (miolo + halo) * vC.a;
  if (vF.x >= 0.) { float p = fract(vF.x - uTempo * .55); i *= .4 + 2.6 * pow(p, 9.); }
  gl_FragColor = vec4(mix(vC.rgb, vec3(1.), miolo * .28) * i, i);
}`;
const FAIXA = { indice: [0, 1, 2, 2, 1, 3], pos: new Float32Array([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]) };

export interface Risco { cor?: Cor; brilho?: number; /** 0 a 1: a vez de aparecer. */ ordem?: number; grosso?: number }
interface Fio extends Risco { f?: readonly [number, number] | null }
interface Arco extends Risco { eixo?: 'x' | 'y' | 'z'; de?: number; ate?: number; n?: number; pula?: number; corre?: number }
export const ARESTAS = [[0, 1], [0, 2], [1, 3], [2, 3], [4, 5], [4, 6], [5, 7], [6, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

export class Tracos {
  a: number[] = []; b: number[] = []; c: number[] = []; o: number[] = [];
  seg(p: P3, q: P3, { cor = 'azul', brilho = 1, ordem = 0, grosso = 1, f = null }: Fio = {}): this { this.a.push(...p); this.b.push(...q); this.c.push(...LINEAR[cor], brilho); this.o.push(ordem, grosso, f ? f[0] : -1, f ? f[1] : -1); return this; }
  /** fluxo: quantas ondas de luz correm pela linha. */
  poli(pontos: readonly P3[], op: Risco & { corre?: number; fluxo?: number } = {}): this { const n = pontos.length - 1; for (let i = 0; i < n; i++) this.seg(pontos[i]!, pontos[i + 1]!, { ...op, ordem: (op.ordem ?? 0) + (op.corre ?? 0) * i / n, f: op.fluxo ? [i / n * op.fluxo, (i + 1) / n * op.fluxo] : null }); return this; }
  caixa([x, y, z]: P3, [w, h, d]: P3, op: Risco = {}): this {
    const c = (i: number): P3 => [x + (i & 1 ? .5 : -.5) * w, y + (i & 4 ? .5 : -.5) * h, z + (i & 2 ? .5 : -.5) * d];
    for (const [i, j] of ARESTAS) this.seg(c(i), c(j), op); return this;
  }
  arco([x, y, z]: P3, r: number, { eixo = 'y', de = 0, ate = Math.PI * 2, n = 48, pula = 0, corre = 0, ...op }: Arco = {}): this {
    const p = (k: number): P3 => { const t = de + (ate - de) * k / n, c = Math.cos(t) * r, s = Math.sin(t) * r; return eixo === 'y' ? [x + c, y, z + s] : eixo === 'z' ? [x + c, y + s, z] : [x, y + c, z + s]; };
    for (let k = 0; k < n; k++) if (!pula || k % (pula + 1)) this.seg(p(k), p(k + 1), { ...op, ordem: (op.ordem ?? 0) + corre * k / n }); return this;
  }
  /** Linha de medida, como em desenho técnico. */
  cota(p: P3, q: P3, op: Risco = {}, t = .05): this {
    this.seg(p, q, { brilho: .55, ...op }); const [dx, dy] = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(dx, dy, q[2] - p[2]) || 1, n = [-dy / l * t, dx / l * t] as const; for (const k of [p, q]) this.seg([k[0] - n[0], k[1] - n[1], k[2]], [k[0] + n[0], k[1] + n[1], k[2]], op); return this;
  }
  malha({ larg = 1.25, forca = 1, ref = 6, prof = 0, vivo = false, fundo = true } = {}): Malha {
    const g = new THREE.InstancedBufferGeometry(), at = (l: number[], n: number) => { const x = new THREE.InstancedBufferAttribute(new Float32Array(l), n); if (vivo) x.setUsage(THREE.DynamicDrawUsage); return x; };
    g.setIndex(FAIXA.indice); g.setAttribute('position', new THREE.BufferAttribute(FAIXA.pos, 3)); g.setAttribute('a', at(this.a, 3)); g.setAttribute('b', at(this.b, 3)); g.setAttribute('c', at(this.c, 4)); g.setAttribute('o', at(this.o, 4)); g.instanceCount = this.a.length / 3;
    const m = new THREE.ShaderMaterial({ ...SOMA, depthTest: fundo, side: THREE.DoubleSide, vertexShader: VT_TRACO, fragmentShader: FT_TRACO, uniforms: { ...U, uLarg: { value: larg }, uMonta: { value: 0 }, uForca: { value: forca }, uRef: { value: ref }, uProf: { value: prof } } });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
  }
}

// ---------- pontos soltos no ar e no chão
export type Ponto = readonly [x: number, y: number, z: number, cor: Cor, brilho: number, metros: number];
export function pontos(lista: readonly Ponto[], { forca = 1, deriva = 0, fundo = true } = {}): Poeira {
  const g = new THREE.BufferGeometry(), p: number[] = [], c: number[] = [], s: number[] = []; lista.forEach(([x, y, z, cor, brilho, tam], i) => { p.push(x, y, z); c.push(...LINEAR[cor], brilho); s.push(tam, (i * .618) % 1); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('c', new THREE.Float32BufferAttribute(c, 4)); g.setAttribute('s', new THREE.Float32BufferAttribute(s, 2));
  const m = new THREE.ShaderMaterial({ ...SOMA, depthTest: fundo, uniforms: { ...U, uMonta: { value: 0 }, uForca: { value: forca }, uDeriva: { value: deriva } },
    vertexShader: `attribute vec4 c; attribute vec2 s; uniform float uTempo, uMonta, uForca, uDeriva; uniform vec2 uRes; varying vec4 vC;
      void main() { vec3 p = position + uDeriva * vec3(sin(uTempo * .31 + s.y * 40.), sin(uTempo * .23 + s.y * 71.), cos(uTempo * .27 + s.y * 53.)); vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(s.x * uRes.y * .5 * projectionMatrix[1][1] / -v.z, 1.6, 90.); vC = c; vC.a *= uForca * smoothstep(s.y * .6, s.y * .6 + .4, uMonta) * (.72 + .28 * sin(uTempo * 1.7 + s.y * 90.)); }`, fragmentShader: FT_PONTO });
  const o = new THREE.Points(g, m); o.frustumCulled = false; return o;
}
const FT_PONTO = `varying vec4 vC; void main() { float r = length(gl_PointCoord - .5) * 2., i = (exp(-r * r * 7.) + .5 * smoothstep(.34, .2, r)) * (1. - smoothstep(.8, 1., r)) * vC.a; gl_FragColor = vec4(mix(vC.rgb, vec3(1.), exp(-r * r * 22.) * .7) * i, i); }`;

// ---------- a poeira de dentro do globo
export function nuvem(n: number): Poeira {
  const p: number[] = [], s: number[] = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), t = i * 2.39996; p.push(r * Math.cos(t), y, r * Math.sin(t)); s.push((i * .7548) % 1, (i * .5698) % 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(s, 2));
  const m = new THREE.ShaderMaterial({ ...SOMA, uniforms: { ...U, uMonta: { value: 0 }, uForca: { value: 1 }, uGiro: { value: 0 } },
    vertexShader: `attribute vec2 s; uniform float uTempo, uMonta, uForca, uGiro; uniform vec2 uRes; varying vec4 vC;
      mat2 rot(float a) { float c = cos(a), d = sin(a); return mat2(c, -d, d, c); }
      void main() {
        vec3 e = position * (.2 + .5 * pow(s.x, .6)) * (1. + .07 * sin(uTempo * 1.1 + s.y * 6.28)); e.xz *= rot(uGiro * (1.6 - s.x) + s.y * .2);
        vec4 v = modelViewMatrix * vec4(e * (.15 + .85 * uMonta), 1.); gl_Position = projectionMatrix * v;
        gl_PointSize = clamp((.015 + .021 * s.y * s.y) * length(modelMatrix[0].xyz) * uRes.y * .5 * projectionMatrix[1][1] / -v.z, 1.5, 24.);
        vC = vec4(mix(vec3(.36, .55, 1.), vec3(.86, .92, 1.), smoothstep(.55, .1, length(e))), uForca * uMonta * (.5 + .5 * s.y) * .66); }`, fragmentShader: FT_PONTO });
  const o = new THREE.Points(g, m); o.frustumCulled = false; return o;
}

/** O vidro aceso cobre o que está atrás; o apagado só soma um pouco de azul. */
export const vidraca = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uForca: { value: 0 } },
  vertexShader: 'attribute vec4 cor; varying vec4 vC; void main() { vC = cor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec4 vC; uniform float uForca; void main() { gl_FragColor = vec4(vC.rgb * vC.a, vC.a) * uForca; }' });

// ---------- mancha de luz: no chão, ou sempre de frente atrás do globo
export function mancha(lado: number, { cor = 'fundo' as Cor, forca = 1, deFrente = false, fundo = true } = {}): Malha {
  const m = new THREE.ShaderMaterial({ ...SOMA, depthTest: fundo, side: THREE.DoubleSide, uniforms: { ...U, uMonta: { value: 0 }, uForca: { value: forca }, uCor: { value: new THREE.Vector3(...LINEAR[cor]) }, uLado: { value: lado } },
    vertexShader: deFrente
      ? 'varying vec2 vU; uniform float uLado; void main() { vU = uv; vec4 v = modelViewMatrix * vec4(0., 0., 0., 1.); v.xy += position.xy * uLado * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * v; }'
      : 'varying vec2 vU; uniform float uLado; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * uLado, 0., 1.); }',
    fragmentShader: 'varying vec2 vU; uniform float uMonta, uForca; uniform vec3 uCor; void main() { float i = pow(max(0., 1. - length(vU - .5) * 2.), 2.2) * uForca * uMonta; gl_FragColor = vec4(uCor * i, i); }' });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); o.frustumCulled = false; return o;
}

// ---------- feixe que sobe da borda do vidro da mesa
export function feixe(r0: number, r1: number, h: number): Malha {
  const m = new THREE.ShaderMaterial({ ...SOMA, side: THREE.DoubleSide, uniforms: { ...U, uMonta: { value: 0 }, uForca: { value: 1 } }, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vU; uniform float uTempo, uMonta, uForca; void main() { float a = vU.x * 6.28318, r = .5 + .5 * sin(a * 23. + sin(a * 5. + uTempo * .4) * 2.) * sin(a * 41. - uTempo * .7), y = vU.y / max(.02, uMonta), i = pow(max(0., 1. - y), 2.6) * (.55 + .75 * r * r) * uForca * uMonta; gl_FragColor = vec4(mix(vec3(.16, .34, 1.), vec3(.55, .74, 1.), pow(max(0., 1. - y), 9.)) * i, i); }` });
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 72, 1, true).translate(0, h / 2, 0), m); o.frustumCulled = false; return o;
}

// ---------- véu: baixa a luz da sala multiplicando, para o que brilha continuar brilhando
export function veu(): Malha {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...U, uK: { value: 0 }, uClaro: { value: 1 }, uFoco: { value: new THREE.Vector2(0, .2) }, uVoz: { value: 0 } }, vertexShader: 'varying vec2 vN; void main() { vN = position.xy; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `varying vec2 vN; uniform float uK, uClaro, uVoz; uniform vec2 uFoco, uRes; void main() { vec2 d = vN - uFoco; d.x *= min(1.5, uRes.x / uRes.y) * .62; float l = exp(-dot(d, d) * 1.1), alto = smoothstep(.44, .74, vN.y), pe = smoothstep(-.35, -1., vN.y);
      vec3 f = mix(vec3(.500, .475, .490), vec3(.680, .640, .625) * (1. + uVoz * .12), l) * uClaro * (1. - .93 * alto) * (1. - .55 * pe); gl_FragColor = vec4(mix(vec3(1.), f, uK), uK); }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}

/** O azul da noite por trás de tudo, para o céu não virar buraco preto. */
export function breu(): Malha {
  const m = new THREE.ShaderMaterial({ ...SOMA, depthTest: false, uniforms: { uK: { value: 0 } }, vertexShader: 'varying vec2 vN; void main() { vN = position.xy; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: 'varying vec2 vN; uniform float uK; void main() { float l = exp(-dot(vN - vec2(0., .28), vN - vec2(0., .28)) * 1.4); gl_FragColor = vec4((vec3(.006, .011, .034) + vec3(.004, .013, .050) * l) * uK, 0.); }' });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; o.renderOrder = -9; return o;
}

/** Recorte de uma textura: canto e tamanho, de 0 a 1. */
export type Recorte = readonly [number, number, number, number];
export interface Placa { p: P3; w: number; h: number; ry?: number; uv: Recorte; ordem?: number }
// ---------- placas: retângulos de verdade no espaço, em metros, que nascem no ponto `mesa`
export function placas(lista: readonly Placa[], textura: THREE.Texture, mesa: P3): Malha {
  const pos: number[] = [], uv: number[] = [], o: number[] = [], idx: number[] = []; const e = new THREE.Euler(), v = new THREE.Vector3();
  lista.forEach((q, i) => { e.set(0, q.ry ?? 0, 0); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) { v.set((a - .5) * q.w, (b - .5) * q.h, 0).applyEuler(e); pos.push(q.p[0] + v.x, q.p[1] + v.y, q.p[2] + v.z); uv.push(q.uv[0] + a * q.uv[2], q.uv[1] + b * q.uv[3]); o.push(q.ordem ?? 0, a); } idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('o', new THREE.Float32BufferAttribute(o, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { ...U, mapa: { value: textura }, uMonta: { value: 0 }, uForca: { value: 1 }, uMesa: { value: new THREE.Vector3(...mesa) } },
    vertexShader: 'attribute vec2 o; uniform float uMonta; uniform vec3 uMesa; varying vec2 vU; varying vec2 vE; void main() { vU = uv; float e = clamp((uMonta * 1.4 - o.x) / .4, 0., 1.); e = 1. - pow(1. - e, 3.); vE = vec2(e, o.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(uMesa, position, e), 1.); }',
    fragmentShader: 'uniform sampler2D mapa; uniform float uForca; varying vec2 vU; varying vec2 vE; void main() { vec4 t = texture2D(mapa, vU); float corre = vE.x * 1.25 - vE.y, a = smoothstep(0., .06, corre), fio = (1. - smoothstep(0., .05, abs(corre - .03))) * step(vE.x, .97); gl_FragColor = vec4(t.rgb + fio * .8, (t.a + fio * .35) * a * uForca * vE.x); }' });
  const r = new THREE.Mesh(g, m); r.frustumCulled = false; r.renderOrder = 5; return r;
}
/** w, h, dx e dy em pixels de tela. */
export interface Letreiro { p: P3; w: number; h: number; dx?: number; dy?: number; uv: Recorte; ordem?: number }
// ---------- letreiros: sempre de frente e no tamanho certo em pixels, por mais longe que estejam
export function letreiros(lista: readonly Letreiro[], textura: THREE.Texture | null): Malha {
  const g = new THREE.InstancedBufferGeometry(), at = (l: number[], n: number) => new THREE.InstancedBufferAttribute(new Float32Array(l), n);
  g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
  g.setAttribute('p', at(lista.flatMap((l) => l.p), 3)); g.setAttribute('r', at(lista.flatMap((l) => l.uv), 4)); g.setAttribute('t', at(lista.flatMap((l) => [l.w, l.h, l.dx ?? 0, l.dy ?? 0]), 4)); g.setAttribute('ordem', at(lista.map((l) => l.ordem ?? 0), 1)); g.instanceCount = lista.length;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { ...U, mapa: { value: textura }, uMonta: { value: 0 }, uForca: { value: 1 } },
    vertexShader: 'attribute vec3 p; attribute vec4 r, t; attribute float ordem; uniform vec2 uRes; uniform float uDpr, uMonta; varying vec2 vU; varying float vA; void main() { vU = r.xy + position.xy * r.zw; vA = clamp((uMonta * 1.4 - ordem) / .4, 0., 1.); vec4 P = projectionMatrix * modelViewMatrix * vec4(p, 1.); vec2 s = (P.xy / P.w * .5 + .5) * uRes + (vec2(-t.x * .5, 0.) + t.zw) * uDpr; s.x = clamp(s.x, 4. * uDpr, uRes.x - (t.x + 4.) * uDpr); s = floor(s + .5) + position.xy * t.xy * uDpr; gl_Position = vec4(s / uRes * 2. - 1., 0., 1.); }',
    fragmentShader: 'uniform sampler2D mapa; uniform float uForca; varying vec2 vU; varying float vA; void main() { vec4 t = texture2D(mapa, vU); gl_FragColor = vec4(t.rgb, t.a * vA * uForca); }' });
  const r = new THREE.Mesh(g, m); r.frustumCulled = false; r.renderOrder = 6; return r;
}

// ---------- gente em luz: curvas de nível pelo corpo e contorno aceso, com a pose viva
export interface PeleDeLuz { luz: THREE.ShaderMaterial; molde: THREE.ShaderMaterial; u: Record<'uMonta' | 'uForca' | 'uSolido' | 'uPasso' | 'uAlto' | 'uAmbar', { value: number }> & { uRaiz: { value: THREE.Matrix4 } } }
export function peleDeLuz({ solido = 1, passo = 30, ambar = 0, lados = false } = {}): PeleDeLuz {
  const v = `#include <common>
    #include <skinning_pars_vertex>
    varying vec3 vN, vV; varying float vY; uniform mat4 uRaiz;
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 w = modelMatrix * vec4(transformed, 1.); vY = (uRaiz * w).y; vec4 m = viewMatrix * w; vV = -m.xyz; vN = mat3(viewMatrix) * mat3(modelMatrix) * objectNormal; gl_Position = projectionMatrix * m; }`;
  const u = { ...U, uMonta: { value: 0 }, uForca: { value: 1 }, uSolido: { value: solido }, uPasso: { value: passo }, uRaiz: { value: new THREE.Matrix4() }, uAlto: { value: 1.9 }, uAmbar: { value: ambar } }, side = lados ? THREE.DoubleSide : THREE.FrontSide;
  const luz = new THREE.ShaderMaterial({ ...SOMA, side, depthFunc: THREE.LessEqualDepth, vertexShader: v, uniforms: u, fragmentShader: `varying vec3 vN, vV; varying float vY; uniform float uMonta, uForca, uSolido, uPasso, uTempo, uAlto, uAmbar;
    void main() { float corte = uMonta * uAlto * 1.12; if (vY > corte) discard; float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.1), l = vY * uPasso, w = fwidth(l), risca = 1. - smoothstep(w * .55, w * 1.5, abs(fract(l) - .5)); risca *= 1. - smoothstep(.35, .8, w);
      float onda = exp(-pow((fract(vY / uAlto - uTempo * .16) - .5) * 9., 2.)), borda = exp(-pow((vY - corte) * 26., 2.)) * step(uMonta, .985);
      vec3 c = vec3(.13, .28, .82) * (.10 + .34 * uSolido) + vec3(.40, .60, 1.) * risca * (.34 + .34 * uSolido + .5 * onda) + vec3(.62, .77, 1.) * f * (.55 + .75 * uSolido) + vec3(1.) * borda; c = mix(c, vec3(1., .80, .16) * dot(c, vec3(.30, .45, .45)) * 1.35, uAmbar); gl_FragColor = vec4(c * uForca, 1.); }` });
  const molde = new THREE.ShaderMaterial({ side, vertexShader: v, uniforms: u, colorWrite: false, fragmentShader: 'varying vec3 vN, vV; varying float vY; uniform float uMonta, uAlto; void main() { if (vY > uMonta * uAlto * 1.12) discard; gl_FragColor = vec4(0.); }' });
  return { luz, molde, u };
}
/** Solta da placa de vídeo tudo o que foi feito aqui. Geometria marcada como emprestada é de outro dono. */
export function apagar(no: THREE.Object3D): void {
  no.traverse((o) => { const { geometry, material } = o as Partial<Malha>; if (!o.userData.emprestada) geometry?.dispose(); if (material) { (material.uniforms?.mapa?.value as THREE.Texture | null | undefined)?.dispose(); material.dispose(); } });
}
