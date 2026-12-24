import type { Animacao } from '@firma/contrato';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BASE, Corpo, gesticular } from '../motor/gestos.ts';
import { PESSOAS, modelo } from '../motor/recursos.ts';
import { peleDeLuz } from './luz.ts';
import type { PeleDeLuz } from './luz.ts';

/** A pessoa do escritório, com o mesmo corpo e o mesmo gesto, só que de luz. */
export interface Pessoa { quadro: (dt: number, t: number, monta: number) => void }
const guardados = new Map<string, ReturnType<typeof modelo>>();
const trazer = (nome: string) => { const p = guardados.get(nome) ?? modelo(nome); guardados.set(nome, p); p.catch(() => guardados.delete(nome)); return p; };

/** animacao null: de pé, porque já saiu da mesa. */
export async function pessoaDeLuz(pai: THREE.Object3D, corpoN: number, animacao: Animacao | null, solido: number, [x, z]: readonly [number, number]): Promise<Pessoa> {
  const { id } = PESSOAS[corpoN]!, base = animacao ? BASE[animacao] : { clipe: 'em-pe', ritmo: 1 }, [{ scene }, { animations }] = await Promise.all([trazer(`${id}.glb`), trazer(`${base.clipe}.glb`)]);
  const corpo = clone(scene), g = new THREE.Group(), pele: PeleDeLuz = peleDeLuz({ solido }), partes: THREE.SkinnedMesh[] = [], k = new Corpo(corpo), mix = new THREE.AnimationMixer(corpo), rumo = new THREE.Vector3(); let monta = 0;
  corpo.traverse((o) => { if (o instanceof THREE.SkinnedMesh) partes.push(o); }); g.add(corpo); g.position.set(x, 0, z); g.rotation.y = -Math.PI / 2; pai.add(g);
  for (const o of partes) { const m = o.clone(); o.material = pele.molde; o.renderOrder = 1; m.material = pele.luz; m.renderOrder = 2; m.bind(o.skeleton, o.bindMatrix); for (const q of [o, m]) { q.frustumCulled = false; q.userData.emprestada = true; } o.parent!.add(m); }
  pele.u.uAlto.value = animacao === null ? 1.85 : animacao === 'mao_levantada' ? 1.75 : 1.45; const clipe = animations.find((a) => a.name === `${base.clipe}-${id}`) ?? animations[0]; if (clipe) { const a = mix.clipAction(clipe); a.timeScale = base.ritmo; a.play(); } mix.update(0.4);
  return { quadro(dt, t, muda) { monta = Math.min(1, Math.max(0, monta + muda)); k.desfazer(); mix.update(dt); g.updateWorldMatrix(true, false); g.getWorldDirection(rumo); if (animacao) { k.comecar(Math.atan2(rumo.x, rumo.z)); gesticular(k, animacao, 1, t); } pele.u.uRaiz.value.copy(g.matrixWorld).invert(); pele.u.uMonta.value = monta; } };
}
