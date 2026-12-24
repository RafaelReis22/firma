import * as THREE from 'three';
import type { OficinaExposta } from './oficina.ts';

// A mesa da Oficina como palco: quem quiser desenhar em cima dela (um holograma, por exemplo) pergunta aqui, sem conhecer o motor.
let atual: OficinaExposta | null = null;
const ouvintes = new Set<(o: OficinaExposta | null) => void>();
/** null enquanto a Oficina não chegou ou se a cena fechou. */
export const oficinaAberta = (): OficinaExposta | null => atual;
/** Avisa a cada troca, e já na hora se a Oficina estiver de pé. Devolve quem desliga. */
export function ouvirOficina(f: (o: OficinaExposta | null) => void): () => void { ouvintes.add(f); if (atual) f(atual); return () => { ouvintes.delete(f); }; }
export function mudarOficina(o: OficinaExposta | null): void { atual = o; for (const f of ouvintes) f(o); }

/** O que o motor entrega a cada quadro, já com tudo no lugar e ainda sem desenhar. */
export interface Cenario { gl: THREE.WebGLRenderer; cena: THREE.Scene; camera: THREE.PerspectiveCamera; /** Para onde a câmera da cena olha. */ alvo: THREE.Vector3 }
/** Quem desenha o quadro no lugar do motor. Devolve false para ele desenhar como sempre. */
export type Hospede = (c: Cenario, dt: number) => boolean;
let hospede: Hospede | null = null;
export const hospedar = (h: Hospede | null): void => { hospede = h; };
export const deixarDesenhar: Hospede = (c, dt) => hospede?.(c, dt) ?? false;

let toque: (() => void) | null = null;
/** Clique num dos globos ou na mesa da Oficina. Devolve quem desliga. */
export function ouvirMesa(f: () => void): () => void { toque = f; return () => { if (toque === f) toque = null; }; }
const caixa = new THREE.Box3(), esfera = new THREE.Sphere();
/** O raio acerta o que abre a Central? O globo da Direção fica perto de quem senta ali, então vale antes da pessoa. */
export function acerta(raio: THREE.Raycaster, qual: 'direcao' | 'mesa'): boolean {
  if (!atual || !toque) return false; if (qual === 'direcao') return raio.ray.intersectsSphere(esfera.set(atual.naDirecao, 0.17));
  const { centro: { x, z }, tampo, raio: r } = atual; caixa.min.set(x - r, 0, z - r); caixa.max.set(x + r, tampo + 1.1, z + r); return raio.ray.intersectsBox(caixa);
}
export const tocarMesa = (): void => toque?.();
