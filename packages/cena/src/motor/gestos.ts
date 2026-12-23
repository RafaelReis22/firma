import type { Animacao } from '@firma/contrato';
import * as THREE from 'three';

/** Pose de base de cada animação do contrato; o resto é um gesto somado aos ossos, depois do clipe. */
export const BASE: Record<Animacao, { clipe: 'digitando' | 'sentado'; ritmo: number }> = {
  digitando: { clipe: 'digitando', ritmo: 1 },
  lendo: { clipe: 'digitando', ritmo: 0.08 },
  pensando: { clipe: 'sentado', ritmo: 1 },
  recostado: { clipe: 'sentado', ritmo: 0.7 },
  mao_levantada: { clipe: 'sentado', ritmo: 1 },
  abatido: { clipe: 'sentado', ritmo: 0.5 },
  parado: { clipe: 'sentado', ritmo: 1 },
};
const OSSOS = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'upperarm_r', 'lowerarm_r', 'hand_r', 'upperarm_l', 'lowerarm_l', 'hand_l'] as const;
export type Osso = (typeof OSSOS)[number];
type Lado = 'l' | 'r';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const CIMA = V(0, 1, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), qd = new THREE.Quaternion();
const onde = (o: THREE.Object3D) => o.getWorldPosition(V());

/** Gestos de uma pessoa, no espaço do mundo. "peso" vai de 0 a 1 e serve para entrar e sair sem tranco. */
export class Corpo {
  readonly o: Record<Osso, THREE.Object3D>;
  frente = V(0, 0, 1); direita = V(-1, 0, 0);
  #rumo = 0; #repouso = new Map<THREE.Object3D, THREE.Quaternion>(); #corpo: THREE.Object3D;
  constructor(corpo: THREE.Object3D) {
    this.#corpo = corpo;
    this.o = Object.fromEntries(OSSOS.map((n) => { const b = corpo.getObjectByName(n); if (!b) throw new Error(`corpo sem o osso ${n}`); return [n, b]; })) as Record<Osso, THREE.Object3D>;
  }
  /** Tira o gesto do quadro anterior, antes de o clipe andar. */
  desfazer(): void { for (const [o, q] of this.#repouso) o.quaternion.copy(q); this.#repouso.clear(); }
  comecar(rumo: number): void {
    for (const o of Object.values(this.o)) this.#repouso.set(o, o.quaternion.clone());
    (this.#corpo.parent ?? this.#corpo).updateMatrixWorld(true); this.#rumo = rumo; this.frente = V(Math.sin(rumo), 0, Math.cos(rumo)); this.direita = V(-Math.cos(rumo), 0, Math.sin(rumo));
  }
  /** Para a frente, para cima, para a direita da pessoa. */
  dir(f: number, y: number, d: number): THREE.Vector3 { return V(0, y, 0).addScaledVector(this.frente, f).addScaledVector(this.direita, d); }
  girar(osso: THREE.Object3D, giro: THREE.Quaternion): void { osso.parent!.getWorldQuaternion(qb); qc.copy(qb).invert().multiply(giro).multiply(qb); osso.quaternion.premultiply(qc); osso.updateMatrixWorld(true); }
  /** Positivo: para a frente. */
  curva(n: Osso, graus: number): void { this.girar(this.o[n], qa.setFromAxisAngle(this.direita, (-graus * Math.PI) / 180)); }
  /** Positivo: para a esquerda da pessoa. */
  vira(n: Osso, graus: number): void { this.girar(this.o[n], qa.setFromAxisAngle(CIMA, (graus * Math.PI) / 180)); }
  apontar(osso: THREE.Object3D, filho: THREE.Object3D, d: THREE.Vector3, peso: number): void { const de = onde(filho).sub(onde(osso)).normalize(); this.girar(osso, qa.identity().slerp(qd.setFromUnitVectors(de, d.clone().normalize()), peso)); }
  /** Punho no alvo, cotovelo para o lado do polo; rolar gira a mão em volta do antebraço. */
  alcancar(l: Lado, alvo: THREE.Vector3, polo: THREE.Vector3, peso: number, rolar = 0): void {
    if (peso <= 0) return;
    const u = this.o[`upperarm_${l}`], f = this.o[`lowerarm_${l}`], m = this.o[`hand_${l}`], S = onde(u), E = onde(f), L1 = S.distanceTo(E), L2 = E.distanceTo(onde(m)), d = alvo.clone().sub(S), L = THREE.MathUtils.clamp(d.length(), Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.995), e = d.normalize();
    const x = (L1 * L1 - L2 * L2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, L1 * L1 - x * x)), q = polo.clone().addScaledVector(e, -polo.dot(e)).normalize();
    this.apontar(u, f, e.clone().multiplyScalar(x).addScaledVector(q, h), peso); this.apontar(f, m, S.clone().addScaledVector(e, L).sub(onde(f)), peso);
    if (rolar) this.girar(m, qa.setFromAxisAngle(onde(m).sub(onde(f)).normalize(), (rolar * peso * Math.PI) / 180));
  }
  /** Cabeça, pescoço e tronco dividem o giro. */
  olhar(alvo: THREE.Vector3, peso: number, limite = 78): void {
    const c = onde(this.o.head), dx = alvo.x - c.x, dz = alvo.z - c.z, a = THREE.MathUtils.radToDeg(Math.atan2(dx, dz) - this.#rumo), g = THREE.MathUtils.clamp((((a % 360) + 540) % 360) - 180, -limite, limite) * peso, inc = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(Math.atan2(c.y + 0.06 - alvo.y, Math.hypot(dx, dz))), -20, 38) * peso;
    this.vira('spine_02', g * 0.2); this.vira('neck_01', g * 0.3); this.vira('head', g * 0.5); this.curva('head', inc * 0.7);
  }
  boca(): THREE.Vector3 { return onde(this.o.head).add(this.dir(0.118, -0.012, 0)); }
  quadril(): THREE.Vector3 { return onde(this.o.spine_01); }
  /** Centro do que a mão segura. */
  palma(l: Lado): THREE.Vector3 { return this.o[`hand_${l}`].localToWorld(V(0, 0.075, -0.045)); }
}

/** O gesto de cada animação do contrato, para quem está à mesa. */
export function gesticular(k: Corpo, animacao: Animacao, peso: number, t: number): void {
  if (peso <= 0) return;
  if (animacao === 'lendo') k.vira('head', Math.sin(t * 1.1) * 6 * peso);
  if (animacao === 'recostado') { k.curva('spine_01', -9 * peso); k.curva('neck_01', 6 * peso); }
  if (animacao === 'abatido') { k.curva('spine_03', 10 * peso); k.curva('neck_01', 14 * peso); k.curva('head', 10 * peso); }
  if (animacao === 'pensando') { k.vira('head', (6 + 5 * Math.sin(t * 0.6)) * peso); k.curva('head', 5 * peso); k.alcancar('r', k.boca().add(k.dir(0.035, -0.135, 0.03)), k.dir(0.35, -1, 0.45), peso, 40); }
  if (animacao === 'mao_levantada') { k.apontar(k.o.upperarm_r, k.o.lowerarm_r, k.dir(0.18, 0.94, 0.3), peso); k.apontar(k.o.lowerarm_r, k.o.hand_r, k.dir(0.02, 1, 0.02 + Math.sin(t * 2.2) * 0.05), peso); k.vira('head', -18 * peso); }
}
