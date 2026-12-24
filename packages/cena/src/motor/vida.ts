import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Lugar, Pessoa } from './gente.ts';
import type { Corpo } from './gestos.ts';
import { V } from './gestos.ts';
import { ACADEMIA, CONVIVENCIA } from './plano.ts';
import type { Clipe } from './recursos.ts';

// O que cada um faz parado no lugar. Quem está livre joga, conversa, treina e toma café: é descanso, nunca reunião nem trabalho.
export const sorte = (a: number, b: number): number => a + Math.random() * (b - a);
export const um = <T>(l: readonly T[]): T | undefined => l[Math.floor(Math.random() * l.length)];
export const suave = (t: number): number => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const entre = (t: number, a: number, b: number) => suave((t - a) / (b - a)), pulso = (t: number, dura: number, borda = 0.45) => Math.min(suave(t / borda), suave((dura - t) / borda));
export const SENTADAS: ReadonlySet<Clipe | null> = new Set<Clipe | null>(['digitando', 'sentado', 'sentado-falando', 'halter', 'pedalar']);

type Parte = [THREE.BufferGeometry, string];
const junta = (partes: Parte[]) => mergeGeometries(partes.map(([g, cor]) => { const n = g.index ? g.toNonIndexed() : g, c = new THREE.Color(cor), k = n.attributes.position!.count, v = new Float32Array(k * 3); for (let i = 0; i < k; i++) v.set([c.r, c.g, c.b], i * 3); n.setAttribute('color', new THREE.BufferAttribute(v, 3)); n.deleteAttribute('uv'); return n; }));
const cil = (r: number, h: number, x = 0, y = 0, z = 0, l = 16) => new THREE.CylinderGeometry(r, r, h, l).translate(x, y, z), deitado = (r: number, h: number, x: number, l = 14) => new THREE.CylinderGeometry(r, r, h, l).rotateZ(Math.PI / 2).translate(x, 0, 0), bloco = (a: number, b: number, c: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(a, b, c).translate(x, y, z);
const FORMA = {
  xicara: (cor: string) => junta([[new THREE.CylinderGeometry(0.04, 0.037, 0.092, 18, 1, true), cor], [cil(0.037, 0.004, 0, -0.044), cor], [cil(0.036, 0.002, 0, 0.034), '#4a2f1d'], [new THREE.TorusGeometry(0.024, 0.0055, 6, 12).rotateY(Math.PI / 2).translate(0, 0, 0.058), cor]]),
  halter: () => junta([[deitado(0.014, 0.15, 0), '#b9bdc4'], [deitado(0.052, 0.055, 0.085), '#26292f'], [deitado(0.052, 0.055, -0.085), '#26292f']]),
  barra: () => junta([[deitado(0.013, 1.24, 0), '#b9bdc4'], ...[1, -1].flatMap((s): Parte[] => [[deitado(0.105, 0.035, s * 0.53, 22), '#b04a38'], [deitado(0.075, 0.03, s * 0.565, 20), '#26292f']])]),
  controle: () => junta([[bloco(0.13, 0.032, 0.075), '#2b2e35'], [bloco(0.036, 0.034, 0.1, 0.055, -0.004, -0.018), '#2b2e35'], [bloco(0.036, 0.034, 0.1, -0.055, -0.004, -0.018), '#2b2e35'], [cil(0.01, 0.012, 0.028, 0.02, 0.008, 10), '#7fc4ff'], [cil(0.01, 0.012, -0.028, 0.02, 0.008, 10), '#ffd27a']]),
  pedais: () => junta([1, -1].flatMap((s): Parte[] => [[bloco(0.03, 0.17, 0.022, s * 0.055, s * 0.085, 0), '#4a4e57'], [bloco(0.09, 0.022, 0.075, s * 0.105, s * 0.17, 0), '#26292f']])),
};
const CORES = { branco: '#e8e7e3', livroA: '#b04a38', livroB: '#3c62a0', livroC: '#d9b45a' };
export interface Xicara { o: THREE.Mesh; casa: THREE.Vector3; giro: number }
export interface Ato { tipo: 'olhar' | 'parar' | 'beber'; t: number; dura: number; lado: number }
const em = (sala: 6 | 7, x: number, y: number, alto: number) => { const [a, b] = sala === 6 ? CONVIVENCIA : ACADEMIA; return V(a + x, alto, b - y); };
const LANCE = [[[2, 2], [3, 3]], [[5, 5], [4, 4]]] as const, TAB = em(6, -2.9, -2.05, 0.482), casa = ([a, b]: readonly [number, number]) => TAB.clone().add(V((b - 3.5) * 0.052, 0, -(a - 3.5) * 0.052)), TV = em(6, -4.5, 0.95, 1.36);

export class Vida {
  #cena: THREE.Object3D; #gente: ReadonlyMap<string, Pessoa>; #posar: (p: Pessoa, c: Clipe, tempo?: number) => void; #t = 0;
  #mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); #geo = new Map<string, THREE.BufferGeometry>(); #rodas = new Map<string, { fala: Pessoa; para: Pessoa; ate: number }>();
  #pedais: THREE.Mesh; #bola: THREE.Mesh; #lances: THREE.Mesh[];
  constructor(cena: THREE.Object3D, gente: ReadonlyMap<string, Pessoa>, posar: (p: Pessoa, c: Clipe, tempo?: number) => void) {
    this.#cena = cena; this.#gente = gente; this.#posar = posar; const eixo = new THREE.Group(); eixo.position.copy(em(7, 1.66, -0.3, 0.36)); eixo.rotation.y = Math.PI / 2; this.#pedais = this.#peca('pedais', FORMA.pedais); eixo.add(this.#pedais);
    this.#bola = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshLambertMaterial({ color: '#fff' })); this.#lances = ['#b04a38', '#2b2c30'].map((c) => new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.016, 14), new THREE.MeshLambertMaterial({ color: c }))); cena.add(eixo, this.#bola, ...this.#lances);
  }
  #peca(nome: string, forma: () => THREE.BufferGeometry): THREE.Mesh { let g = this.#geo.get(nome); if (!g) this.#geo.set(nome, (g = forma())); const o = new THREE.Mesh(g, this.#mat); o.frustumCulled = false; this.#cena.add(o); return o; }
  xicaraDaMesa(x: number, y: number, z: number, giro: number, cor: string): Xicara { const c = CORES[cor as keyof typeof CORES] ?? CORES.branco, o = this.#peca(`xicara${c}`, () => FORMA.xicara(c)); o.position.set(x, y + 0.046, z); o.rotation.y = (giro * Math.PI) / 180; return { o, casa: o.position.clone(), giro: o.rotation.y }; }
  darXicara(p: Pessoa): void { this.tirarXicara(p); const c = um(Object.values(CORES))!; p.xicara = this.#peca(`xicara${c}`, () => FORMA.xicara(c)); p.bebe = 0; p.acabou = false; p.gole = sorte(4, 8); }
  tirarXicara(p: Pessoa): void { p.xicara?.removeFromParent(); p.xicara = null; }
  largar(p: Pessoa): void { p.objeto?.removeFromParent(); p.objeto = null; for (const o of p.pesos) o.removeFromParent(); p.pesos = []; }
  #todos(f: (l: Lugar, p: Pessoa) => boolean): Pessoa[] { return [...this.#gente.values()].filter((p) => p.aqui !== null && f(p.aqui, p)); }
  #dupla(): boolean { return this.#todos((l) => l.clipe === 'pebolim').length > 1; }

  /** Quem trabalha escrevendo ou lendo também olha a outra tela, para um instante e bebe. Pensar e recostar são estados do contrato: não entram aqui. */
  trabalhar(p: Pessoa, k: Corpo, dt: number, x: Xicara | null, lados: readonly number[]): void {
    const a = p.ato; if (!a) { p.pausa -= dt; if (p.pausa <= 0) { const tipo = um<Ato['tipo']>(['olhar', 'olhar', 'olhar', 'parar', ...(x ? ['beber' as const] : [])])!; p.ato = { tipo, t: 0, dura: { olhar: sorte(2, 4.5), parar: sorte(1.5, 3), beber: 5 }[tipo], lado: um(lados) ?? 1 }; } return; }
    a.t += dt; const w = pulso(a.t, a.dura, 0.55);
    if (a.tipo === 'olhar') { k.vira('neck_01', -a.lado * 12 * w); k.vira('head', -a.lado * 20 * w); k.curva('head', 4 * w); }
    if (a.tipo === 'parar') { k.vira('head', Math.sin(this.#t * 1.3 + p.fase) * 7 * w); k.curva('head', -5 * w); }
    if (a.tipo === 'beber' && x) this.#beber(k, a, x);
    if (p.acao) p.acao.timeScale *= 1 - { olhar: 0.75, parar: 0.97, beber: 0.95 }[a.tipo] * w; // quem anima devolve o ritmo a cada quadro
    if (a.t >= a.dura) this.parar(p, x);
  }
  parar(p: Pessoa, x: Xicara | null): void { if (p.ato?.tipo === 'beber' && x) { x.o.position.copy(x.casa); x.o.rotation.set(0, x.giro, 0); } p.ato = null; p.pausa = sorte(6, 22); }
  #beber(k: Corpo, a: Ato, x: Xicara): void { // pega a caneca na mesa, bebe e devolve
    const s = a.t, sobe = entre(s, 1, 1.9) * (1 - entre(s, 3, 3.9)), w = Math.min(entre(s, 0, 0.9), 1 - entre(s, 4, 4.9)); k.curva('spine_01', 5 * w * (1 - sobe)); k.vira('spine_03', -9 * w * (1 - sobe)); k.curva('head', (-9 * sobe + 6 * (1 - sobe)) * w);
    k.alcancar('r', x.casa.clone().add(k.dir(-0.075, 0.052, -0.035)).lerp(k.boca().add(k.dir(-0.005, -0.085, 0.085)), sobe), k.dir(-0.2, -1, 0.55), w, 62);
    x.o.position.lerpVectors(x.casa, k.palma('r').add(V(0, 0.012, 0)), entre(s, 0.85, 1) * (1 - entre(s, 3.85, 4))); x.o.rotation.set(0, x.giro, 0); if (sobe > 0) x.o.rotateOnWorldAxis(k.direita, 0.75 * entre(s, 1.7, 2.1) * (1 - entre(s, 2.8, 3.1)));
  }
  /** Olha para quem veio e volta para a tela. */
  visitado(p: Pessoa, k: Corpo): void { const v = this.#todos((l) => l.visita !== undefined && l.visita === p.aqui?.mesa)[0]; if (v && p.ato?.tipo !== 'beber') k.olhar(v.g.position.clone().setY(1.55), Math.max(pulso(v.desde, 3, 0.6), 0.9 * pulso((v.desde % 7) - 4, 2, 0.5)), 70); }

  // ---------- quem está livre
  segurar(p: Pessoa, k: Corpo, dt: number): void { // caneca na mão, com um gole de vez em quando
    const x = p.xicara; if (!x) return; p.bebe = THREE.MathUtils.damp(p.bebe, p.acabou ? 0 : 1, 5, dt); if (p.acabou && p.bebe < 0.03) { this.tirarXicara(p); return; }
    const senta = SENTADAS.has(p.clipe); p.gole -= dt; if (p.gole < -2.6) p.gole = sorte(7, 15); const g = p.gole < 0 ? pulso(-p.gole, 2.6, 0.8) : 0; k.curva('head', -7 * g);
    k.alcancar('r', k.quadril().add(k.dir(senta ? 0.24 : 0.2, senta ? 0.14 : 0.2, 0.13)).lerp(k.boca().add(k.dir(-0.005, -0.085, 0.085)), g), k.dir(-0.35, -1, 0.5), p.bebe, 58); x.position.copy(k.palma('r')).add(V(0, 0.012, 0)); x.rotation.set(0, p.g.rotation.y, 0); x.rotateOnWorldAxis(k.direita, 0.7 * suave((g - 0.75) * 5)); x.scale.setScalar(Math.max(0.01, p.bebe));
  }
  descansar(p: Pessoa, k: Corpo, l: Lugar, dt: number): void {
    const t = this.#t;
    if (l.olha) { this.#posar(p, Math.sin(t * 0.9 + p.fase) > -0.2 ? 'em-pe-falando' : 'ouvindo', 0.45); k.olhar(V(l.olha[0], 1.22, l.olha[1]), 0.8); }
    else if (l.faz === 'cafe') { const w = pulso(p.desde, 3.6, 0.7); k.curva('head', 10 * w); k.alcancar('r', em(6, 1.08, 2.93, 1.08).add(k.dir(-0.1, 0.03, 0.05)), k.dir(-0.3, -1, 0.6), w, 40); }
    else if (l.faz === 'jogo') { if (p.xicara) k.olhar(TV, 0.6); else this.#jogar(p, k); }
    else if (l.faz === 'xadrez') this.#xadrez(p, k, l.lado ?? 0);
    else if (l.faz === 'bancada' && l.alvo) this.#bancada(p, k, l.alvo);
    else if (l.roda) this.#conversar(p, k, l.roda, dt);
    else if (l.clipe === 'pebolim') this.#posar(p, this.#dupla() ? 'pebolim' : 'em-pe', 0.4);
    else if (p.clipe === 'halter' && !p.pesos.length) p.pesos = (['l', 'r'] as const).map((s) => { const o = this.#peca('halter', FORMA.halter); o.position.set(0, 0.082, -0.03); k.o[`hand_${s}`].add(o); return o; });
    else if (p.clipe === 'barra') { const o = (p.objeto ??= this.#peca('barra', FORMA.barra)), a = k.o.hand_l.localToWorld(V(0, 0.082, -0.03)), b = k.o.hand_r.localToWorld(V(0, 0.082, -0.03)); o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(1, 0, 0), a.sub(b).normalize()); }
  }
  #jogar(p: Pessoa, k: Corpo): void { // controle nas duas mãos, olhar na tevê
    const t = this.#t, o = k.quadril().add(k.dir(0.27, 0.17, 0)), m = Math.sin(t * 5.3 + p.fase) * 0.004; k.curva('spine_01', 5); k.curva('head', 3 + 2 * Math.sin(t * 0.8 + p.fase)); k.vira('spine_02', 2.5 * Math.sin(t * 1.1 + p.fase));
    for (const [l, s] of [['l', -1], ['r', 1]] as const) k.alcancar(l, o.clone().add(k.dir(-0.055, m * s, s * 0.075)), k.dir(-0.3, -1, s * 0.6), 1, s * 48);
    const c = (p.objeto ??= this.#peca('controle', FORMA.controle)); c.position.copy(k.palma('l')).add(k.palma('r')).multiplyScalar(0.5).add(k.dir(0.01, 0.012, 0)); c.rotation.set(-0.35, p.g.rotation.y, 0.12 * Math.sin(t * 1.1 + p.fase), 'YXZ');
  }
  #bancada(p: Pessoa, k: Corpo, c: THREE.Vector3): void { // passatempo na Oficina: as duas mãos numa peça, com pausas para olhar
    const t = this.#t, s = (t + p.fase * 3) % 17, pensa = s > 11 ? pulso(s - 11, 4.5, 0.8) : 0, w = Math.min(1, p.desde / 0.8) * (1 - pensa); k.curva('spine_01', 7 + 5 * w); k.curva('spine_02', 5); k.curva('neck_01', 6); k.curva('head', 12 * w + 3); k.vira('head', 7 * Math.sin(t * 0.5 + p.fase) * (0.3 + pensa));
    k.alcancar('l', c.clone().add(k.dir(-0.075, 0.055 + 0.004 * Math.sin(t * 1.9), -0.075)), k.dir(-0.35, -1, -0.7), w, -70); k.alcancar('r', c.clone().add(k.dir(-0.085 + 0.022 * Math.sin(t * 2.3 + p.fase), 0.065 + 0.014 * Math.sin(t * 3.7), 0.07 + 0.02 * Math.sin(t * 1.4))), k.dir(-0.35, -1, 0.7), w, 70);
    if (pensa > 0.02) k.alcancar('r', k.boca().add(k.dir(0.035, -0.135, 0.03)), k.dir(0.35, -1, 0.45), pensa, 40);
  }
  #xadrez(p: Pessoa, k: Corpo, lado: 0 | 1): void { // cada um na sua vez inclina e muda uma peça de casa
    const t = this.#t, vez = (t % 22) - (lado ? 11 : 0), s = vez - 4, [a, b] = LANCE[lado], par = Math.floor(t / 22) % 2 === 1, de = casa(par ? b : a), ate = casa(par ? a : b), leva = entre(s, 1.7, 2.6); k.curva('spine_01', 8); k.curva('neck_01', 8); k.curva('head', 14 + 2 * Math.sin(t * 0.7 + p.fase));
    if (this.#todos((l) => l.faz === 'xadrez').length < 2) return; const w = s > 0 && s < 4.2 ? pulso(s, 4.2, 1) : 0, aqui = de.clone().lerp(ate, leva).add(V(0, 0.05 * Math.sin(Math.PI * leva), 0)); this.#lances[lado]!.position.copy(aqui);
    if (w) { k.curva('spine_01', 25 * w); k.curva('spine_02', 6 * w); k.curva('head', -10 * w); k.alcancar('r', aqui.add(k.dir(-0.085, 0.075, 0.01)), k.dir(-0.2, -0.6, 1), w, 10); }
    else if (vez > 0 && vez < 4) k.alcancar('r', k.boca().add(k.dir(0.03, -0.135, 0.03)), k.dir(0.4, -1, 0.4), pulso(vez, 4, 0.8), 40);
  }
  #conversar(p: Pessoa, k: Corpo, roda: string, dt: number): void { // um fala por vez; os outros olham para quem fala
    const t = this.#t, l = this.#todos((q, o) => q.roda === roda && !o.fila.length); if (l.length < 2 || !l.includes(p)) { this.#posar(p, 'sentado', 0.5); k.vira('head', 14 * Math.sin(t * 0.35 + p.fase)); return; }
    let r = this.#rodas.get(roda); if (!r || t > r.ate || !l.includes(r.fala) || !l.includes(r.para)) { const fala = um(l.filter((o) => o !== r?.fala))!; r = { fala, para: um(l.filter((o) => o !== fala))!, ate: t + sorte(4, 9) }; this.#rodas.set(roda, r); }
    const fala = r.fala === p, alvo = fala ? r.para : r.fala; this.#posar(p, fala && !p.xicara ? 'sentado-falando' : 'sentado', 0.5); p.vira = THREE.MathUtils.damp(p.vira, 1, 3, dt); k.olhar(alvo.g.position.clone().setY(alvo.g.position.y + 1.2), p.vira); if (!fala && Math.sin(t * 0.4 + p.fase) > 0.3) k.curva('head', 3 * Math.max(0, Math.sin(t * 2.6 + p.fase)));
  }
  /** Bola do pebolim, pedais e peças de xadrez. */
  lugares(dt: number): void {
    this.#t += dt; const t = this.#t, p = this.#todos((_, o) => o.clipe === 'pedalar')[0], joga = this.#dupla(); if (p?.acao) this.#pedais.rotation.x = -(p.acao.time / p.acao.getClip().duration) * Math.PI * 2 + Math.PI / 2;
    this.#bola.position.copy(em(6, 2.45, -1.95, 0.76)).add(V(joga ? 0.5 * Math.sin(t * 2.1) * Math.cos(t * 0.63) : 0.1, 0, joga ? 0.24 * Math.sin(t * 3.7 + 1) : 0.05)); if (this.#todos((l) => l.faz === 'xadrez').length < 2) this.#lances.forEach((o, i) => o.position.copy(casa(LANCE[i as 0 | 1][0])));
  }
}
