import * as THREE from 'three';
import { hospedar, ouvirOficina } from '../motor/palco.ts';
import type { Cenario } from '../motor/palco.ts';
import { U, prende, suave } from './luz.ts';
import { Palco } from './palco.ts';
import type { DadosDaCentral } from './palco.ts';
import type { Escolha, VistaDaCentral } from './tipos.ts';

export interface OpcoesDaCentral {
  /** Camada por cima da cena: recebe o dedo e o mouse. */
  area: HTMLElement;
  /** Sem a cena 3D na página, a Central desenha aqui, sozinha. */
  tela: HTMLCanvasElement | null;
  movimentoReduzido: boolean;
  aoEscolher: (e: Escolha) => void;
}
const mola = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), entre = (a: number, b: number, k: number) => a + (b - a) * k;
/** Espera entre uma atualização de dados e outra: refazer texto em luz custa mais que um quadro. */
const FOLGA_MS = 1000;
let viva: Central | null = null;

/** O holograma em cima da mesa da Oficina. Só mostra: quem decide o que abrir, e o que fazer com um clique, é a página. */
export class Central {
  #op: OpcoesDaCentral; #palco = new Palco(); #proprio: THREE.WebGLRenderer | null = null; #aberta = true; #fim = false; #voo = 0; #luz = 0; #t = 0; #pulso = 0; #margem = { esquerda: 0, cima: 0 }; #tam = ''; #soltar: (() => void)[] = []; #desligar = new AbortController(); #mira = new THREE.Vector3();
  #dados: DadosDaCentral; #vista: VistaDaCentral; #novos = true; #trocou = false; #trocouEm = -Infinity;
  constructor(op: OpcoesDaCentral, dados: DadosDaCentral, vista: VistaDaCentral) {
    this.#op = op; this.#dados = dados; this.#vista = vista; const antes = viva?.encerrar(); if (antes) [this.#voo, this.#luz] = antes; viva = this; this.#palco.dados = dados;
    if (op.tela) {
      const gl = (this.#proprio = new THREE.WebGLRenderer({ canvas: op.tela, antialias: true })), relogio = new THREE.Timer(); gl.setClearColor('#050a1d'); this.#voo = this.#luz = 1;
      gl.setAnimationLoop((agora) => { relogio.update(agora); const l = op.tela!.clientWidth, a = op.tela!.clientHeight; if (!l || !a) return; gl.setPixelRatio(Math.min(devicePixelRatio, 2)); const novo = new THREE.Vector2(); gl.getSize(novo); if (novo.x !== l || novo.y !== a) gl.setSize(l, a, false); this.#quadro(gl, relogio.getDelta(), null); }); this.#soltar.push(() => gl.dispose());
    } else {
      this.#soltar.push(ouvirOficina((o) => { this.#palco.oficina = o; this.#tam = ''; o?.globo(false); o?.acender(1); o?.paredes(true); })); hospedar((c, dt) => { this.#quadro(c.gl, dt, c); return true; });
    }
    this.#ouvir();
  }
  atualizar(dados: DadosDaCentral): void { this.#dados = dados; this.#novos = true; }
  /** Mesma vista, dados novos: troca sem recomeçar. Vista nova: aparece na hora. */
  mostrar(vista: VistaDaCentral, pedida: boolean): void { this.#vista = vista; this.#novos = true; if (pedida) { this.#trocou = true; this.#pulso = 1; } }
  /** Espaço tomado por painéis da página, em pixels. */
  margens(esquerda: number, cima: number): void { this.#margem = { esquerda, cima }; }
  girar(dx: number, dy: number): void { this.#palco.girar(dx, dy, 0.1); }
  /** O globo volta para a mesa, a luz da sala volta e só então tudo é solto. */
  fechar(): void { this.#aberta = false; this.#desligar.abort(); if (this.#proprio) this.encerrar(); }
  encerrar(): [number, number] {
    const onde: [number, number] = [this.#voo, this.#luz]; if (this.#fim) return onde; this.#fim = true; this.#desligar.abort(); const o = this.#palco.oficina; o?.globo(true); o?.acender(0); o?.paredes(false); if (viva === this) { viva = null; if (!this.#proprio) hospedar(null); }
    this.#proprio?.setAnimationLoop(null); this.#palco.destruir(); for (const f of this.#soltar) f(); return onde;
  }

  #quadro(gl: THREE.WebGLRenderer, dtBruto: number, sala: Cenario | null): void {
    const { domElement: tela } = gl, L = tela.clientWidth, A = tela.clientHeight, { movimentoReduzido: calmo } = this.#op, dt = Math.max(0.001, Math.min(dtBruto, 0.05)), agora = performance.now(), p = this.#palco, { camera, pose } = p, aberta = this.#aberta; if (!L || !A) return;
    this.#t += dt; U.uRes.value.set(tela.width, tela.height); U.uDpr.value = tela.width / L; const { esquerda, cima } = this.#margem, tam = `${L} ${A} ${esquerda} ${cima}`; if (tam !== this.#tam) { this.#tam = tam; p.medir(L - esquerda, A - cima); }
    if (this.#novos && aberta && (this.#trocou || agora - this.#trocouEm > FOLGA_MS)) { this.#novos = this.#trocou = false; this.#trocouEm = agora; p.atualizar(this.#dados); p.mostrar(this.#vista); }
    this.#voo = calmo ? Number(aberta) : prende(this.#voo + dt / (aberta ? 1.2 : -0.95)); this.#luz = calmo ? this.#voo : prende(this.#luz + dt / (aberta ? 0.75 : -0.8)); this.#pulso = calmo ? 0 : Math.max(0, this.#pulso - dt / 0.9); const k = mola(this.#voo);
    const desvio = p.quadro(this.#t, dt, { aberta, luz: suave(this.#luz), cresce: sala ? suave(prende((k - 0.25) / 0.75)) : 1, pulso: Math.sin(this.#pulso * Math.PI) * this.#pulso, calmo, camera, altura: A, comSala: sala !== null });
    camera.position.copy(pose.pos).add(desvio); camera.quaternion.copy(pose.q); camera.fov = pose.fov;
    if (sala && k < 0.9999) { // no voo, o olhar acha o globo logo no começo; o corpo vem depois. A volta termina onde a câmera da cena estiver
      const { camera: de, alvo } = sala; camera.position.lerpVectors(de.position, pose.pos, k).addScaledVector(desvio, k); camera.fov = entre(de.fov, pose.fov, k); camera.lookAt(this.#mira.copy(pose.alvo).sub(pose.pos).setLength(4.6).add(pose.pos).lerp(alvo, 1 - suave(prende(this.#voo * 3.2))));
    }
    const x = esquerda * k, y = cima * k; camera.setViewOffset(L - x, A - y, -x, -y, L, A); camera.updateMatrixWorld();
    if (sala) gl.render(sala.cena, camera); const limpa = gl.autoClear; gl.autoClear = sala === null; gl.render(p.cena, camera); gl.autoClear = limpa; if (sala && !aberta && this.#voo <= 0) this.encerrar();
  }

  #ouvir(): void {
    const { area, aoEscolher } = this.#op, { signal } = this.#desligar, p = this.#palco; let dedo: { x: number; y: number; x0: number; y0: number; t: number } | null = null; const alvo = (e: PointerEvent) => { const r = area.getBoundingClientRect(); return p.alvoEm(e.clientX - r.left, e.clientY - r.top, r.width, r.height); };
    area.addEventListener('pointerdown', (e) => { dedo = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp }; area.setPointerCapture(e.pointerId); p.segurar(true); }, { signal });
    area.addEventListener('pointermove', (e) => {
      p.espiar((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); if (!dedo) { area.style.cursor = e.pointerType === 'mouse' && alvo(e) ? 'pointer' : p.vista?.gira ? 'grab' : ''; return; }
      p.girar(e.clientX - dedo.x, e.clientY - dedo.y, (e.timeStamp - dedo.t) / 1000); Object.assign(dedo, { x: e.clientX, y: e.clientY, t: e.timeStamp }); area.style.cursor = 'grabbing';
    }, { signal });
    const largar = (e: PointerEvent) => { if (!dedo) return; const parado = Math.hypot(e.clientX - dedo.x0, e.clientY - dedo.y0) < 6; dedo = null; area.style.cursor = ''; p.segurar(false); if (e.type !== 'pointerup' || !parado) return; const a = alvo(e); if (a?.tipo === 'coluna') p.virar(a.giro); else if (a) aoEscolher(a); };
    area.addEventListener('pointerup', largar, { signal }); area.addEventListener('pointercancel', largar, { signal });
    // as teclas de andar são da cena; aqui, as setas giram o que está aberto
    document.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && e.target.matches('input, textarea, select')) || !/^(Key[WASDQE]|Arrow)/.test(e.code)) return; e.stopPropagation(); const d = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[e.code]; if (d) { e.preventDefault(); this.girar(d[0]!, d[1]!); } }, { signal, capture: true });
  }
}
