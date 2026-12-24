import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Ponto } from './plano.ts';

/** forca: quanto vale a luz gravada; rua: a do quarteirão; mesas: a das luminárias de cada mesa; contra: recorta as pessoas do fundo escuro. */
export const TEMAS = {
  dia: { ceu: '#dbe5f0', hemi: ['#f4f7ff', '#a89a90', 2.7], sol: ['#ffe6c8', 3.4, [-5, 7, 8]], contra: ['#bcd4ff', 2.0], forca: 1.55, rua: 1, mesas: 1.15 },
  noite: { ceu: '#0d1533', hemi: ['#ffe9d2', '#6a5a5c', 2.0], sol: ['#ffdcb0', 1.9, [-2, 9, 7]], contra: ['#8fb4ff', 3.0], forca: 1.65, rua: 1.2, mesas: 1.15 },
} as const;

type Uniformes = Record<string, THREE.IUniform>;
/** Névoa da cor do fundo: o quarteirão some aos poucos, sem borda dura. */
export const nevoa = { uCeu: { value: new THREE.Vector3() }, uNoite: { value: 0 }, uMeio: { value: new THREE.Vector3(4.6, 1, 1) } } satisfies Uniformes; // uMeio: centro x, centro z, alargamento em x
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

const TIPO = { lisa: 0, piso: 1, madeira: 2, trama: 3, tapete: 4, teclas: 5, folha: 6, luz: 7, janela: 8, fita: 9 } as const;
type Cor = readonly [cor: string, tipo?: keyof typeof TIPO];
const PELE: Record<string, Cor> = {
  parede: ['#e2dfd8'], piso: ['#fff', 'piso'], carvalho: ['#fff', 'madeira'], noz: ['#8d7263', 'madeira'], preto: ['#1b1c1f'], metal: ['#a4a8ae'], tecido: ['#4a4d54', 'trama'], estofado: ['#4f6da3', 'trama'], couro: ['#7a4a30'], tapete: ['#fff', 'tapete'], feltro: ['#43464e', 'trama'], branco: ['#e8e7e3'], papel: ['#e9e0c8'],
  folha: ['#4b7a3f', 'folha'], barro: ['#b96a47'], terra: ['#4a3527'], livroA: ['#b04a38'], livroB: ['#3c62a0'], livroC: ['#d9b45a'], teclas: ['#fff', 'teclas'], led: ['#7fc4ff', 'luz'], lampada: ['#ffe9bd', 'luz'], grafite: ['#3a414d'], concreto: ['#6f727a', 'trama'], papelao: ['#c79a68'], azul: ['#2f5fd0'],
  cimento: ['#dedbd4', 'trama'], calcada: ['#d6d3cb'], asfalto: ['#7b808a'], grama: ['#a9bb86'], volume: ['#efede7'], volumeB: ['#dfdcd4'], faixa: ['#f7f6f1'], janelaA: ['#93a5ba', 'janela'], janelaB: ['#93a5ba'],
};
/** Dentro do prédio: parede azul-acinzentada, concreto polido e madeira queimada. A rua fica com as cores de cima. */
const DENTRO: Record<string, Cor> = { parede: ['#3a4250'], piso: ['#7d828a', 'trama'], escuro: ['#6f5747', 'piso'], carvalho: ['#a88c72', 'madeira'], noz: ['#80655a', 'madeira'], branco: ['#8f949d'], cimento: ['#757a81', 'trama'], volumeB: ['#4b525e'], papel: ['#d8cdb6'], fita: ['#fff', 'fita'] };

export interface Forma { g: THREE.BufferGeometry; matriz: THREE.Matrix4 }
/** Junta as partes de um grupo numa geometria só; cor e tipo de superfície vão no vértice. */
export function fundir(no: THREE.Object3D, fora = false): Forma {
  no.updateWorldMatrix(true, true);
  const partes: THREE.BufferGeometry[] = [];
  let matriz = new THREE.Matrix4();
  no.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    matriz = o.matrixWorld.clone();
    const nome = (o.material as THREE.Material).name.replace(/\.\d+$/, ''), [cor, tipo = 'lisa'] = (!fora && DENTRO[nome]) || PELE[nome] || (['#fff'] as Cor), c = new THREE.Color(cor);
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
/** Marca de que mesa é a peça: é assim que cada luminária acende só o que é dela. */
export function daMesa(g: THREE.BufferGeometry, mesa: number): THREE.BufferGeometry {
  return g.setAttribute('aMesa', new THREE.BufferAttribute(new Uint8Array(g.attributes.position!.count).fill(mesa + 1), 1));
}
export function malha({ g, matriz }: Forma, m: THREE.Material): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.applyMatrix4(matriz);
  return o;
}

export const comum = { tPiso: { value: null }, tCarv: { value: null }, tTrama: { value: null }, tTeclas: { value: null } } as Record<'tPiso' | 'tCarv' | 'tTrama' | 'tTeclas', { value: THREE.Texture | null }>;
const MESAS = 6, vazia = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.channel = 1; t.needsUpdate = true; return t; })(), preta = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })();
/** O que vale para a sala inteira: a linha de luz da parede e as luminárias das mesas. */
export interface Ambiente { uCentro: { value: THREE.Vector3 }; uDestaque: { value: THREE.Color }; uFita: { value: number }; /** 1 em sala com vizinha à esquerda: o lado de fora daquela parede é a parede de dentro da outra. */ uVizinha: { value: number }; uLinha: { value: THREE.Vector2 }; tMesas: { value: THREE.Texture }; uForcaMesas: { value: number }; uMesas: { value: THREE.Vector3[] }; uCorMesas: { value: THREE.Color[] } }
export const ambiente = (destaque: string, [x, z]: Ponto, linha: readonly [number, number] = [2.16, -3.49]): Ambiente => ({
  uCentro: { value: new THREE.Vector3(x, 0, z) }, uDestaque: { value: new THREE.Color(destaque) }, uFita: { value: 1 }, uVizinha: { value: 0 }, uLinha: { value: new THREE.Vector2(...linha) },
  tMesas: { value: preta }, uForcaMesas: { value: 0 }, uMesas: { value: Array.from({ length: MESAS }, () => new THREE.Vector3()) }, uCorMesas: { value: Array.from({ length: MESAS }, () => new THREE.Color(0, 0, 0)) },
});
export interface Pele { m: THREE.MeshBasicMaterial; ligado: { value: number }; tapete: { value: THREE.Color }; amb: Ambiente }
/** Um material só por sala. O avesso das paredes vira o miolo escuro do corte. */
export function pele(plano: THREE.Plane | null, amb: Ambiente, tapete = '#46546e', longe = false): Pele {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, lightMap: vazia, clippingPlanes: plano ? [plano] : null, side: THREE.DoubleSide });
  const proprio = { uTapete: { value: new THREE.Color(tapete) }, uLigado: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, comum, nevoa, amb, proprio);
    if (longe) sumirLonge(s);
    else s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNoite;');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMesa; varying float vMesa; varying vec2 vPe; varying vec3 vPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPe = uv * 16. - 8.; vMesa = aMesa; vPos = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vMesa; varying vec2 vPe; varying vec3 vPos; uniform sampler2D tPiso, tCarv, tTrama, tTeclas, tMesas; uniform vec3 uTapete, uCentro, uDestaque, uMesas[${MESAS}], uCorMesas[${MESAS}]; uniform vec2 uLinha; uniform float uLigado, uFita, uForcaMesas, uVizinha;`)
      .replace('#include <map_fragment>', `float tipo = floor(vColor.a * 16. + .5);
        vec3 c1 = texture2D(tPiso, vPe * .5).rgb, c2 = texture2D(tCarv, vPe).rgb, c3 = texture2D(tTrama, vPe * 2.).rgb, c5 = texture2D(tTeclas, vPe).rgb;
        diffuseColor.rgb *= tipo == 1. ? c1 : tipo == 2. ? c2 : tipo == 3. ? c3 : tipo == 4. ? c3 * uTapete : tipo == 5. ? c5 : vec3(1.);${longe ? '' : `
        diffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(.62)), .6);`}`)
      .replace('#include <aomap_fragment>', `${longe ? '' : `vec3 pSala = vPos - uCentro;
        if (uVizinha > .5 && pSala.x < -4.603 && abs(pSala.z) < 3.62) reflectedLight.indirectDiffuse = vec3(.27, .255, .24) * (.72 + .28 * smoothstep(0., 1.6, pSala.y));
        if (uForcaMesas > 0.) { // cada mesa acende a sua parte do mapa de luminárias
          vec3 cor = vec3(0.); if (vMesa > .5) cor = uCorMesas[int(vMesa - .5)]; else { float soma = 1e-4; for (int i = 0; i < ${MESAS}; i++) { vec2 d = pSala.xz - uMesas[i].xy; float w = uMesas[i].z * exp(-2.4 * dot(d, d)); soma += w; cor += w * uCorMesas[i]; } cor /= soma; }
          reflectedLight.indirectDiffuse += texture2D(tMesas, vLightMapUv).rgb * cor * uForcaMesas; }
        reflectedLight.indirectDiffuse += uDestaque * uFita * .55 * exp(-2.3 * length(pSala.yz - uLinha));
        `}#include <aomap_fragment>`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (tipo == 7.) { float liga = vMesa > .5 ? step(.05, uCorMesas[int(vMesa - .5)].g) : uLigado; gl_FragColor = linearToOutputTexel(vec4(mix(vColor.rgb * .16, vColor.rgb, liga), 1.)); }
        if (tipo == 8. && uNoite > .5) gl_FragColor = linearToOutputTexel(vec4(1., .66, .27, 1.) * .85);
        if (tipo == 9.) gl_FragColor = linearToOutputTexel(vec4(mix(uDestaque, vec3(1.), .28) * (.22 + .78 * uFita), 1.));
        if (!gl_FrontFacing && tipo != 6.) gl_FragColor = vec4(.063, .078, .122, 1.);`);
  };
  m.customProgramCacheKey = () => (longe ? 'andar-longe' : 'andar');
  return { m, ligado: proprio.uLigado, tapete: proprio.uTapete, amb };
}
