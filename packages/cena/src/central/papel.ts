// O papel da Central: tudo o que é texto no holograma se desenha aqui, num canvas só por vista.
import * as THREE from 'three';
import { COR } from './luz.ts';
import type { Recorte } from './luz.ts';

export type Pena = CanvasRenderingContext2D;
/** Como cada pessoa aparece: a luz da mesa dela, ou quem já saiu. */
export type Tom = 'acesa' | 'chama' | 'quieta' | 'saiu';
export interface Etiqueta { w: number; h: number; pinta: (x: Pena, w: number, h: number) => void }

const ESCALA = 2;
export class Folha {
  #c: HTMLCanvasElement; #x: Pena; #px = 4; #py = 4; #linha = 0;
  constructor(largura = 2048, altura = 2048) { this.#c = document.createElement('canvas'); this.#c.width = largura; this.#c.height = altura; this.#x = this.#c.getContext('2d')!; }
  /** w e h em pixels de tela; devolve o recorte na textura. */
  reserva({ w, h, pinta }: Etiqueta): Recorte {
    const W = Math.ceil(w * ESCALA), H = Math.ceil(h * ESCALA); if (this.#px + W + 4 > this.#c.width) { this.#px = 4; this.#py += this.#linha + 6; this.#linha = 0; }
    const x = this.#x, X = this.#px, Y = this.#py; this.#px += W + 6; this.#linha = Math.max(this.#linha, H); x.save(); x.translate(X, Y); x.scale(ESCALA, ESCALA); x.beginPath(); x.rect(0, 0, w, h); x.clip(); pinta(x, w, h); x.restore();
    return [X / this.#c.width, 1 - (Y + H) / this.#c.height, W / this.#c.width, H / this.#c.height];
  }
  textura(): THREE.CanvasTexture { const t = new THREE.CanvasTexture(this.#c); t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
}
export function fonte(x: Pena, peso: number, tam: number, cor = '#fff'): Pena { x.font = `${peso} ${tam}px 'Archivo Variable', system-ui, sans-serif`; x.fillStyle = cor; x.textBaseline = 'alphabetic'; return x; }
/** Quebra por palavra; o que passar de `max` linhas termina em reticências. */
export function linhas(x: Pena, texto: string, larg: number, max = 9): string[] {
  const r: string[] = []; let l = ''; for (const p of texto.split(/\s+/)) { const t = l ? `${l} ${p}` : p; if (x.measureText(t).width > larg && l) { r.push(l); l = p; } else l = t; } if (l) r.push(l);
  const sobra = r.length > max; if (sobra) r.length = max; let ultima = r.at(-1); if (ultima === undefined || (!sobra && x.measureText(ultima).width <= larg)) return r;
  while (ultima.length > 1 && x.measureText(`${ultima}…`).width > larg) ultima = ultima.slice(0, -1).trimEnd(); r[r.length - 1] = `${ultima}…`; return r;
}
export function vidro(x: Pena, w: number, h: number, { alfa = .74, cor = '14,30,92', raio = 5 } = {}): void { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `rgba(${cor},${alfa})`); g.addColorStop(1, `rgba(6,13,44,${alfa})`); x.fillStyle = g; x.beginPath(); x.roundRect(0, 0, w, h, raio); x.fill(); }
/** Os mesmos quatro sinais em toda parte: cheio trabalha, quadrado chama, anel está quieto, visto já saiu. */
export function sinal(x: Pena, tom: Tom, cx: number, cy: number, r = 8): void {
  x.lineWidth = 2; if (tom === 'chama') { x.fillStyle = COR.chama; x.fillRect(cx - r, cy - r, r * 2, r * 2); return; }
  x.beginPath(); x.arc(cx, cy, r, 0, 7); if (tom === 'acesa') { x.fillStyle = COR.acesa; x.fill(); return; } if (tom === 'quieta') { x.strokeStyle = '#9db6ff'; x.stroke(); return; }
  x.fillStyle = '#fff'; x.fill(); x.strokeStyle = '#0c1a4a'; x.beginPath(); x.moveTo(cx - r * .45, cy); x.lineTo(cx - r * .08, cy + r * .4); x.lineTo(cx + r * .5, cy - r * .4); x.stroke();
}
const FUNDO: Record<Tom, [fundo: string, letra: string]> = { acesa: [COR.acesa, '#14214f'], chama: [COR.chama, '#1b1206'], quieta: ['#17379f', '#fff'], saiu: ['#fff', '#0c1a4a'] };
let pena: Pena | null = null;
/** Só para medir texto. */
export const medida = (peso: number, tam: number): Pena => fonte(pena ??= document.createElement('canvas').getContext('2d')!, peso, tam);
export const largura = (texto: string, peso: number, tam: number): number => Math.ceil(medida(peso, tam).measureText(texto).width);
/** Placa de uma linha, com um número opcional ao lado do nome. */
export function placaDeNome(texto: string, { tom, conta = 0, tam = 13, max = 220 }: { tom?: Tom; conta?: number; tam?: number; max?: number } = {}): Etiqueta {
  const curto = linhas(medida(700, tam), texto, max, 1)[0] ?? '', w = largura(curto, 700, tam) + 16 + (conta ? 24 : 0), h = tam + 11, [fundo, letra] = tom ? FUNDO[tom] : ['#0b1a55f0', '#fff'];
  return { w, h, pinta(x) { x.fillStyle = fundo; x.beginPath(); x.roundRect(0, 0, w, h, 4); x.fill(); fonte(x, 700, tam, letra).fillText(curto, 8, h / 2 + tam * .36); if (!conta) return; x.fillStyle = COR.acesa; x.beginPath(); x.roundRect(w - 25, 4, 19, h - 8, 8); x.fill(); fonte(x, 700, 12, '#14214f').textAlign = 'center'; x.fillText(String(conta), w - 15.5, h / 2 + 4.4); } };
}

export type Desenho = 'quadro' | 'predio' | 'arquitetura' | 'saidas' | 'precisa' | 'malote' | 'rodando';
/** Desenhos de linha das fichas, em 28 × 26. */
export function icone(x: Pena, qual: Desenho, em: number, topo: number): void {
  const caixa = (a: number, b: number, w: number, h: number, r: number) => { x.beginPath(); x.roundRect(a, b, w, h, r); x.stroke(); }, fio = (...p: [number, number][]) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
  x.save(); x.translate(em, topo); x.strokeStyle = '#fff'; x.fillStyle = COR.acesa; x.lineWidth = 1.8; x.lineCap = x.lineJoin = 'round';
  switch (qual) {
    case 'quadro': for (const [a, h] of [[1, 22], [11, 14], [21, 9]] as const) caixa(a, 1, 7, h, 1.5); x.fillRect(11, 1, 7, 6); break;
    case 'predio': caixa(1, 3, 27, 19, 1); fio([1, 12.5], [28, 12.5]); fio([10, 3], [10, 12.5]); fio([19, 3], [19, 12.5]); fio([14, 12.5], [14, 22]); x.fillRect(3.5, 15, 8, 4.5); break;
    case 'arquitetura': for (const a of [1, 11, 21]) caixa(a, 8, 7, 9, 1.5); fio([8, 12.5], [11, 12.5]); fio([18, 12.5], [21, 12.5]); x.fillRect(13, 11, 3, 3); break;
    case 'saidas': caixa(3, 1, 20, 23, 1.5); for (const y of [7, 12, 17]) fio([8, y], [18, y]); x.fillRect(8, 18.5, 6, 2); break;
    case 'precisa': x.beginPath(); x.arc(12, 7, 5, 0, 7); x.stroke(); x.beginPath(); x.arc(12, 25, 10, Math.PI * 1.08, Math.PI * 1.92); x.stroke(); x.fillStyle = COR.chama; x.fillRect(23, 4, 3, 9); x.fillRect(23, 15.5, 3, 3); break;
    case 'malote': caixa(5, 4, 19, 14, 4); caixa(1, 12, 4, 11, 1.5); caixa(24, 12, 4, 11, 1.5); x.fillRect(10, 8.5, 2.6, 5.5); x.fillRect(16.4, 8.5, 2.6, 5.5); fio([9, 1], [20, 1]); break;
    case 'rodando': caixa(1, 3, 26, 17, 2); fio([9, 24], [19, 24]); x.fillRect(5, 7.5, 9, 2.4); fio([5, 14], [18, 14]); break;
  }
  x.restore();
}
