import type { Agente, EstadoEscritorio, Idioma } from '@firma/contrato';
import * as THREE from 'three';
import type { OficinaExposta } from '../motor/oficina.ts';
import { OFICINA } from '../motor/plano.ts';
import { FICHAS } from '../motor/recursos.ts';
import { COR, Tracos, U, apagar, breu, feixe, letreiros, placas, pontos, prende, suave, veu } from './luz.ts';
import type { Cor, Letreiro, Malha, P3, Placa, Poeira, Ponto } from './luz.ts';
import type { Malote } from './malote.ts';
import { COR_DO_TOM, Nucleo } from './nucleo.ts';
import { Folha, fonte, largura } from './papel.ts';
import type { Etiqueta, Tom } from './papel.ts';
import type { Pessoa } from './pessoa.ts';
import { arestas, salasDeLuz, tomDe } from './planta.ts';
import type { SalaDeLuz } from './planta.ts';
import { TEXTOS_DE_LUZ } from './textos.ts';
import type { Toque, VistaDaCentral } from './tipos.ts';
import { atualizarVista, montarVista } from './vistas.ts';

const { PI, sin, cos, min, max } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export interface DadosDaCentral { estado: EstadoEscritorio; idioma: Idioma; agora: number }
/** Um cartão de vidro. Medidas em pixels de tela; `d` é a distância da câmera, em metros. */
export interface Cartao extends Etiqueta { x?: number; y?: number; d: number; /** Posição pronta, no espaço do pai. */ p?: P3; ry?: number; ordem?: number; cor?: Cor; quina?: boolean; abre?: Toque | null }
interface Alvo { abre: Toque; l: P3; pai: THREE.Object3D; w: number; h: number; dy: number }
/** O que está aberto no holograma: um grupo com as suas peças, o giro e o que se pode clicar. */
export interface Vista {
  dados: VistaDaCentral; g: THREE.Group; luzes: { u: Record<string, THREE.IUniform>; forca: number }[]; alvos: Alvo[]; monta: number; alvo: 0 | 1;
  /** Gira com o dedo. */ gira: THREE.Group | null; rot: { x: number; y: number; vx: number; vy: number }; lim: { x: readonly [number, number]; y: readonly [number, number] } | null; /** Para em ângulos certos, como um carrossel. */ passo: number; /** Giro pedido por uma aba. */ vai: number | null; /** Solta, volta para a frente. */ volta: boolean; balanco: number;
  /** Nasce no meio da mesa e cresce até aqui. */ dono: { o: THREE.Group; p: THREE.Vector3; e: number; x: number } | null;
  pessoa: Pessoa | null; malote: Malote | null; nomes: Malha | null; pisos: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]; espera: number; cartao: THREE.Group | null; /** Move o traço da aba à vista. */ aba: ((giro: number) => void) | null; /** Palco.quem de quando foi montada. */ quem: string; segura: boolean; morta: boolean;
}
export interface QuadroDoPalco { aberta: boolean; /** Quanto a sala já escureceu. */ luz: number; cresce: number; pulso: number; calmo: boolean; camera: THREE.PerspectiveCamera; altura: number; comSala: boolean }

export class Palco {
  readonly cena = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(44, 1, 1.1, 320);
  readonly pose = { pos: V(), alvo: V(), fov: 44, q: new THREE.Quaternion() };
  /** O que se arruma em pixels diante da câmera, e o que fica pousado na mesa. */
  readonly raiz = new THREE.Group(); readonly mesa = new THREE.Group();
  W = 1; H = 1; k = 1; retrato = false; incl = 0; dados!: DadosDaCentral; vista: Vista | null = null; /** Muda quando alguém entra, sai, troca de lugar ou de luz. */ quem = ''; oficina: OficinaExposta | null = null;
  #nucleo = new Nucleo(); #veu = veu(); #breu = breu(); #saindo: Vista[] = []; #eixo = { x: V(1), y: V(), z: V(), m: V() }; #base = { p: V(), r: 0.795 };
  #casa = { p: V(), e: 1 }; #onde = V(); #tam = 1; #preso = 0; #solto = 1; #mouse = { x: 0, y: 0, mx: 0, my: 0 }; #marca = '';
  #feixe = feixe(0.79, 1.02, 1.5); #regua: Malha; #poeira: Poeira; #relevo = new THREE.Group(); #tampo: Malha; #planta: Malha | null = null; #gente: Poeira | null = null; #conta: Malha | null = null; #contaNome: Malha | null = null;

  constructor() {
    const regua = new Tracos(), graos: Ponto[] = [], tampo = new Tracos(); let s = 7; const acaso = () => (s = (s * 16807) % 2147483647) / 2147483647;
    regua.arco([0, 0.006, 0], 0.775, { n: 96, cor: 'claro', brilho: 0.55, corre: 0.4 }); for (let i = 0; i < 96; i++) { const t = (i / 96) * PI * 2, l = i % 8 ? 0.018 : 0.045; regua.seg([cos(t) * 0.77, 0.006, sin(t) * 0.77], [cos(t) * (0.77 - l), 0.006, sin(t) * (0.77 - l)], { brilho: i % 8 ? 0.5 : 0.9, cor: i % 8 ? 'azul' : 'claro', ordem: 0.2 }); }
    for (let i = 0; i < 170; i++) { const a = acaso() * PI * 2, r = 0.3 + acaso() * 2.9; graos.push([cos(a) * r, -0.3 + acaso() * 2.3, sin(a) * r, acaso() > 0.9 ? 'acesa' : 'claro', 0.25 + acaso() * 0.55, 0.006 + acaso() * 0.012]); }
    for (const [y, r] of [[0, 0.88], [-0.05, 0.88], [-0.05, 0.62], [-0.6, 0.62], [-0.66, 0.66]] as const) tampo.arco([0, y, 0], r, { n: 72, cor: 'claro', brilho: 0.5 }); for (let i = 0; i < 32; i++) { const t = (i / 32) * PI * 2; tampo.seg([cos(t) * 0.62, -0.05, sin(t) * 0.62], [cos(t) * 0.62, -0.6, sin(t) * 0.62], { brilho: 0.35 }); }
    this.#regua = regua.malha({ larg: 1.1, ref: 4.5 }); this.#poeira = pontos(graos, { deriva: 0.14 }); this.#tampo = tampo.malha({ larg: 1, ref: 4.5, prof: 0.5 }); // a mesa em linhas só aparece onde não há sala
    this.mesa.add(this.#feixe, this.#regua, this.#poeira, this.#tampo, this.#relevo); this.cena.add(this.#veu, this.#breu, this.raiz, this.mesa, this.#nucleo.g);
  }
  // ---------- medidas
  /** Quantos metros vale um pixel, a essa distância. */
  upp(d: number): number { return (2 * d * Math.tan((this.pose.fov * PI) / 360)) / this.H; }
  /** Pixels a partir do centro viram uma posição diante da câmera. */
  em(x: number, y: number, d: number): P3 { return [x * this.upp(d), y * this.upp(d), -d]; }
  /** Metros a partir do meio do vidro: x para a direita, y para cima, z para quem olha. */
  sobre(x: number, y: number, z = 0): THREE.Vector3 { const { m, x: a, y: b, z: c } = this.#eixo; return m.clone().addScaledVector(a, x).addScaledVector(b, y).addScaledVector(c, z); }
  /** Altura na tela, em pixels a partir do centro, de um ponto desses. */
  alturaDe(p: THREE.Vector3): number { return p.y / -p.z / this.upp(1); }
  get longe(): number { return -this.#eixo.m.z; }
  salas(): SalaDeLuz[] { return salasDeLuz(Object.values(this.dados.estado.agentes).flatMap((a) => (a.sala === null ? [] : [a.sala]))); }
  agentes(): Agente[] { return Object.values(this.dados.estado.agentes); }

  medir(w: number, h: number): void {
    this.W = w; this.H = h; this.retrato = w / h < 0.9; this.k = this.retrato ? prende(min(w / 390, h / 700), 0.8, 1.5) : prende(min(h / 860, w / 1240), 0.6, 1.3);
    const { pose, retrato } = this, o = this.oficina, { mesa } = FICHAS.oficina, [X, Z] = OFICINA, c = o?.centro ?? V(X + mesa.x, mesa.tampo, Z - mesa.y); // sem a Oficina de pé, a conta da mesa é a mesma
    pose.pos.copy(o?.camera.pos ?? V(X + 3.75, 1.78, Z + 3.55)); pose.alvo.copy(o?.camera.alvo ?? V(c.x - 0.25, 1.12, c.z - 0.35)); pose.fov = o?.camera.fov ?? 44; if (retrato) { pose.fov = 62; pose.alvo.set(c.x, c.y - 0.06, c.z); } this.#base.p.copy(c); this.#base.r = o?.raioDoVidro ?? mesa.vidro;
    const olho = new THREE.PerspectiveCamera(); olho.position.copy(pose.pos); olho.lookAt(pose.alvo); pose.q.copy(olho.quaternion); this.raiz.position.copy(pose.pos); this.raiz.quaternion.copy(pose.q); this.raiz.updateMatrixWorld(true); this.mesa.position.copy(c); this.mesa.scale.setScalar(this.#base.r / 0.795);
    const e = this.#eixo; e.m.copy(this.raiz.worldToLocal(c.clone())); e.y.set(0, 1, 0).applyQuaternion(pose.q.clone().invert()); e.z.crossVectors(e.x, e.y).normalize(); this.incl = Math.atan2(e.y.z, e.y.y);
    if (!this.dados) return; this.#marca = ''; this.atualizar(this.dados); if (this.vista) this.mostrar(this.vista.dados, true); else this.#arrumar(true);
  }
  /** Sozinho, o globo sobe da mesa; com algo aberto, recolhe para o canto e continua vivo. */
  #arrumar(ja: boolean): void {
    const { k, retrato, W, H } = this, livre = !this.vista || this.vista.dados.tipo === 'repouso', d = 4.2, R = (retrato ? 30 : 40) * k, x = W / 2 - (retrato ? 58 : 96) * k, y = H / 2 - (retrato ? 52 * k : W < 1200 ? max(84 * k, 92 + R) : 84 * k); // na tela estreita, o aviso do topo chega até o canto
    this.#casa.p.copy(livre ? this.sobre(0, retrato ? 0.84 : 1) : V(...this.em(x, y, d))); this.raiz.localToWorld(this.#casa.p); this.#casa.e = livre ? (retrato ? 0.43 : 0.52) : R * this.upp(d); if (ja) { this.#onde.copy(this.#casa.p); this.#tam = this.#casa.e; this.#preso = livre ? 0 : 1; this.#solto = livre ? 1 : 0; }
  }

  // ---------- a mesa: planta em relevo com um ponto por agente, e o anel que conta quem está em quê
  atualizar(dados: DadosDaCentral): void {
    this.dados = dados; const { estado, idioma, agora } = dados; this.quem = JSON.stringify([idioma, this.agentes().map((a) => [a.id, a.titulo, a.sala, a.mesa, tomDe(a.estado)])]); const marca = JSON.stringify([idioma, Math.floor(agora / 60_000), estado.saidas.length, this.agentes().map((a) => [a.id, a.sala, a.mesa, tomDe(a.estado), a.departamento, a.batidas.length])]); if (marca === this.#marca) return; this.#marca = marca;
    this.#nucleo.montar(this.agentes()); this.#nucleo.aneis(estado, idioma, agora, !this.retrato && (this.W >= 1300 || this.W < 960)); this.#porNaMesa();
  }
  #porNaMesa(): void {
    for (const o of [this.#planta, this.#gente, this.#conta, this.#contaNome]) if (o) { o.removeFromParent(); apagar(o); }
    const salas = this.salas(), [x0, x1, z0, z1] = limites(salas), e = 1.42 / Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, f = ([x, y, z]: P3): P3 => [(x - cx) * e, 0.014 + y * 0.5 * e, (z - cz) * e], t = new Tracos(), pts: Ponto[] = [], agentes = this.agentes();
    for (const s of salas) { const viva = agentes.some((a) => a.sala !== null && a.sala === s.numero && tomDe(a.estado) !== 'quieta'), [X, Z] = s.centro; for (const [p, q] of arestas(s.caixas, 1.9)) t.seg(f([p[0] + X, p[1], p[2] + Z]), f([q[0] + X, q[1], q[2] + Z]), { cor: viva ? 'claro' : 'azul', brilho: viva ? 0.55 : 0.34, ordem: Math.hypot(X - cx, Z - cz) / 60 }); }
    for (const p of salas.flatMap((s) => s.postos)) { const a = agentes.find((x) => x.sala === p.sala && x.mesa === p.mesa); if (!a) continue; const tom = tomDe(a.estado); pts.push([...f([p.x, 4.8, p.z]), COR_DO_TOM[tom], tom === 'quieta' ? 1 : 2.2, tom === 'quieta' ? 0.028 : 0.06]); }
    this.#planta = t.malha({ larg: 0.8, ref: 4.5, prof: 0.3 }); this.#gente = pontos(pts.length ? pts : [[0, -9, 0, 'azul', 0, 0.01]]); this.#relevo.add(this.#planta, this.#gente);
    const c = new Tracos(), folha = new Folha(1024, 256), nomes: Letreiro[] = [], T = TEXTOS_DE_LUZ[this.dados.idioma], quantos = (tom: Tom) => (tom === 'saiu' ? this.dados.estado.saidas.filter((s) => s.motivo === 'terminou').length : agentes.filter((a) => tomDe(a.estado) === tom).length);
    const grupos = (['acesa', 'chama', 'saiu', 'quieta'] as const).map((tom) => ({ tom, n: quantos(tom) })).filter((g) => g.n > 0), N = grupos.reduce((s, g) => s + g.n, 0) || 1, vao = grupos.length > 1 ? 0.05 : 0, frente = Math.atan2(this.pose.pos.z - this.#base.p.z, this.pose.pos.x - this.#base.p.x), passo = (PI * 2 - grupos.length * vao) / N; let a = frente - ((grupos[0]?.n ?? 0) * passo) / 2;
    for (const { tom, n } of grupos) {
      for (let i = 0; i < n; i++) c.arco([0, 0.05, 0], 1, { de: a + (i + 0.1) * passo, ate: a + (i + 0.9) * passo, n: max(3, Math.round(passo * 14)), cor: tom === 'quieta' ? 'azul' : COR_DO_TOM[tom], brilho: tom === 'quieta' ? 0.8 : 1.1, grosso: 2.6, ordem: 0.3 });
      const meio = a + (n * passo) / 2, texto = T[tom](n), w = largura(texto, 700, 15) + 18, etiqueta: Etiqueta = { w, h: 26, pinta(x) { const forte = tom === 'acesa' || tom === 'chama'; x.fillStyle = forte ? COR[tom] : '#0b1a55e6'; x.beginPath(); x.roundRect(0, 0, w, 26, 4); x.fill(); fonte(x, 700, 15, forte ? '#14214f' : '#fff').fillText(texto, 9, 18.5); } }; a += n * passo + vao;
      nomes.push({ ...etiqueta, uv: folha.reserva(etiqueta), p: [cos(meio) * 1.06, 0.05, sin(meio) * 1.06], dy: -13, dx: this.retrato ? 0 : 46 * -Math.sign(Math.round(3 * sin(frente - meio))), ordem: 0.5 });
    }
    this.#conta = c.malha({ larg: 1.15, ref: 4.5, prof: 0.35 }); this.#contaNome = letreiros(nomes, folha.textura()); this.mesa.add(this.#conta, this.#contaNome);
  }

  // ---------- peças comuns às vistas
  por<T extends THREE.Object3D>(v: Vista, o: T, pai: THREE.Object3D = v.g): T { pai.add(o); const u = (o as unknown as Partial<Malha>).material?.uniforms; if (u?.uMonta && u.uForca) v.luzes.push({ u, forca: u.uForca.value as number }); return o; }
  /** O grupo que nasce no meio da mesa, em pé, e gira com o dedo. */
  nascer(v: Vista, onde: THREE.Vector3, escala: number, inclina = 0): THREE.Group {
    const o = new THREE.Group(), gira = new THREE.Group(); o.position.copy(onde); o.scale.setScalar(escala); o.rotation.x = this.incl + inclina; o.add(gira); v.g.add(o); v.gira = gira; v.dono = { o, p: onde, e: escala, x: o.rotation.x }; return gira;
  }
  cartoes(v: Vista, lista: readonly Cartao[], pai: THREE.Object3D = v.g, folha = new Folha()): void {
    const t = new Tracos(), giro = new THREE.Euler(), feitas = lista.map((c): Placa => {
      const u = this.upp(c.d), p = c.p ?? this.em(c.x ?? 0, c.y ?? 0, c.d), w = c.w * u, h = c.h * u; giro.set(0, c.ry ?? 0, 0);
      if (c.quina !== false) { const l = min(14 * u, h * 0.3), op = { cor: c.cor ?? ('claro' as const), brilho: 0.95, ordem: (c.ordem ?? 0) + 0.1 }, f = (a: number, b: number): P3 => { const x = V(a, b, 0).applyEuler(giro); return [p[0] + x.x, p[1] + x.y, p[2] + x.z]; }; for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) t.seg(f((sx * w) / 2, (sy * h) / 2), f(sx * (w / 2 - l), (sy * h) / 2), op).seg(f((sx * w) / 2, (sy * h) / 2), f((sx * w) / 2, sy * (h / 2 - l)), op); }
      if (c.abre) v.alvos.push({ abre: c.abre, l: p, pai, w: c.w, h: c.h, dy: 0 }); return { p, w, h, ry: c.ry ?? 0, ordem: c.ordem ?? 0, uv: folha.reserva(c) };
    });
    pai.updateWorldMatrix(true, false); this.por(v, placas(feitas, folha.textura(), pai.worldToLocal(this.#base.p.clone()).toArray()), pai); if (t.a.length) this.por(v, t.malha({ larg: 1.3, fundo: false }), pai);
  }

  // ---------- trocar de vista
  mostrar(dados: VistaDaCentral, ja = false): void {
    const antes = this.vista; if (antes && !ja && antes.dados.tipo === dados.tipo && atualizarVista(this, antes, dados)) { antes.dados = dados; return; }
    const mesma = antes !== null && chaveDe(antes.dados) === chaveDe(dados); if (antes) { antes.alvo = 0; if (ja || mesma) this.#enterrar(antes); else this.#saindo.push(antes); }
    const v: Vista = { dados, g: new THREE.Group(), luzes: [], alvos: [], monta: 0, alvo: 1, gira: null, rot: { x: 0, y: 0, vx: 0, vy: 0 }, lim: null, passo: 0, vai: null, volta: false, balanco: 0, dono: null, pessoa: null, malote: null, nomes: null, pisos: [], espera: 0, cartao: null, aba: null, quem: this.quem, segura: false, morta: false };
    this.raiz.add(v.g); this.vista = v; montarVista(this, v, dados); if (mesma) { v.rot = antes.rot; v.segura = antes.segura; } if (ja || mesma) v.monta = 1; this.#arrumar(ja);
  }
  #enterrar(v: Vista): void { v.morta = true; v.g.removeFromParent(); apagar(v.g); }

  #animar(v: Vista, t: number, dt: number, calmo: boolean): void {
    v.monta = calmo ? v.alvo : v.alvo > v.monta ? min(1, v.monta + dt / 0.85) : v.alvo < v.monta ? max(0, v.monta - dt / 0.26) : v.monta;
    if (v.dono) { const m = prende(v.monta * 1.08), s = v.alvo ? 1 - (1 - m) ** 3 : m * m; v.dono.o.position.lerpVectors(this.#eixo.m, v.dono.p, s); v.dono.o.scale.setScalar(v.dono.e * (0.02 + 0.98 * s)); }
    for (const { u, forca } of v.luzes) { u.uMonta!.value = v.alvo ? v.monta : 1; u.uForca!.value = forca * (v.alvo ? 1 : v.monta); } for (const p of v.pisos) p.material.opacity = suave(v.monta) * ((p.material.userData.teto as number | undefined) ?? 1);
    if (v.gira) {
      const r = v.rot; if (!v.segura) {
        r.y += r.vy * dt; r.x += r.vx * dt; const f = Math.exp(-dt * 3); r.vy *= f; r.vx *= f; if (v.vai !== null) { r.y += (v.vai - r.y) * (calmo ? 1 : 1 - Math.exp(-dt * 9)); if (Math.abs(v.vai - r.y) < 0.01) v.vai = null; } else if (v.passo && v.lim) { const a = prende(Math.round((r.y + r.vy * 0.2) / v.passo) * v.passo, ...v.lim.y); r.y += (a - r.y) * (calmo ? 1 : 1 - Math.exp(-dt * 9)); }
        if (v.volta) { const q = calmo ? 1 : 1 - Math.exp(-dt * 1.6); r.y -= r.y * q; r.x -= r.x * q; }
      }
      r.x = prende(r.x, ...(v.lim?.x ?? ([-0.5, 0.7] as const))); if (v.lim) r.y = prende(r.y, ...v.lim.y); v.aba?.(r.y); v.gira.rotation.y = r.y + (calmo ? 0 : sin(t * 0.35) * v.balanco); if (v.dono) v.dono.o.rotation.x = v.dono.x + r.x; else v.gira.rotation.x = r.x;
    }
    if (v.malote) { const m = v.malote; if (v.alvo && v.monta >= 1 && (calmo || (v.espera -= dt) <= 0) && v.dados.tipo === 'malote') m.quer = v.dados.montado ? 0 : 1; if (calmo) m.aberto = m.quer; m.forca = v.alvo ? 1 : v.monta; m.quadro(calmo ? 0 : t, calmo ? 0 : dt, this.longe); if (v.nomes) v.nomes.material.uniforms.uMonta!.value = prende(m.aberto * 2.2 - 1.2) * m.forca; }
    v.pessoa?.quadro(calmo ? 0 : dt, calmo ? 1 : t, v.alvo ? (calmo ? 1 : dt / 0.8) : v.monta - 1);
  }

  /** Devolve o desvio da câmera que dá a profundidade. */
  quadro(t: number, dt: number, { aberta, luz, cresce, pulso, calmo, camera, altura, comSala }: QuadroDoPalco): THREE.Vector3 {
    U.uTempo.value = calmo ? 3 : t; const vai = calmo ? 1 : 1 - Math.exp(-dt * 6), livre = !this.vista || this.vista.dados.tipo === 'repouso' || !aberta, pequeno = this.#base.p.clone().setY(this.#base.p.y + 0.66), m = this.#mouse;
    this.#onde.lerp(this.#casa.p, vai); this.#tam += (this.#casa.e - this.#tam) * vai; this.#preso += ((livre ? 0 : 1) - this.#preso) * vai; this.#solto += ((livre ? 1 : 0) - this.#solto) * vai; if (!calmo) { m.x += (m.mx - m.x) * min(1, dt * 3); m.y += (m.my - m.y) * min(1, dt * 3); }
    const foge = 1 - 0.6 * this.#preso, desvio = V(m.x * 0.24 * foge, -m.y * 0.11 * foge, 0).applyQuaternion(this.pose.q), n = this.#nucleo.g, e = 0.34 + (this.#tam - 0.34) * cresce;
    n.position.lerpVectors(pequeno, this.#onde, cresce).addScaledVector(desvio, this.#preso * cresce); n.scale.setScalar(e); n.quaternion.identity().slerp(this.pose.q, cresce); this.#nucleo.quadro(calmo ? 3 : t, dt, { cresce, solto: this.#solto, px: (e / (2 * n.position.distanceTo(camera.position) * Math.tan((camera.fov * PI) / 360))) * altura, pulso, camera, calmo });
    if (this.vista) { this.vista.alvo = aberta ? 1 : 0; if (!aberta || cresce > 0.3 || calmo || this.vista.monta > 0) this.#animar(this.vista, t, dt, calmo); } this.#saindo = this.#saindo.filter((v) => { this.#animar(v, t, dt, calmo); if (v.monta > 0) return true; this.#enterrar(v); return false; });
    const u = (o: Malha | Poeira) => o.material.uniforms, montado = this.#nucleo.montado, so = cresce * this.#solto, chao = this.vista?.dados.tipo === 'predio' ? 0 : this.vista?.dados.tipo === 'malote' ? 0.1 : 0.28, relevo = chao + (1 - chao) * this.#solto;
    this.#tampo.visible = !comSala; u(this.#tampo).uMonta!.value = cresce; u(this.#feixe).uMonta!.value = montado * cresce; u(this.#feixe).uForca!.value = (0.58 + pulso * 0.2) * (0.45 + 0.55 * this.#solto); u(this.#regua).uMonta!.value = u(this.#poeira).uMonta!.value = cresce; if (!calmo) this.#relevo.rotation.y = t * 0.07;
    if (this.#planta && this.#gente) for (const o of [this.#planta, this.#gente]) { u(o).uMonta!.value = cresce; u(o).uForca!.value = relevo; } if (this.#conta && this.#contaNome) { this.#conta.visible = this.#contaNome.visible = so > 0.02; u(this.#conta).uMonta!.value = so; u(this.#contaNome).uMonta!.value = prende(so * 4 - 3); }
    this.#veu.visible = comSala; u(this.#veu).uK!.value = u(this.#breu).uK!.value = luz; return desvio;
  }

  // ---------- dedo e mouse
  /** O que está debaixo do ponteiro. x e y em pixels da tela inteira. */
  alvoEm(x: number, y: number, larg: number, alt: number): Toque | null {
    const p = V(), tela = (o: THREE.Vector3): [number, number, number] => { p.copy(o).project(this.camera); return [((p.x + 1) / 2) * larg, ((1 - p.y) / 2) * alt, p.z]; }; let melhor: Toque | null = null, nota = 0;
    for (const a of this.vista?.alvos ?? []) { const [px, py] = tela(a.pai.localToWorld(V(...a.l))), dx = Math.abs(x - px), dy = Math.abs(y - (py - a.dy)); if (dx < a.w / 2 + 4 && dy < a.h / 2 + 6 && 1 / (1 + dx + dy) > nota) { nota = 1 / (1 + dx + dy); melhor = a.abre; } } if (melhor) return melhor;
    if (this.vista?.dados.tipo === 'malote') { const [px, py] = tela(this.raiz.localToWorld(this.sobre(0, 0.6))); if (Math.abs(x - px) < 220 * this.k && Math.abs(y - py) < 200 * this.k) return { tipo: 'malote' }; }
    const { g } = this.#nucleo, meio = tela(g.position), raio = (g.scale.x / this.upp(1) / g.position.distanceTo(this.camera.position)) * 0.26; let perto = raio;
    for (const a of this.#nucleo.alvos()) { const [px, py, z] = tela(a.p), d = Math.hypot(x - px, y - py); if (z < meio[2] && d < perto) { perto = d; melhor = { tipo: 'agente', id: a.id }; } } return melhor;
  }
  girar(dx: number, dy: number, dt: number): void { const v = this.vista; if (!v?.gira) return; const s = v.passo ? 0.0042 : 0.0075, d = max(dt, 0.008); v.rot.y += dx * s; v.rot.x += dy * s * 0.6; v.rot.vy = ((dx * s) / d) * 0.6; v.rot.vx = ((dy * s * 0.6) / d) * 0.6; }
  segurar(sim: boolean): void { if (this.vista) { this.vista.segura = sim; if (sim) this.vista.vai = null; } }
  virar(giro: number): void { if (this.vista) Object.assign(this.vista, { vai: giro, rot: { ...this.vista.rot, vx: 0, vy: 0 } }); }
  espiar(x: number, y: number): void { this.#mouse.mx = x; this.#mouse.my = y; }
  destruir(): void { for (const v of [...this.#saindo, ...(this.vista ? [this.vista] : [])]) v.morta = true; apagar(this.cena); }
}

const chaveDe = (v: VistaDaCentral): string => (v.tipo === 'agente' ? `agente ${v.id}` : v.tipo === 'predio' ? `predio ${v.sala}` : v.tipo === 'lista' ? `lista ${v.lista.titulo}` : v.tipo);
/** O retângulo do prédio, em metros. */
export function limites(salas: readonly SalaDeLuz[]): [x0: number, x1: number, z0: number, z1: number] {
  const xs = salas.map((s) => s.centro[0]), zs = salas.map((s) => s.centro[1]); return [min(...xs) - 4.56, max(...xs) + 4.56, min(...zs) - 3.56, max(...zs) + 4.4];
}
