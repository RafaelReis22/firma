import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { comNevoa } from './superficie.ts';

// Peças repetidas do quarteirão, por instância, e os carros que passam devagar.
type Parte = [THREE.BufferGeometry, string];
const junta = (partes: Parte[]): THREE.BufferGeometry => mergeGeometries(partes.map(([g, cor]) => { const n = g.index ? g.toNonIndexed() : g, c = new THREE.Color(cor), k = n.attributes.position!.count, v = new Float32Array(k * 3); for (let i = 0; i < k; i++) v.set([c.r, c.g, c.b], i * 3); n.setAttribute('color', new THREE.BufferAttribute(v, 3)); n.deleteAttribute('uv'); return n; }));
const bloco = (dx: number, dy: number, dz: number, x: number, y: number, z: number) => new THREE.BoxGeometry(dx, dy, dz).translate(x, y, z), haste = (r: number, h: number, x: number, y: number, z: number, l = 8, r2 = r) => new THREE.CylinderGeometry(r2, r, h, l).translate(x, y, z), copa = (r: number, x: number, y: number, z: number) => { const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position!; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + .07 * Math.sin(a * 7 + b * 5) * Math.cos(c * 6 - b * 4); p.setXYZ(i, a * k, b * k * .94, c * k); } g.computeVertexNormals(); return g.translate(x, y, z); };
const roda = (x: number, z: number) => new THREE.CylinderGeometry(.31, .31, .2, 14).rotateX(Math.PI / 2).translate(x, .31, z), aro = (x: number) => new THREE.TorusGeometry(.31, .022, 5, 18).translate(x, .33, 0), cano = (a: [number, number], b: [number, number], r = .018) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], 0), g = new THREE.CylinderGeometry(r, r, d.length(), 5); return g.rotateZ(Math.atan2(d.y, d.x) - Math.PI / 2).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0); };
const FORMAS: Record<string, () => THREE.BufferGeometry> = {
  arvore: () => junta([[haste(.10, 1.9, 0, .95, 0, 7, .07), '#8a7258'], [copa(1.0, 0, 2.6, 0), '#8fae72'], [copa(.72, .62, 2.25, .25), '#86a669'], [copa(.70, -.5, 2.35, -.38), '#9ab77d'], [copa(.6, -.15, 3.25, .2), '#a3c085']]),
  poste: () => junta([[haste(.06, 3.9, 0, 1.95, 0, 8, .045), '#3a3f49'], [haste(.12, .3, 0, .15, 0, 10), '#3a3f49'], [bloco(1.0, .05, .05, .45, 3.88, 0), '#3a3f49'], [bloco(.42, .07, .18, .92, 3.85, 0), '#3a3f49']]),
  banco: () => junta([[bloco(.12, .05, 1.6, -.16, .44, 0), '#b98f62'], [bloco(.12, .05, 1.6, 0, .44, 0), '#b98f62'], [bloco(.12, .05, 1.6, .16, .44, 0), '#b98f62'], [bloco(.04, .14, 1.6, -.25, .68, 0), '#b98f62'], [bloco(.42, .42, .06, 0, .21, .6), '#3a3f49'], [bloco(.42, .42, .06, 0, .21, -.6), '#3a3f49']]),
  carro: () => junta([[bloco(4.05, .52, 1.68, 0, .56, 0), '#ffffff'], [(() => { const g = bloco(2.2, .52, 1.5, -.15, 1.06, 0), p = g.attributes.position!; for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.1) { p.setX(i, -.15 + (p.getX(i) + .15) * .72); p.setZ(i, p.getZ(i) * .88); } g.computeVertexNormals(); return g; })(), '#4d5a6b'], [bloco(1.5, .03, 1.28, -.15, 1.33, 0), '#ffffff'], ...[-1.25, 1.25].flatMap((x) => [.76, -.76].map((z) => [roda(x, z), '#23262d'] as Parte)), [bloco(.04, .12, 1.3, 2.03, .62, 0), '#f4f1e2'], [bloco(.04, .12, 1.3, -2.03, .62, 0), '#b1493c']]),
  bici: () => junta([[aro(-.52), '#2d323c'], [aro(.52), '#2d323c'], [cano([-.52, .33], [-.1, .33]), '#c9593f'], [cano([-.52, .33], [-.18, .78]), '#c9593f'], [cano([-.1, .33], [-.2, .9]), '#c9593f'], [cano([-.1, .33], [.4, .8]), '#c9593f'], [cano([-.18, .78], [.4, .8]), '#c9593f'], [cano([.52, .33], [.38, .95]), '#2d323c'], [bloco(.2, .05, .09, -.21, .92, 0), '#23262d'], [bloco(.05, .04, .42, .38, .97, 0), '#23262d'], [bloco(.05, .72, .05, .75, .36, 0), '#9aa0aa']]),
};
const CORES_CARRO = ['#e9e7e1', '#5b7fb8', '#c9593f', '#8c9199'];
export interface Rua { andar: (dt: number) => void; noite: (n: boolean) => void }
export function montarRua(cena: THREE.Object3D, pecas: Record<string, [number, number, number, number][]>): Rua {
  const mats = comNevoa(new THREE.MeshLambertMaterial({ vertexColors: true })), o = new THREE.Object3D(), g = new THREE.Group(); cena.add(g); const carros: ((dt: number) => void)[] = [];
  for (const [nome, lista] of Object.entries(pecas)) {
    const anda: [number, number, number, number, number][] = nome === 'carro' ? [[-30, 13.65, 0, 1, 2.2], [32, 17.35, 180, 2, 1.7]] : [], m = new THREE.InstancedMesh(FORMAS[nome]!(), mats, lista.length + anda.length); m.frustumCulled = false;
    const por = (i: number, x: number, z: number, giro: number, k: number) => { o.position.set(x, nome === 'carro' ? -.155 : -.03, z); o.rotation.set(0, giro * Math.PI / 180, 0); o.scale.setScalar(k); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    lista.forEach(([x, y, giro, k], i) => { por(i, x, -y, giro, nome === 'carro' ? 1 : k); m.setColorAt(i, new THREE.Color(nome === 'carro' ? CORES_CARRO[k]! : '#fff')); });
    anda.forEach(([x, z, giro, cor, passo], j) => { const i = lista.length + j; por(i, x, z, giro, 1); m.setColorAt(i, new THREE.Color(CORES_CARRO[cor]!)); carros.push((dt) => { x += passo * dt * (giro ? -1 : 1); if (Math.abs(x) > 62) x = -Math.sign(x) * 62; por(i, x, z, giro, 1); m.instanceMatrix.needsUpdate = true; }); });
    g.add(m);
  }
  const luzes = (pecas.poste ?? []).map(([x, y, giro]) => { const a = giro * Math.PI / 180; return [x + Math.cos(a) * .92, 3.79, -(y + Math.sin(a) * .92)]; }).flat(), c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d')!, d = q.createRadialGradient(32, 32, 1, 32, 32, 32); d.addColorStop(0, 'rgba(255,232,190,1)'); d.addColorStop(.18, 'rgba(255,205,130,.75)'); d.addColorStop(1, 'rgba(255,180,90,0)'); q.fillStyle = d; q.fillRect(0, 0, 64, 64);
  const brilho = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(luzes, 3)), new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); brilho.frustumCulled = false; g.add(brilho);
  return { andar: (dt) => { for (const f of carros) f(dt); }, noite: (n) => { brilho.visible = n; mats.color.set(n ? '#5f6c96' : '#fff'); } };
}
