import type { Animacao } from '@firma/contrato';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mao, trilha } from './caminho.ts';
import type { Passagem, Trilha } from './caminho.ts';
import { BASE, Corpo, gesticular } from './gestos.ts';
import { PESSOAS } from './recursos.ts';
import type { Clipe, Recursos } from './recursos.ts';
import { SENTADAS, Vida, sorte, suave } from './vida.ts';
import type { Ato, Xicara } from './vida.ts';

const VELOCIDADE = 1.35, CALMO = 0.78, RECUO = 0.45; // m/s, e com caneca ou papel na mão; quanto a cadeira anda para alguém sentar
export interface Lugar { x: number; z: number; y?: number; rumo: number; clipe: Clipe; rota: Passagem[]; sala: string | null; mesa?: string; vaga?: number; roda?: string; faz?: 'jogo' | 'xadrez' | 'cafe' | 'bancada'; lado?: 0 | 1; /** Bancada: a peça em que as mãos mexem, no mundo. */ alvo?: THREE.Vector3; /** Mesa de quem está sendo visitado. */ visita?: string; olha?: readonly [number, number] }
export type Passo = (p: Pessoa, dt: number) => boolean;
export interface Pessoa {
  id: string; g: THREE.Group; corpo: THREE.Object3D; k: Corpo; materiais: THREE.Material[]; sombra: THREE.Mesh; folha: THREE.Mesh;
  mixer: THREE.AnimationMixer; acao: THREE.AnimationAction | null; clipe: Clipe | null; modelo: number; fase: number; fila: Passo[]; aqui: Lugar | null; opaco: number;
  animacao: Animacao; anterior: Animacao; peso: number;
  /** Compensa o quadril à frente da origem nos clipes de sentar e levantar. */
  desvio: { de: number; ate: number; t: number; dura: number } | null; cadeira: string | null; recua: boolean;
  antes: Lugar | null; desde: number; ato: Ato | null; pausa: number; vira: number; xicara: THREE.Mesh | null; bebe: number; gole: number; acabou: boolean; objeto: THREE.Mesh | null; pesos: THREE.Mesh[];
}
/** A cadeira recua para trás de quem senta; rumo é para onde a pessoa olha. */
export interface Cadeira { g: THREE.Object3D; recuo: number; rumo: number }
/** O que há na mesa de alguém: a caneca e para que lados há outra tela (1 = direita). */
export interface NaMesa { xicara: Xicara | null; lados: readonly number[] }
const virar = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const papel = new THREE.BoxGeometry(0.21, 0.008, 0.29), chaoPe = new THREE.PlaneGeometry(0.75, 0.62).rotateX(-Math.PI / 2);

/** Move as pessoas. Quem decide para onde e por quê é o andar.ts; o que cada um faz parado está em vida.ts. */
export class Gente {
  readonly pessoas = new Map<string, Pessoa>();
  readonly cadeiras = new Map<string, Cadeira>();
  readonly mesas = new Map<string, NaMesa>();
  readonly vida: Vida;
  #cena: THREE.Object3D; #rec: Recursos; #aoMudar: () => void; #mancha: THREE.Material; #papel = new THREE.MeshLambertMaterial({ color: '#fbfaf6' }); #avanco = new Map<string, number>();
  constructor(cena: THREE.Object3D, rec: Recursos, aoMudar: () => void) {
    this.#cena = cena; this.#rec = rec; this.#aoMudar = aoMudar; this.vida = new Vida(cena, this.pessoas, (p, c, t) => this.posar(p, c, t));
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, d = g.createRadialGradient(64, 64, 8, 64, 64, 64); d.addColorStop(0, 'rgba(20,12,6,.55)'); d.addColorStop(1, 'rgba(20,12,6,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128);
    this.#mancha = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false });
  }
  criar(id: string, modelo: number, fase: number): Pessoa {
    const corpo = clone(this.#rec.corpos[modelo]!), g = new THREE.Group(), materiais: THREE.Material[] = [];
    corpo.traverse((o) => { if (o instanceof THREE.Mesh) { const m = (o.material as THREE.Material).clone(); o.material = m; materiais.push(m); } });
    const sombra = new THREE.Mesh(chaoPe, this.#mancha), folha = new THREE.Mesh(papel, this.#papel); folha.position.set(0, 0.6 * PESSOAS[modelo]!.andar + 0.53, 0.33); folha.rotation.x = 0.5; folha.visible = false;
    g.add(corpo, sombra, folha); this.#cena.add(g);
    const p: Pessoa = { id, g, corpo, k: new Corpo(corpo), materiais, sombra, folha, mixer: new THREE.AnimationMixer(corpo), acao: null, clipe: null, modelo, fase, fila: [], aqui: null, opaco: 1, animacao: 'parado', anterior: 'parado', peso: 1, desvio: null, cadeira: null, recua: false, antes: null, desde: 0, ato: null, pausa: sorte(4, 16), vira: 0, xicara: null, bebe: 0, gole: 0, acabou: false, objeto: null, pesos: [] };
    this.pessoas.set(id, p); return p;
  }
  tirar(p: Pessoa): void { p.fila = []; p.recua = false; this.vida.tirarXicara(p); this.#saiuDoLugar(p); p.mixer.stopAllAction(); this.#cena.remove(p.g); for (const m of p.materiais) m.dispose(); this.pessoas.delete(p.id); this.#aoMudar(); }
  destruir(): void { for (const p of [...this.pessoas.values()]) this.tirar(p); }

  #clipeDe(p: Pessoa, clipe: Clipe): THREE.AnimationClip { const { id } = PESSOAS[p.modelo]!, l = this.#rec.clipes[clipe]!; return l.find((c) => c.name === `${clipe}-${id}`) ?? l[0]!; }
  #frente(p: Pessoa, clipe: 'sentar' | 'levantar'): number { const chave = `${clipe}${p.modelo}`; let n = this.#avanco.get(chave); if (n === undefined) { const v = this.#clipeDe(p, clipe).tracks.find((t) => t.name === 'pelvis.position')?.values; n = v ? Math.abs(v[v.length - 1]! - v[2]!) : 0.4; this.#avanco.set(chave, n); } return n; }
  #ritmo(p: Pessoa, clipe: Clipe): number { return p.xicara || clipe === 'andar-carregando' ? CALMO : VELOCIDADE; }
  posar(p: Pessoa, clipe: Clipe, tempo = 0.3): void {
    if (p.clipe === clipe) return;
    const { andar, carregando } = PESSOAS[p.modelo]!, a = p.mixer.clipAction(this.#clipeDe(p, clipe)), uma = clipe === 'sentar' || clipe === 'levantar', senta = SENTADAS.has(clipe);
    a.reset().play(); a.setLoop(uma ? THREE.LoopOnce : THREE.LoopRepeat, uma ? 1 : Infinity); a.clampWhenFinished = uma; a.time = uma ? 0 : p.fase % a.getClip().duration; a.timeScale = clipe === 'andar' ? this.#ritmo(p, clipe) / andar : clipe === 'andar-carregando' ? CALMO / carregando : uma ? 1.2 : 1;
    if (p.acao && tempo) a.crossFadeFrom(p.acao, tempo, false); else p.acao?.stop();
    p.acao = a; p.clipe = clipe; p.folha.visible = clipe === 'andar-carregando'; p.sombra.position.set(0, 0.022, senta ? 0.34 : 0.04); p.desvio = { de: p.corpo.position.z, ate: clipe === 'sentar' ? -this.#frente(p, clipe) : 0, t: 0, dura: tempo };
  }
  /** Animação do contrato, só para quem está sentado à própria mesa. */
  animar(p: Pessoa, animacao: Animacao, ja: boolean): void {
    if (p.animacao !== animacao) { p.anterior = p.animacao; p.animacao = animacao; p.peso = ja ? 1 : 0; }
    if (p.aqui?.mesa) this.posar(p, BASE[animacao].clipe, ja ? 0 : 0.3);
  }
  por(p: Pessoa, l: Lugar): void { p.fila = []; p.recua = false; this.vida.tirarXicara(p); p.g.position.set(l.x, l.y ?? 0, l.z); p.g.rotation.y = l.rumo; this.#opacidade(p, 1); this.posar(p, l.clipe, 0); p.corpo.position.z = 0; p.desvio = null; p.aqui = l; if (l.mesa) this.animar(p, p.animacao, true); this.#aoMudar(); }

  // ---------- passos, um de cada vez
  andar(rota: readonly Passagem[], clipe: 'andar' | 'andar-carregando' = 'andar'): Passo {
    let t: Trilha | null = null, d = 0, i = 1;
    return (p, dt) => {
      if (!t) { t = trilha(mao(rota)); this.posar(p, clipe); p.aqui = null; this.#aoMudar(); }
      d = Math.min(t.total, d + this.#ritmo(p, clipe) * dt); while (i < t.s.length - 1 && t.soma[i]! < d) i++;
      const a = t.s[i - 1]!, b = t.s[i]!, k = (d - t.soma[i - 1]!) / (t.soma[i]! - t.soma[i - 1]! || 1);
      p.g.position.set(a[0] + (b[0] - a[0]) * k, 0, a[1] + (b[1] - a[1]) * k); p.g.rotation.y = virar(p.g.rotation.y, Math.atan2(b[0] - a[0], b[1] - a[1]), 1 - Math.exp(-dt * 9));
      return d >= t.total;
    };
  }
  /** Entra ou sai de lado, ou para de pé: banqueta, poltrona, aparelho. */
  encaixe(l: Pick<Lugar, 'x' | 'z' | 'y' | 'rumo' | 'clipe'>, dura = 0.85): Passo {
    let t = 0, de: [number, number, number, number] | null = null;
    return (p, dt) => {
      if (!de) { de = [p.g.position.x, p.g.position.z, p.g.rotation.y, p.g.position.y]; this.posar(p, l.clipe, dura); }
      t = Math.min(1, t + dt / dura); const k = suave(t); p.g.position.set(de[0] + (l.x - de[0]) * k, de[3] + ((l.y ?? 0) - de[3]) * k, de[1] + (l.z - de[1]) * k); p.g.rotation.y = virar(de[2], l.rumo, k); return t === 1;
    };
  }
  esmaecer(ate: 0 | 1, dura = 0.5): Passo { return (p, dt) => { this.#opacidade(p, ate ? Math.min(1, p.opaco + dt / dura) : Math.max(0, p.opaco - dt / dura)); return p.opaco === ate; }; }
  fazer(f: (p: Pessoa) => void): Passo { return (p) => { f(p); return true; }; }
  esperar(s: number): Passo { let t = 0; return (_, dt) => (t += dt) >= s; }

  // ---------- sentar e levantar de verdade, quando se chega de frente; na mesa, a cadeira recua junto
  #deFrente(l: Lugar): boolean { if (l.mesa) return true; if (l.clipe !== 'sentado' && l.clipe !== 'halter') return false; const [a, b] = l.rota.at(-1)!, x = a - l.x, z = b - l.z, d = Math.hypot(x, z); return d > 0.45 && (x * Math.sin(l.rumo) + z * Math.cos(l.rumo)) / d > 0.8; }
  #assento(l: Lugar): [number, number] { const r = l.mesa ? RECUO : 0; return [l.x - Math.sin(l.rumo) * r, l.z - Math.cos(l.rumo) * r]; }
  #emPe(p: Pessoa, l: Lugar, clipe: 'sentar' | 'levantar'): [number, number] { const [x, z] = this.#assento(l), d = this.#frente(p, clipe); return [x + Math.sin(l.rumo) * d, z + Math.cos(l.rumo) * d]; }
  #umaVez(clipe: 'sentar' | 'levantar', l: Lugar): Passo {
    let t = 0, y0 = 0;
    return (p, dt) => {
      if (!t) { y0 = p.g.position.y; this.posar(p, clipe, 0.25); } t += dt; const dura = p.acao!.getClip().duration / 1.2, k = suave(t / dura), y = l.y ?? 0; p.g.position.y = clipe === 'sentar' ? y0 + (y - y0) * k : y0 * (1 - k); if (t < dura) return false;
      const [x, z] = clipe === 'sentar' ? this.#assento(l) : this.#emPe(p, l, clipe); p.g.position.set(x, clipe === 'sentar' ? y : 0, z); p.corpo.position.z = clipe === 'sentar' ? 0 : -this.#frente(p, clipe); p.desvio = null; return true;
    };
  }
  #comCadeira(l: Lugar, longe: boolean): Passo { return (p) => { p.cadeira = l.mesa!; p.recua = longe; const c = this.cadeiras.get(l.mesa!), r = c ? c.recuo : longe ? RECUO : 0; p.g.position.x = l.x - Math.sin(l.rumo) * r; p.g.position.z = l.z - Math.cos(l.rumo) * r; return Math.abs(r - (longe ? RECUO : 0)) < 0.005; }; }
  /** Do fim da rota até estar no lugar. */
  ocupar(p: Pessoa, l: Lugar): Passo[] {
    const chegou = this.fazer((o) => { o.g.position.set(l.x, l.y ?? 0, l.z); o.g.rotation.y = l.rumo; o.aqui = l; o.recua = false; this.posar(o, l.mesa ? BASE[o.animacao].clipe : l.clipe, 0.4); if (l.mesa) this.animar(o, o.animacao, true); this.#aoMudar(); });
    if (!this.#deFrente(l)) return [this.encaixe(l), chegou]; let t = 0;
    return [this.fazer((o) => { if (l.mesa) { o.cadeira = l.mesa; o.recua = true; } }), this.andar([l.rota.at(-1)!, this.#emPe(p, l, 'sentar')]), (o, dt) => { this.posar(o, 'em-pe', 0.25); o.g.rotation.y = virar(o.g.rotation.y, l.rumo, 1 - Math.exp(-dt * 11)); return (t += dt) > 0.3; }, this.#umaVez('sentar', l), ...(l.mesa ? [this.#comCadeira(l, false)] : []), chegou];
  }
  /** Do lugar até o começo da rota de saída. */
  deixar(p: Pessoa): Passo[] {
    const l = p.aqui; if (!l) return []; const r = l.rota.at(-1)!; if (!this.#deFrente(l)) return [this.encaixe({ x: r[0], z: r[1], rumo: p.g.rotation.y, clipe: 'em-pe' }, 0.8)];
    return [this.fazer((o) => { this.posar(o, 'sentado', 0.3); o.aqui = null; this.#aoMudar(); }), this.esperar(0.3), ...(l.mesa ? [this.#comCadeira(l, true)] : []), this.#umaVez('levantar', l), this.andar([this.#emPe(p, l, 'levantar'), r]), this.fazer((o) => { o.recua = false; })];
  }
  #opacidade(p: Pessoa, o: number): void { p.opaco = o; for (const m of p.materiais) { m.transparent = o < 1; m.opacity = o; m.depthWrite = o > 0.5; } p.g.visible = o > 0; }
  #saiuDoLugar(p: Pessoa): void { this.vida.largar(p); this.vida.parar(p, p.antes?.mesa ? (this.mesas.get(p.antes.mesa)?.xicara ?? null) : null); }

  passo(dt: number, t: number, parado: boolean): void {
    if (!parado) this.vida.lugares(dt); const todos = [...this.pessoas.values()];
    for (const [mesa, c] of this.cadeiras) { const quer = todos.some((p) => p.cadeira === mesa && p.recua) ? RECUO : 0; if (c.recuo !== quer) { c.recuo = c.recuo < quer ? Math.min(quer, c.recuo + dt * 0.75) : Math.max(quer, c.recuo - dt * 0.75); c.g.position.set(-Math.sin(c.rumo) * c.recuo, 0, -Math.cos(c.rumo) * c.recuo); } }
    for (const p of todos) {
      p.k.desfazer(); const f = p.fila[0]; if (f && f(p, dt) && p.fila[0] === f) p.fila.shift(); if (!this.pessoas.has(p.id)) continue;
      const d = p.desvio; if (d) { d.t = d.dura ? Math.min(1, d.t + dt / d.dura) : 1; p.corpo.position.z = d.de + (d.ate - d.de) * d.t; if (d.t === 1) p.desvio = null; }
      p.mixer.update(parado ? 0 : dt); const l = p.aqui; if (l !== p.antes) { this.#saiuDoLugar(p); p.antes = l; p.desde = 0; p.vira = 0; } else p.desde += dt;
      if (!l && !p.xicara) continue; p.k.comecar(p.g.rotation.y); if (!parado) this.vida.segurar(p, p.k, dt); if (!l) continue; if (!l.mesa) { if (!parado) this.vida.descansar(p, p.k, l, dt); continue; }
      p.peso = Math.min(1, p.peso + dt / 0.3); const tempo = parado ? 0 : t + p.fase; if (p.acao) p.acao.timeScale = BASE[p.animacao].ritmo; if (p.peso < 1) gesticular(p.k, p.anterior, 1 - p.peso, tempo); gesticular(p.k, p.animacao, p.peso, tempo); if (parado) continue;
      if (p.animacao === 'digitando' || p.animacao === 'lendo') { const m = this.mesas.get(l.mesa); this.vida.trabalhar(p, p.k, dt, m?.xicara ?? null, m?.lados ?? [1]); this.vida.visitado(p, p.k); } else if (p.ato) this.vida.parar(p, this.mesas.get(l.mesa)?.xicara ?? null);
    }
  }
}
