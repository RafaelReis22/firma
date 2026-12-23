import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const TEMAS = {
  dia: { ceu: '#dbe5f0', hemi: ['#eef4ff', '#a08c74', 2.1], sol: ['#ffe2bd', 3.2, [-8, 6, 4]], forca: 1 },
  noite: { ceu: '#0d1533', hemi: ['#ffe9cf', '#4a3a2c', 1.55], sol: ['#ffdcb0', 1.15, [-2, 9, 3]], forca: 3.1 },
} as const;

type Uniformes = Record<string, THREE.IUniform>;
/** Névoa da cor do fundo: o quarteirão some aos poucos, sem borda dura. */
export const nevoa = { uCeu: { value: new THREE.Vector3() }, uNoite: { value: 0 }, uMeio: { value: new THREE.Vector3(0, 1, 1) } } satisfies Uniformes; // uMeio: centro x, centro z, alargamento em x
function sumirLonge(s: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(s.uniforms, nevoa);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vChao;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 noMundo = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nnoMundo = instanceMatrix * noMundo;\n#endif\nvChao = (modelMatrix * noMundo).xz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vChao; uniform vec3 uCeu; uniform vec3 uMeio; uniform float uNoite;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uCeu, smoothstep(20.5, 37., length((vChao - uMeio.xy) * vec2(.78 / uMeio.z, 1.05))));');
}
export function comNevoa<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = sumirLonge;
  m.customProgramCacheKey = () => 'nevoa';
  return m;
}

const TIPO = { lisa: 0, piso: 1, madeira: 2, trama: 3, tapete: 4, teclas: 5, folha: 6, luz: 7, janela: 8 } as const;
const PELE: Record<string, readonly [cor: string, tipo?: keyof typeof TIPO]> = {
  parede: ['#e2dfd8'], piso: ['#fff', 'piso'], carvalho: ['#fff', 'madeira'], noz: ['#8d7263', 'madeira'], preto: ['#1b1c1f'], metal: ['#a4a8ae'], tecido: ['#4a4d54', 'trama'], estofado: ['#4f6da3', 'trama'], couro: ['#7a4a30'], tapete: ['#fff', 'tapete'], feltro: ['#43464e', 'trama'], branco: ['#e8e7e3'], papel: ['#e9e0c8'],
  folha: ['#4b7a3f', 'folha'], barro: ['#b96a47'], terra: ['#4a3527'], livroA: ['#b04a38'], livroB: ['#3c62a0'], livroC: ['#d9b45a'], teclas: ['#fff', 'teclas'], led: ['#7fc4ff', 'luz'], lampada: ['#ffe9bd', 'luz'],
  cimento: ['#dedbd4', 'trama'], calcada: ['#d6d3cb'], asfalto: ['#7b808a'], grama: ['#a9bb86'], volume: ['#efede7'], volumeB: ['#dfdcd4'], faixa: ['#f7f6f1'], janelaA: ['#93a5ba', 'janela'], janelaB: ['#93a5ba'],
};

export interface Forma { g: THREE.BufferGeometry; matriz: THREE.Matrix4 }
/** Junta as partes de um grupo numa geometria só; cor e tipo de superfície vão no vértice. */
export function fundir(no: THREE.Object3D): Forma {
  no.updateWorldMatrix(true, true);
  const partes: THREE.BufferGeometry[] = [];
  let matriz = new THREE.Matrix4();
  no.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    matriz = o.matrixWorld.clone();
    const [cor, tipo = 'lisa'] = PELE[(o.material as THREE.Material).name.replace(/\.\d+$/, '')] ?? ['#fff'], c = new THREE.Color(cor);
    const g = (o.geometry as THREE.BufferGeometry).clone(), n = g.attributes.position!.count, v = new Uint16Array(n * 4), alfa = Math.max(0, TIPO[tipo] * 4096 - 1);
    for (let i = 0; i < n; i++) v.set([c.r * 65535, c.g * 65535, c.b * 65535, alfa], i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(v, 4, true));
    for (const a of Object.keys(g.attributes)) if (!['position', 'uv', 'uv1', 'color'].includes(a)) g.deleteAttribute(a);
    partes.push(g);
  });
  const g = partes.length > 1 ? mergeGeometries(partes) : partes[0];
  if (!g) throw new Error(`peça vazia: ${no.name}`);
  return { g, matriz };
}
export function malha({ g, matriz }: Forma, m: THREE.Material): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.applyMatrix4(matriz);
  return o;
}

export const comum = { tPiso: { value: null }, tCarv: { value: null }, tTrama: { value: null }, tTeclas: { value: null } } as Record<'tPiso' | 'tCarv' | 'tTrama' | 'tTeclas', { value: THREE.Texture | null }>;
export interface Pele { m: THREE.MeshBasicMaterial; ligado: { value: number }; tapete: { value: THREE.Color } }
/** Um material só por sala e por mesa. O avesso das paredes vira o miolo escuro do corte. */
export function pele(plano: THREE.Plane | null, tapete = '#8d9bb4', longe = false): Pele {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, lightMap: vazia, clippingPlanes: plano ? [plano] : null, side: THREE.DoubleSide });
  const proprio = { uTapete: { value: new THREE.Color(tapete) }, uLigado: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, comum, nevoa, proprio);
    if (longe) sumirLonge(s);
    else s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNoite;');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPe = uv * 16. - 8.;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPe; uniform sampler2D tPiso, tCarv, tTrama, tTeclas; uniform vec3 uTapete; uniform float uLigado;')
      .replace('#include <map_fragment>', `float tipo = floor(vColor.a * 16. + .5);
        vec3 c1 = texture2D(tPiso, vPe * .5).rgb, c2 = texture2D(tCarv, vPe).rgb, c3 = texture2D(tTrama, vPe * 2.).rgb, c5 = texture2D(tTeclas, vPe).rgb;
        diffuseColor.rgb *= tipo == 1. ? c1 : tipo == 2. ? c2 : tipo == 3. ? c3 : tipo == 4. ? c3 * uTapete : tipo == 5. ? c5 : vec3(1.);`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (tipo == 7.) gl_FragColor = linearToOutputTexel(vec4(mix(vColor.rgb * .16, vColor.rgb, uLigado), 1.));
        if (tipo == 8. && uNoite > .5) gl_FragColor = linearToOutputTexel(vec4(1., .66, .27, 1.) * .85);
        if (!gl_FrontFacing && tipo != 6.) gl_FragColor = vec4(.063, .078, .122, 1.);`);
  };
  m.customProgramCacheKey = () => (longe ? 'andar-longe' : 'andar');
  return { m, ligado: proprio.uLigado, tapete: proprio.uTapete };
}
const vazia = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.channel = 1; t.needsUpdate = true; return t; })();
