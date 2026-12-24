import { DEPARTAMENTOS } from '@firma/contrato';
import type { Agente, EstadoEscritorio, Idioma } from '@firma/contrato';
import * as THREE from 'three';
import { COR, Tracos, apagar, mancha, nuvem, prende, suave, vidraca } from './luz.ts';
import type { Cor, Letreiro, Malha } from './luz.ts';
import { letreiros } from './luz.ts';
import { Folha, fonte, largura } from './papel.ts';
import type { Etiqueta, Tom } from './papel.ts';
import { times, tomDe, ultimaHora } from './planta.ts';
import { TEXTOS_DE_LUZ } from './textos.ts';

// O núcleo: um globo de janelas de escritório, uma por agente. Janela acesa é gente trabalhando; laranja, gente que precisa de você.
const { PI, sin, cos, min, max } = Math, NU = 5, NV = 3, LATITUDES = [-57, -29, 0, 29, 57].map((x) => (x * PI) / 180), JANELAS = 25;
const LINHA: Record<Tom, [number, number, number, number]> = { acesa: [1, 0.9, 0.55, 1.15], chama: [1, 0.62, 0.3, 1.25], quieta: [0.86, 0.92, 1, 0.92], saiu: [0.36, 0.55, 1, 0.72] };
const VIDRO: Record<Tom, [number, number, number, number]> = { acesa: [1, 0.78, 0.2, 0.9], chama: [1, 0.44, 0.06, 0.95], quieta: [0.24, 0.34, 0.6, 0.24], saiu: [0.02, 0.05, 0.17, 0.1] };
export const COR_DO_TOM: Record<Tom, Cor> = { acesa: 'acesa', chama: 'chama', quieta: 'claro', saiu: 'branco' };
/** Pares de pontos de uma janela de 5 × 3: a moldura é forte, o caixilho é fino. */
const GRADE: [number, number, number][] = [];
for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NV; j++) GRADE.push([j * NU + i, j * NU + i + 1, j === 1 ? 0.5 : 1]);
for (const i of [0, 2, 4]) for (const j of [0, 1]) GRADE.push([j * NU + i, (j + 1) * NU + i, i === 2 ? 0.5 : 1]);
const PONTOS = NU * NV;

interface Janela { lat: number; lon: number; meia: number; agente: Agente | null }
export interface QuadroDoNucleo { /** 0 pequeno sobre a mesa, 1 com a Central aberta. */ cresce: number; /** 1 no meio da cena, 0 recolhido no canto. */ solto: number; /** Raio na tela, em pixels. */ px: number; pulso: number; camera: THREE.Camera; calmo: boolean }

export class Nucleo {
  readonly g = new THREE.Group();
  #globo = new THREE.Group(); #poeira = nuvem(1500); #halo = mancha(3.5, { deFrente: true, forca: 0.62 }); #miolo = mancha(0.95, { deFrente: true, cor: 'claro', forca: 0.8 }); #marcas: Malha;
  #janelas: Janela[] = []; #traco: Malha | null = null; #vidro: Malha | null = null; #times: Malha | null = null; #hora: Malha | null = null; #nomes: { times: Malha | null; hora: Malha | null } = { times: null, hora: null };
  #monta = 0; #giro = 0; #p = new Float32Array(PONTOS * 3);
  constructor() {
    const t = new Tracos(); for (const [x, y] of [[-1, 0], [1, 0], [0, 1], [0, -1]] as const) t.seg([x * 1.16, y * 1.16, 0], [x * 1.34, y * 1.34, 0], { cor: 'claro', brilho: 0.8, ordem: 0.5 }); // marcas de centro, como em desenho técnico
    this.#marcas = t.malha({ larg: 1.2 }); this.g.add(this.#halo, this.#miolo, this.#poeira, this.#globo, this.#marcas);
  }
  get montado(): number { return this.#monta; }

  montar(agentes: readonly Agente[]): void {
    const lista = [...agentes].sort((a, b) => (a.sala ?? 99) - (b.sala ?? 99) || (a.mesa ?? 0) - (b.mesa ?? 0)), n = max(lista.length, JANELAS);
    if (n !== this.#janelas.length) this.#erguer(n);
    const c = this.#traco!.geometry.attributes.c!, v = this.#vidro!.geometry.attributes.cor!; // os agentes se espalham pelo globo, em vez de encherem um canto só
    const vagas = [...this.#janelas.keys()].sort((a, b) => ((a * 11) % n) - ((b * 11) % n) || a - b); this.#janelas.forEach((j) => { j.agente = null; }); lista.forEach((a, i) => { this.#janelas[vagas[i]!]!.agente = a; });
    this.#janelas.forEach((j, i) => { const tom = j.agente ? tomDe(j.agente.estado) : 'saiu', [r, g, b, forca] = LINHA[tom]; GRADE.forEach(([, , q], k) => c.setXYZW(i * GRADE.length + k, r, g, b, forca * q)); for (let k = 0; k < PONTOS; k++) v.setXYZW(i * PONTOS + k, ...VIDRO[tom]); });
    c.needsUpdate = v.needsUpdate = true;
  }
  #erguer(n: number): void {
    for (const o of [this.#traco, this.#vidro]) if (o) { this.#globo.remove(o); apagar(o); }
    const soma = LATITUDES.reduce((s, x) => s + cos(x), 0), quantas = LATITUDES.map((f) => Math.round((n * cos(f)) / soma)); quantas[2]! += n - quantas.reduce((a, b) => a + b, 0);
    this.#janelas = LATITUDES.flatMap((lat, r) => Array.from({ length: quantas[r]! }, (_, k): Janela => ({ lat, lon: ((k + (r % 2) * 0.5) / quantas[r]!) * PI * 2, meia: (PI / quantas[r]!) * 0.86, agente: null })));
    const t = new Tracos(); for (let i = 0; i < n; i++) for (const [, , q] of GRADE) t.seg([0, 0, 0], [0, 0, 0], { ordem: (i / n) * 0.55, grosso: q === 1 ? 1 : 0.8 });
    const g = new THREE.BufferGeometry(), idx: number[] = [], vivo = (tam: number) => new THREE.BufferAttribute(new Float32Array(n * PONTOS * tam), tam).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', vivo(3)); g.setAttribute('cor', vivo(4));
    for (let w = 0; w < n; w++) for (let i = 0; i < NU - 1; i++) for (const j of [0, 1]) { const a = w * PONTOS + j * NU + i; idx.push(a, a + 1, a + NU, a + NU, a + 1, a + NU + 1); } g.setIndex(idx);
    this.#traco = t.malha({ larg: 1.35, prof: 0.8, vivo: true }); this.#vidro = new THREE.Mesh(g, vidraca()); this.#vidro.frustumCulled = false; this.#vidro.renderOrder = 1; this.#traco.renderOrder = 2; this.#globo.add(this.#traco, this.#vidro);
  }

  /** De pé, um arco por departamento, do tamanho do time. Deitada, a última hora: cada marca é algo que aconteceu. */
  aneis(estado: EstadoEscritorio, idioma: Idioma, agora: number, comNomes: boolean): void {
    for (const o of [this.#times, this.#hora]) if (o) { this.g.remove(o); apagar(o); }
    const T = TEXTOS_DE_LUZ[idioma], folha = new Folha(1024, 256), t = new Tracos(), lista = times(Object.values(estado.agentes)), total = lista.reduce((s, x) => s + x.total, 0) || 1, vao = lista.length > 1 ? 0.07 : 0, util = PI * 2 - vao * lista.length, dosTimes: Letreiro[] = [], daHora: Letreiro[] = [];
    let a = 0.22 + ((lista[0]?.total ?? 0) / total) * util * 0.5; // o time maior fica à direita, na altura dos olhos
    lista.forEach((x, i) => {
      const passo = (x.total / total) * util, de = a - passo, meio = a - passo / 2, op = { eixo: 'z' as const, de, ate: a, n: max(4, Math.round(passo * 12)), ordem: 0.3 + i * 0.03, cor: COR_DO_TOM[x.tom], brilho: x.tom === 'quieta' ? 0.6 : 1 }; a -= passo + vao;
      t.arco([0, 0, 0], 1.42, { ...op, grosso: x.tom === 'quieta' ? 1.3 : 2.3 }); if (x.tom !== 'quieta') t.arco([0, 0, 0], 1.48, { ...op, brilho: 0.35 });
      if (!comNomes || i > 2 || Math.abs(cos(meio)) < 0.45) return; const e = placaDoTime(DEPARTAMENTOS[x.departamento].nome[idioma], T.time(x.acesos, x.total), x.tom); dosTimes.push({ ...e, uv: folha.reserva(e), p: [cos(meio) * 1.54, sin(meio) * 1.54, 0], dx: Math.sign(cos(meio)) * (e.w / 2 + 6), dy: -e.h / 2, ordem: 0.3 });
    });
    const r = new Tracos(), onde = (ha: number) => PI * 0.75 - (ha / 60) * PI * 2, reta = (ha: number, de: number, ate: number, op: object) => { const x = onde(ha); r.seg([cos(x) * de, 0, sin(x) * de], [cos(x) * ate, 0, sin(x) * ate], op); };
    r.arco([0, 0, 0], 1.72, { n: 96, brilho: 0.5, ordem: 0.4 }); for (let k = 0; k < 60; k++) reta(k, 1.72, k % 15 ? (k % 5 ? 1.76 : 1.8) : 1.87, { cor: k % 5 ? 'azul' : 'claro', brilho: k % 5 ? 0.4 : 0.8, ordem: 0.4 + k / 300 });
    for (const m of ultimaHora(estado, agora)) reta(m.ha, 1.66, m.tipo === 'batida' ? 1.61 : 1.54, { cor: m.tipo === 'chamou' ? 'chama' : m.tipo === 'saiu' ? 'branco' : 'claro', brilho: m.tipo === 'batida' ? 0.7 : 1.2, grosso: m.tipo === 'batida' ? 1.2 : 2.2, ordem: 0.6 });
    reta(0, 1.56, 1.92, { cor: 'acesa', brilho: 1.2, grosso: 1.8, ordem: 0.6 });
    const curta = (texto: string, letra: string, fundo: string, ha: number, longe: number) => { const w = largura(texto, 700, 12.5) + 12, e: Etiqueta = { w, h: 20, pinta(x) { x.fillStyle = fundo; x.beginPath(); x.roundRect(0, 0, w, 20, 3); x.fill(); fonte(x, 700, 12.5, letra).fillText(texto, 6, 14.5); } }, q = onde(ha); daHora.push({ ...e, uv: folha.reserva(e), p: [cos(q) * longe, 0, sin(q) * longe], dy: -10, ordem: 0.3 }); };
    curta(new Date(agora).toLocaleTimeString(idioma === 'pt' ? 'pt-BR' : 'en-US', { hour: '2-digit', minute: '2-digit' }), '#14214f', COR.acesa, 0, 2.06); if (comNomes) curta(T.ha(15), '#cfdcff', '#0b1a55b0', 15, 2.02);
    this.#times = t.malha({ prof: 0.5 }); this.#hora = r.malha({ prof: 0.7 }); this.#hora.rotation.set(0.3, 0, -0.16); this.g.add(this.#times, this.#hora); const tex = folha.textura();
    this.#nomes = { times: dosTimes.length ? letreiros(dosTimes, tex) : null, hora: letreiros(daHora, tex) }; if (this.#nomes.times) this.#times.add(this.#nomes.times); this.#hora.add(this.#nomes.hora!);
  }

  quadro(t: number, dt: number, { cresce, solto, px, pulso, camera, calmo }: QuadroDoNucleo): void {
    this.#monta = calmo ? 1 : min(1, this.#monta + dt / 0.95); this.#giro += calmo ? 0 : dt * (0.16 + pulso * 0.4); this.#globo.rotation.set(0.16, this.#giro, 0); if (!this.#traco || !this.#vidro) return;
    const monta = this.#monta, P = this.#p, A = this.#traco.geometry.attributes.a!, B = this.#traco.geometry.attributes.b!, Q = this.#vidro.geometry.attributes.position!, n = this.#janelas.length, sopro = 1 + 0.018 * sin(t * 1.25);
    this.#janelas.forEach((j, w) => { // cada janela chega na sua vez, respira e, no pulso, abre um pouco
      const chega = suave(prende(monta * 1.7 - (w / n) * 0.7)), R = (sopro + pulso * (0.06 + 0.05 * sin(j.lat * 4 - t * 11)) + 0.012 * sin(t * 1.4 + w * 1.9)) * (0.25 + 0.75 * chega);
      for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const lat = j.lat + ((v - 1) * 12 * PI) / 180, lon = j.lon + ((u / (NU - 1)) * 2 - 1) * j.meia * (1 - 0.16 * Math.abs(v - 1) * (j.lat ? 1 : 0)), k = (v * NU + u) * 3; P[k] = cos(lon) * cos(lat) * R; P[k + 1] = sin(lat) * R; P[k + 2] = sin(lon) * cos(lat) * R; }
      Q.array.set(P, w * PONTOS * 3); GRADE.forEach(([a, b], k) => { const o = (w * GRADE.length + k) * 3; for (let c = 0; c < 3; c++) { A.array[o + c] = P[a * 3 + c]!; B.array[o + c] = P[b * 3 + c]!; } });
    });
    A.needsUpdate = B.needsUpdate = Q.needsUpdate = true; const longe = camera.position.distanceTo(this.g.position), fino = prende(px / 120, 0.3, 1), traco = this.#traco.material.uniforms, vidro = this.#vidro.material.uniforms;
    traco.uMonta!.value = monta; traco.uRef!.value = longe; traco.uLarg!.value = 1.35 * fino; traco.uForca!.value = (1 + pulso * 0.5) * prende(0.35 + px / 90, 0.35, 1); vidro.uForca!.value = (0.9 + 0.15 * pulso + (calmo ? 0 : 0.05 * sin(t * 2.1))) * suave(prende(monta * 2 - 1));
    for (const o of [this.#times, this.#hora, this.#marcas]) if (o) { const u = o.material.uniforms; o.visible = cresce > 0.2; u.uMonta!.value = min(monta, prende(cresce * 1.25 - 0.25)); u.uRef!.value = longe; u.uLarg!.value = 1.25 * max(0.6, fino); }
    for (const o of [this.#nomes.times, this.#nomes.hora]) if (o) { o.visible = cresce > 0.75 && solto > 0.02; o.material.uniforms.uMonta!.value = prende(cresce * 4 - 3) * solto; }
    const po = this.#poeira.material.uniforms; po.uMonta!.value = suave(prende(monta * 1.4)); po.uGiro!.value = this.#giro * 1.6; this.#halo.visible = cresce > 0.05;
    this.#halo.material.uniforms.uMonta!.value = this.#miolo.material.uniforms.uMonta!.value = monta; this.#halo.material.uniforms.uForca!.value = 0.55 * cresce + 0.4 * pulso; this.#miolo.material.uniforms.uForca!.value = 0.55 + 0.6 * pulso + (calmo ? 0 : 0.1 * sin(t * 1.25));
    if (!calmo) this.#times?.rotation.set(0.12 * sin(t * 0.4), 0.16 * sin(t * 0.3), 0);
  }
  /** Onde está a janela de cada agente, no mundo. */
  alvos(): { id: string; p: THREE.Vector3 }[] {
    return this.#janelas.flatMap((j) => (j.agente ? [{ id: j.agente.id, p: this.#globo.localToWorld(new THREE.Vector3(cos(j.lon) * cos(j.lat), sin(j.lat), sin(j.lon) * cos(j.lat))) }] : []));
  }
}

function placaDoTime(nome: string, texto: string, tom: Tom): Etiqueta {
  const w = Math.min(190, max(largura(nome, 700, 15), largura(texto, 500, 12.5))) + 20;
  return { w, h: 46, pinta(x) { x.fillStyle = 'rgba(11,26,85,.82)'; x.beginPath(); x.roundRect(0, 0, w, 46, 4); x.fill(); fonte(x, 700, 15).fillText(nome, 10, 20); fonte(x, 500, 12.5, tom === 'quieta' ? '#cbd9ff' : COR[COR_DO_TOM[tom]]).fillText(texto, 10, 37); } };
}
