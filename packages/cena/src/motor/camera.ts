import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface Vista { alvo: THREE.Vector3; pos: THREE.Vector3 }
export interface Margens { esquerda: number; direita: number; cima: number; baixo: number }
const CIMA = new THREE.Vector3(0, 1, 0);
const TECLAS: Record<string, string> = { ArrowUp: 'frente', KeyW: 'frente', ArrowDown: 'tras', KeyS: 'tras', ArrowLeft: 'esquerda', KeyA: 'esquerda', ArrowRight: 'direita', KeyD: 'direita', KeyQ: 'giraE', KeyE: 'giraD' };

/** Câmera: voa até uma vista, anda com o mouse ou as setas e não foge do quarteirão. */
export class Olho {
  readonly controle: OrbitControls;
  readonly camera: THREE.PerspectiveCamera;
  calmo = false;
  limite = { x0: -34, x1: 34, z: 26 };
  #voo: { deA: THREE.Vector3; deP: THREE.Vector3; ate: Vista; t: number } | null = null;
  #teclas = new Set<string>();
  #desligar = new AbortController();
  #seguindo: { onde: () => THREE.Vector3 | null; de: THREE.Vector3 } | null = null;
  constructor(camera: THREE.PerspectiveCamera, tela: HTMLElement) {
    this.camera = camera;
    this.controle = Object.assign(new OrbitControls(camera, tela), { enableDamping: true, dampingFactor: 0.08, minPolarAngle: 0.25, maxPolarAngle: 1.134, minDistance: 3, maxDistance: 160, screenSpacePanning: false, zoomToCursor: true, panSpeed: 1.1 });
    this.controle.addEventListener('start', () => this.parar());
    this.controle.addEventListener('change', () => {
      const t = this.controle.target, antes = t.clone(), { x0, x1, z } = this.limite;
      t.set(THREE.MathUtils.clamp(t.x, x0, x1), THREE.MathUtils.clamp(t.y, 0, 2.5), THREE.MathUtils.clamp(t.z, -z, z)); const d = t.clone().sub(antes); if (d.lengthSq() > 1e-8) camera.position.add(d);
    });
    const { signal } = this.#desligar;
    addEventListener('keydown', (e) => {
      const a = TECLAS[e.code], alvo = e.target as HTMLElement; if (!a || e.metaKey || e.ctrlKey || e.altKey || alvo.closest('input,textarea,select,button,a,[role=dialog],[role=listbox],[contenteditable]')) return;
      e.preventDefault(); this.parar(); this.#teclas.add(a);
    }, { signal });
    addEventListener('keyup', (e) => { this.#teclas.delete(TECLAS[e.code] ?? ''); }, { signal }); addEventListener('blur', () => this.#teclas.clear(), { signal });
    tela.addEventListener('dblclick', (e) => {
      const r = tela.getBoundingClientRect(), raio = new THREE.Raycaster(), ponto = new THREE.Vector3(); raio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      if (!raio.ray.intersectPlane(new THREE.Plane(CIMA, -0.6), ponto)) return; const de = camera.position.clone().sub(this.controle.target);
      this.ir({ alvo: ponto, pos: ponto.clone().add(de.setLength(Math.max(5, Math.min(de.length() * 0.45, 14)))) });
    }, { signal });
    this.modo('mover');
  }
  modo(m: 'mover' | 'girar'): void {
    const mover = m === 'mover'; Object.assign(this.controle.mouseButtons, { LEFT: mover ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, RIGHT: mover ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN }); this.controle.touches.ONE = mover ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  }
  parar(): void { this.#voo = null; this.#seguindo = null; }
  ir(ate: Vista): void {
    this.#seguindo = null;
    if (this.calmo) { this.controle.target.copy(ate.alvo); this.camera.position.copy(ate.pos); this.#voo = null; return; }
    this.#voo = { deA: this.controle.target.clone(), deP: this.camera.position.clone(), ate, t: 0 };
  }
  seguir(onde: () => THREE.Vector3 | null): void { const de = onde(); if (de) this.#seguindo = { onde, de: de.clone() }; }
  /** Distância e centro para caber tudo na parte livre da tela, na conta, sem tentativa. */
  encaixar(pontos: THREE.Vector3[], dir: THREE.Vector3, m: Margens): Vista {
    const f = dir.clone().normalize().negate(), d = new THREE.Vector3().crossVectors(f, CIMA).normalize(), c = new THREE.Vector3().crossVectors(d, f), tv = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)), th = tv * this.camera.aspect;
    const lado = (eixo: THREE.Vector3, mais: number, menos: number): [number, number] => {
      let a = -Infinity, b = Infinity; for (const p of pontos) { const s = p.dot(eixo), k = p.dot(f); a = Math.max(a, s - mais * k); b = Math.min(b, s + menos * k); } return [(a - b) / (mais + menos), a];
    };
    const [dx, ax] = lado(d, th * (1 - 2 * m.direita), th * (1 - 2 * m.esquerda)), [dy, ay] = lado(c, tv * (1 - 2 * m.cima), tv * (1 - 2 * m.baixo)), dist = Math.max(dx, dy);
    const folgaX = ((dist - dx) * th * (2 - 2 * m.direita - 2 * m.esquerda)) / 2, folgaY = ((dist - dy) * tv * (2 - 2 * m.cima - 2 * m.baixo)) / 2;
    const pos = d.clone().multiplyScalar(ax - th * (1 - 2 * m.direita) * dist + folgaX).addScaledVector(c, ay - tv * (1 - 2 * m.cima) * dist + folgaY).addScaledVector(f, -dist);
    return { pos, alvo: pos.clone().addScaledVector(f, -(pos.y - 0.4) / f.y) };
  }
  quadro(dt: number): void {
    const v = this.#voo, { target } = this.controle, { camera } = this;
    if (v) { v.t = Math.min(1, v.t + dt / 0.9); const k = 1 - (1 - v.t) ** 3; target.lerpVectors(v.deA, v.ate.alvo, k); camera.position.lerpVectors(v.deP, v.ate.pos, k); if (v.t === 1) this.#voo = null; }
    const s = this.#seguindo, onde = s?.onde();
    if (s && onde) { const d = onde.clone().sub(s.de); s.de.copy(onde); target.add(d); camera.position.add(d); if (v) for (const p of [v.deA, v.deP, v.ate.alvo, v.ate.pos]) p.add(d); }
    if (this.#teclas.size) {
      const tem = (a: string) => Number(this.#teclas.has(a)), passo = Math.max(3, camera.position.distanceTo(target) * 0.45) * dt, frente = new THREE.Vector3(); camera.getWorldDirection(frente); frente.setY(0).normalize();
      const d = new THREE.Vector3().addScaledVector(frente, (tem('frente') - tem('tras')) * passo).addScaledVector(new THREE.Vector3().crossVectors(frente, CIMA), (tem('direita') - tem('esquerda')) * passo); target.add(d); camera.position.add(d);
      const giro = (tem('giraD') - tem('giraE')) * dt * 1.4; if (giro) camera.position.sub(target).applyAxisAngle(CIMA, giro).add(target);
    }
    this.controle.update();
  }
  destruir(): void { this.#desligar.abort(); this.controle.dispose(); }
}
