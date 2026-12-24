import { APARENCIA } from '@firma/contrato';
import type { Agente, Idioma } from '@firma/contrato';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { trilha } from './caminho.ts';
import { quadro } from './desenhos.ts';
import type { Quadro } from './desenhos.ts';
import { criarGancho } from './gancho.ts';
import type { Gancho } from './gancho.ts';
import type { Pessoa } from './gente.ts';
import { DIRECAO, sorteDe } from './plano.ts';
import { FICHAS } from './recursos.ts';
import type { FichaDaOficina } from './recursos.ts';
import { comum, malha } from './superficie.ts';
import type { Forma } from './superficie.ts';
import * as TO from './telas-oficina.ts';
import { sorte } from './vida.ts';

// A Oficina: impressora que imprime, braço de bancada, robô em montagem girando, solda, o Malote, que leva papel pelo corredor, o Gancho e o globo em cima da mesa.
// Quem quiser usar a mesa como palco encontra aqui o que precisa: ver OficinaExposta.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), suave = (t: number) => t * t * (3 - 2 * t);
/** Faixa do corredor que é do robô, em m/s, e onde ele para: balcão da recepção e portas da Direção, da primeira sala de equipe e da Reunião. */
const FAIXA = -0.8, PASSO = 0.62, VISITAS = [[-12.28, 2.35, -Math.PI / 2], [-4.71, FAIXA, Math.PI], [13.53, FAIXA, Math.PI], [4.41, FAIXA, Math.PI]] as const;

/** O que a mesa oferece a quem for usá-la de palco. Medidas no mundo, em metros. */
export interface OficinaExposta {
  centro: THREE.Vector3; tampo: number; raio: number; raioDoVidro: number;
  /** Vista sugerida, com a mesa no meio e o fundo rico atrás. */
  camera: { pos: THREE.Vector3; alvo: THREE.Vector3; fov: number };
  /** 0 respira sozinho; 1 aceso. */
  acender: (k?: number) => void;
  /** Paredes inteiras (3,1 m) enquanto a vista estiver dentro da sala. */
  paredes: (altas: boolean) => void;
  /** Esconde os globos da casa, o da mesa e o da Direção, para outro ocupar o lugar. */
  globo: (mostra: boolean) => void;
  /** Centro do globo pequeno, na mesa da Direção. */
  naDirecao: THREE.Vector3;
  aro: THREE.Mesh; halos: readonly THREE.Mesh[];
  robo: { x: number; z: number; readonly andando: boolean }; gancho: Gancho;
}
interface Pecas { corpo: THREE.Group; centro: THREE.Vector3; plano: THREE.Plane; partes: Record<string, Forma>; ficha: FichaDaOficina; material: THREE.Material; gente: ReadonlyMap<string, Pessoa>; calmo: boolean; paredes: (altas: boolean) => void }
interface Eixo { eixo: THREE.Group; p: THREE.Vector3 }
type Passo = (dt: number) => boolean;

export class Oficina {
  readonly exposta: OficinaExposta;
  #pecas: Pecas; #t = 0; #brilho = 0; #quer = 0; #camada = -1; #idioma: Idioma = 'pt'; #passos: ((dt: number) => void)[] = []; #globo: Globo; #soltar: (() => void)[] = [];
  #vidros: Quadro[];
  constructor(pecas: Pecas) {
    this.#pecas = pecas; const { corpo: g, centro: canto, plano, partes, ficha, material, gente } = pecas, { pivos, mesa } = ficha, corte = [plano];
    const pivo = (nome: string, pai: THREE.Object3D = g, base = V()): Eixo => { const [x, y, z] = pivos[nome]!, eixo = new THREE.Group(), p = V(x, z, -y); eixo.position.copy(p).sub(base); pai.add(eixo); return { eixo, p }; };
    const por = (nome: string, { eixo, p }: Eixo, m = material) => { const dentro = new THREE.Group(); dentro.position.copy(p).negate(); dentro.add(malha(partes[nome]!, m)); eixo.add(dentro); };
    const gira = pivo('gira'), bico = pivo('bico'), cama = pivo('cama'), prato = pivo('prato'), b1 = pivo('braco1'), b2 = pivo('braco2', b1.eixo, b1.p); for (const [n, e] of [['gira', gira], ['bico', bico], ['cama', cama], ['prato', prato], ['braco1', b1], ['braco2', b2]] as const) por(n, e);
    const tela = (nome: string, w: number, h: number, repete = false) => { const q = quadro(w, h, repete), m = new THREE.MeshBasicMaterial({ map: q.t, toneMapped: false, clippingPlanes: corte }), o = malha(partes[nome]!, m); g.add(o); this.#soltar.push(() => q.t.dispose()); return { q, m, o }; };
    TO.pecaNaTela(tela('t_peca', 940, 530).q.g); TO.consoleMesa(tela('t_console', 320, 240).q.g); const onda = tela('t_osc', 512, 360, true).q; TO.onda(onda.g);
    this.#vidros = ([[1100, 660], [740, 500], [620, 460], [740, 460]] as const).map(([w, h], i) => { const v = tela(`t_vidro${i}`, w, h); Object.assign(v.m, { transparent: true, depthWrite: false, side: THREE.DoubleSide }); v.o.renderOrder = 4; return v.q; });
    const luzinhas = [0, 1, 2].map((i) => { const m = new THREE.MeshBasicMaterial({ color: '#7fc4ff', toneMapped: false, clippingPlanes: corte }); g.add(malha(partes[`t_pisca${i}`]!, m)); return m; });

    // ---------- aro da mesa: respira sozinho
    const aro = malha(partes.t_aro!, new THREE.MeshBasicMaterial({ color: '#7fc4ff', toneMapped: false, clippingPlanes: corte, side: THREE.DoubleSide })), centro = V(mesa.x, 0, -mesa.y); g.add(aro);
    const luz = redondo(256, [[0, 0.05], [0.4, 0.12], [0.545, 0.95], [0.6, 0.5], [0.78, 0.12], [1, 0]], '96,170,255'), soma = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false } as const;
    const halo = (lado: number, y: number, ordem: number) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(lado, lado).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...soma, map: luz, clippingPlanes: corte })); o.position.copy(centro).setY(y); o.renderOrder = ordem; g.add(o); return o; };
    const noTampo = halo(mesa.raio * 3.36, mesa.tampo + 0.004, 3), noPiso = halo(mesa.raio * 4.3, 0.006, 1); this.#globo = new Globo(centro.clone().setY(mesa.tampo + 0.66), corte); g.add(this.#globo.g);
    const [px, py] = FICHAS.direcao.postos[0]!, naDirecao = V(DIRECAO[0] + px + 0.06, 1.01, DIRECAO[1] - py - 1.06), pequeno = this.#globo.irmao(0.13); pequeno.position.copy(naDirecao).sub(canto); g.add(pequeno); // na ponta livre da mesa do chefe, longe das telas

    // ---------- solda: faísca curta, de vez em quando, atrás de uma cortina âmbar que deixa ver o clarão
    const dobras = document.createElement('canvas'); dobras.width = 1024; dobras.height = 16; const kd = dobras.getContext('2d')!; for (let x = 0; x < 1024; x++) { const f = 0.5 + 0.5 * Math.cos((x / 1024) * Math.PI * 13), c = Math.round(110 + 145 * f); kd.fillStyle = `rgba(${c},${c},${c},${0.92 - 0.3 * f})`; kd.fillRect(x, 0, 1, 16); }
    const tecido = new THREE.CanvasTexture(dobras); tecido.colorSpace = THREE.SRGBColorSpace; const frio = new THREE.Color('#8c4a16'), quente = new THREE.Color('#ffb765'), pano = new THREE.MeshBasicMaterial({ color: frio, map: tecido, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, clippingPlanes: corte }), cortina = malha(partes.t_cortina!, pano); cortina.renderOrder = 3; g.add(cortina);
    const [fx, fy, fz] = pivos.faisca!, N = 22, fp = new Float32Array(N * 3).fill(-9), voa = Array.from({ length: N }, () => ({ p: V(), v: V(), t: 9 })), pontos = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(fp, 3)), new THREE.PointsMaterial({ ...soma, color: '#ffe2a8', size: 0.022 })), arco = new THREE.Sprite(new THREE.SpriteMaterial({ ...soma, map: luz, color: '#dff0ff' }));
    pontos.frustumCulled = pontos.visible = arco.visible = false; arco.position.set(fx, fz + 0.02, -fy); g.add(pontos, arco); let faisca = sorte(4, 9);
    this.#passos.push((dt) => {
      faisca -= dt; const acesa = faisca < 0 && Math.sin(this.#t * 91) * Math.sin(this.#t * 37) > -0.25; arco.visible = acesa; pano.color.lerp(acesa ? quente : frio, acesa ? 0.8 : Math.min(1, dt * 12)); if (acesa) arco.scale.setScalar(0.9 + 0.5 * Math.random()); if (faisca < -sorte(0.5, 1.4)) faisca = sorte(7, 18); let vivos = 0;
      voa.forEach((q, i) => { if (q.t > 0.5 && acesa && Math.random() < 0.5) { q.t = 0; q.p.set(fx, fz, -fy); q.v.set(sorte(-1, 1), sorte(0.4, 2), sorte(-1, 1)); } if (q.t < 0.5) { q.t += dt; q.v.y -= 7 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.02) { q.p.y = 0.02; q.v.set(q.v.x * 0.4, 0, q.v.z * 0.4); } vivos++; fp.set([q.p.x, q.p.y, q.p.z], i * 3); } else fp[i * 3 + 1] = -9; }); pontos.visible = vivos > 0; if (vivos) pontos.geometry.attributes.position!.needsUpdate = true;
    });

    // ---------- Malote e Gancho: material próprio, porque se mexem por luz diferente
    const solto = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    solto.onBeforeCompile = (s) => { // o tipo de superfície vem no alfa do vértice, como nas salas: 2 é madeira, 7 é luz
      s.uniforms.tCarv = comum.tCarv; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPe; varying float vTipo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPe = uv * 16. - 8.; vTipo = color.a;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPe; varying float vTipo; uniform sampler2D tCarv;').replace('#include <map_fragment>', 'if (floor(vTipo * 16. + .5) == 2.) diffuseColor.rgb *= texture2D(tCarv, vPe).rgb;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 1.; if (floor(vTipo * 16. + .5) == 7.) gl_FragColor.rgb = vColor.rgb;');
    };
    const macia = (f: Forma): Forma => ({ g: toCreasedNormals(f.g, 0.6), matriz: f.matriz }), robo = pivo('robo'), rumoCasa = -Math.PI / 2, casa = robo.p.clone().add(canto);
    const parte = (f: Forma, m: THREE.Material) => { const fora = new THREE.Group(), dentro = new THREE.Group(); fora.rotation.y = -rumoCasa; dentro.position.copy(robo.p).negate(); dentro.add(malha(f, m)); fora.add(dentro); robo.eixo.add(fora); return fora; }; // o modelo sai virado para a sala; aqui a frente vira +z
    parte(macia(partes.robo!), solto); const papel = parte(macia(partes.robo_papel!), solto), olhos = parte(partes.t_olhos!, new THREE.MeshBasicMaterial({ color: '#7fc4ff', toneMapped: false })); papel.visible = false;
    const sombra = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: redondo(64, [[0.05, 0.6], [1, 0]], '12,12,18'), transparent: true, depthWrite: false, toneMapped: false })); sombra.position.y = -0.012; robo.eixo.add(sombra); robo.eixo.rotation.y = rumoCasa;
    let fila: Passo[] = [], pausa = sorte(12, 30), v = 0, travado = 0; const R = { x: casa.x, z: casa.z, rumo: rumoCasa, get andando() { return fila.length > 0; } };
    const andar = (rota: (readonly [number, number])[]): Passo => { const c = trilha(rota); let d = 0, i = 1; return (dt) => {
      const sx = Math.sin(R.rumo), sz = Math.cos(R.rumo), perto = [...gente.values()].some((p) => { const dx = p.g.position.x - R.x, dz = p.g.position.z - R.z, l = Math.hypot(dx, dz); return p.g.visible && l < 0.95 && (dx * sx + dz * sz) / (l || 1) > 0.35; }); // alguém na frente: espera
      travado = perto ? travado + dt : 0; const falta = c.total - d, alvo = perto && travado < 6 ? 0 : Math.min(PASSO, 0.1 + falta * 1.1); v += (alvo - v) * (1 - Math.exp(-dt * (alvo < v ? 9 : 3))); d = Math.min(c.total, d + v * dt);
      while (i < c.s.length - 1 && c.soma[i]! < d) i++; const a = c.s[i - 1]!, b = c.s[i]!, k = (d - c.soma[i - 1]!) / (c.soma[i]! - c.soma[i - 1]! || 1); R.x = a[0] + (b[0] - a[0]) * k; R.z = a[1] + (b[1] - a[1]) * k; const para = Math.atan2(b[0] - a[0], b[1] - a[1]); R.rumo += Math.atan2(Math.sin(para - R.rumo), Math.cos(para - R.rumo)) * (1 - Math.exp(-dt * 5)); return falta < 0.015;
    }; };
    const virar = (para: number): Passo => (dt) => { const e = Math.atan2(Math.sin(para - R.rumo), Math.cos(para - R.rumo)); v = 0; R.rumo += Math.sign(e) * Math.min(Math.abs(e), dt * 2.2); return Math.abs(e) < 0.02; }, esperar = (s: number): Passo => (dt) => (s -= dt) <= 0, faz = (f: () => void): Passo => () => { f(); return true; };
    const sair = () => { // leva um papel, para, entrega e volta para a base
      const portaX = canto.x + 3.05, [x, z, chega] = VISITAS[Math.floor(Math.random() * VISITAS.length)]!, ida: (readonly [number, number])[] = [[casa.x, casa.z], [portaX, canto.z - 1.66], [portaX, FAIXA], [x, FAIXA], ...(z === FAIXA ? [] : [[x, z] as const])], volta = [...ida].reverse(), rumo = (r: typeof ida) => Math.atan2(r[1]![0] - r[0]![0], r[1]![1] - r[0]![1]);
      papel.visible = true; fila = [virar(rumo(ida)), andar(ida), virar(chega), esperar(2.2), faz(() => { papel.visible = false; }), esperar(1.6), virar(rumo(volta)), andar(volta), virar(rumoCasa)]; pausa = sorte(45, 100);
    };
    const gancho = criarGancho({ g, partes: Object.fromEntries(['carro', 'ombro', 'braco', 'antebraco', 'mao', 'dedo', 'chave'].map((n) => [`robo_${n}`, macia(partes[`robo_${n}`]!)])), corpo: solto, pivos, gente, robo: R, canto });

    this.#passos.push((dt) => {
      const t = this.#t; this.#brilho += (this.#quer - this.#brilho) * (1 - Math.exp(-dt * 4)); const f = 0.62 + 0.16 * (0.5 + 0.5 * Math.sin(t * 0.9)) + 0.5 * this.#brilho; (aro.material as THREE.MeshBasicMaterial).color.set('#7fc4ff').multiplyScalar(Math.min(1.25, f + 0.25)); noTampo.material.opacity = Math.min(1, 0.34 * f + 0.45 * this.#brilho); noPiso.material.opacity = Math.min(1, 0.2 * f + 0.3 * this.#brilho);
      gira.eixo.rotation.y += dt * 0.16; prato.eixo.rotation.y += dt * 0.5; onda.t.offset.x = (t * 0.22) % 1; bico.eixo.position.z = bico.p.z + 0.062 * Math.sin(t * 2.7); cama.eixo.position.x = cama.p.x + 0.052 * Math.sin(((t * 0.13) % 1) * Math.PI * 2) + 0.004 * Math.sin(t * 9);
      luzinhas.forEach((m, i) => m.color.set('#7fc4ff').multiplyScalar(0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * (0.9 + i * 0.37) + i * 2.1)) ** 2)); const n = Math.floor(((t * 0.02) % 1) * 22); if (n !== this.#camada) { this.#camada = n; this.#impressao(); }
      const a = t * 0.21, respira = (x: number) => Math.sin(x) * (1 - 0.35 * Math.cos(x) ** 2); b1.eixo.rotation.y = 0.42 * respira(a); b2.eixo.rotation.x = 0.16 * respira(a * 1.7 + 1);
      if (fila[0]) { if (fila[0](dt)) fila.shift(); } else if ((pausa -= dt) <= 0) sair();
      robo.eixo.position.set(R.x - canto.x, robo.p.y - 0.021 * suave(Math.min(1, Math.hypot(R.x - casa.x, R.z - casa.z) / 0.4)), R.z - canto.z); robo.eixo.rotation.y = R.rumo; olhos.visible = !(t % 4.3 < 0.13 || t % 11 < 0.1); gancho.passo(dt); gancho.mostrar(plano.constant > 2.2); robo.eixo.visible = plano.constant > 0.6; this.#globo.passo(dt);
    });
    this.exposta = {
      centro: V(canto.x + mesa.x, mesa.tampo, canto.z - mesa.y), tampo: mesa.tampo, raio: mesa.raio, raioDoVidro: mesa.vidro, camera: { pos: V(canto.x + 3.75, 1.78, canto.z + 3.55), alvo: V(canto.x + mesa.x - 0.25, 1.12, canto.z - mesa.y - 0.35), fov: 44 },
      acender: (k = 1) => { this.#quer = k; if (pecas.calmo) { this.#brilho = k; this.passo(0); } }, paredes: pecas.paredes, globo: (mostra) => { this.#globo.g.visible = pequeno.visible = mostra; }, naDirecao, aro, halos: [noTampo, noPiso], robo: R, gancho,
    };
    this.passo(0);
  }
  #impressao(): void { const v = this.#vidros[2]!; TO.impressao(v.g, this.#camada / 22 + 0.01, this.#idioma); v.t.needsUpdate = true; }
  /** Quem está trabalhando acende uma janela do globo e aparece na tela "Agora". */
  mostrar(agentes: Agente[], idioma: Idioma): void {
    const [a, b, , d] = this.#vidros; if (this.#idioma !== idioma || !a!.marca) { this.#idioma = idioma; TO.malote(a!.g); TO.peca(b!.g, idioma); a!.marca = idioma; a!.t.needsUpdate = b!.t.needsUpdate = true; this.#impressao(); }
    TO.agora(d!.g, agentes, idioma); d!.t.needsUpdate = true; this.#globo.acender(agentes);
  }
  passo(dt: number): void { this.#t += dt; for (const f of this.#passos) f(dt); }
  destruir(): void { for (const f of this.#soltar) f(); this.#pecas.corpo.clear(); }
}

function redondo(lado: number, paradas: readonly (readonly [number, number])[], cor: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'), m = lado / 2; c.width = c.height = lado; const k = c.getContext('2d')!, d = k.createRadialGradient(m, m, 0, m, m, m); for (const [p, a] of paradas) d.addColorStop(p, `rgba(${cor},${a})`); k.fillStyle = d; k.fillRect(0, 0, lado, lado); return new THREE.CanvasTexture(c);
}

/** Globo de luz em cima da mesa: 50 janelas, uma acesa por agente trabalhando; âmbar para quem precisa de você. */
class Globo {
  readonly g = new THREE.Group();
  #janelas: THREE.InstancedMesh; #n: number; #gira = new THREE.Group(); #irmao: THREE.Group | null = null;
  constructor(onde: THREE.Vector3, corte: THREE.Plane[]) {
    const R = 0.34, faixas = [[-50, 8], [-25, 11], [0, 12], [25, 11], [50, 8]] as const; this.#n = faixas.reduce((s, [, n]) => s + n, 0); this.g.position.copy(onde);
    this.#janelas = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.138, 0.118), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, clippingPlanes: corte }), this.#n); const o = new THREE.Object3D(); let i = 0;
    for (const [lat, n] of faixas) for (let j = 0; j < n; j++) { const a = (lat * Math.PI) / 180, b = ((j + (lat % 50 ? 0.5 : 0)) / n) * Math.PI * 2; o.position.set(Math.cos(a) * Math.sin(b) * R, Math.sin(a) * R, Math.cos(a) * Math.cos(b) * R); o.lookAt(o.position.clone().multiplyScalar(2)); o.updateMatrix(); this.#janelas.setMatrixAt(i, o.matrix); this.#janelas.setColorAt(i++, new THREE.Color('#17357c')); }
    const fio = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(R * 1.05, 18, 10)), new THREE.LineBasicMaterial({ color: '#9fd0ff', transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, clippingPlanes: corte }));
    const anel = new THREE.Mesh(new THREE.TorusGeometry(R * 1.3, 0.004, 6, 72).rotateX(Math.PI / 2 - 0.22), new THREE.MeshBasicMaterial({ color: '#8fc7ff', transparent: true, opacity: 0.7, toneMapped: false, clippingPlanes: corte })); this.#janelas.renderOrder = fio.renderOrder = 4; this.#gira.add(this.#janelas, fio, anel); this.g.add(this.#gira);
  }
  /** O mesmo globo, menor, flutuando sobre um disco baixo: divide a forma, o material e as janelas acesas. */
  irmao(raio: number): THREE.Group {
    const fora = new THREE.Group(), dentro = (this.#irmao = new THREE.Group()), { geometry, material, count, instanceMatrix, instanceColor } = this.#janelas, janelas = new THREE.InstancedMesh(geometry, material, count); janelas.instanceMatrix = instanceMatrix; janelas.instanceColor = instanceColor; janelas.renderOrder = 4; dentro.add(janelas, ...this.#gira.children.slice(1).map((o) => o.clone())); dentro.scale.setScalar(raio / 0.34);
    const disco = new THREE.CylinderGeometry(0.1, 0.112, 0.024, 40), p = disco.attributes.position!, n = disco.attributes.normal!, cor = new THREE.Color(), cores = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) cor.set(n.getY(i) < 0.5 ? '#141c30' : Math.hypot(p.getX(i), p.getZ(i)) < 0.05 ? '#b9dcff' : '#24477f').toArray(cores, i * 3); // aceso no meio, escuro na borda
    const base = new THREE.Mesh(disco.setAttribute('color', new THREE.BufferAttribute(cores, 3)), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, clippingPlanes: (material as THREE.Material).clippingPlanes })); base.position.y = 0.762 - 1.01; fora.add(dentro, base); return fora;
  }
  acender(agentes: Agente[]): void {
    const cores = new Map<number, string>(); for (const a of agentes) { const { luz } = APARENCIA[a.estado]; if (luz !== 'acesa' && luz !== 'chamando') continue; let n = sorteDe(a.id) % this.#n; while (cores.has(n) && cores.size < this.#n) n = (n + 1) % this.#n; cores.set(n, luz === 'chamando' ? '#f2a31b' : '#ffd86b'); }
    const c = new THREE.Color(); for (let i = 0; i < this.#n; i++) this.#janelas.setColorAt(i, c.set(cores.get(i) ?? '#17357c')); this.#janelas.instanceColor!.needsUpdate = true;
  }
  passo(dt: number): void { this.#gira.rotation.y += dt * 0.22; if (this.#irmao) this.#irmao.rotation.y = this.#gira.rotation.y; }
}
