import { APARENCIA, DEPARTAMENTOS, TEXTO_DA_SITUACAO, encontros, grupoDe, nomeDe } from '@firma/contrato';
import type { Agente, DepartamentoId, PropsCena } from '@firma/contrato';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Olho } from './camera.ts';
import type { Vista } from './camera.ts';
import type { Passagem } from './caminho.ts';
import * as D from './desenhos.ts';
import type { Quadro, SalaNaPlanta } from './desenhos.ts';
import { Gente } from './gente.ts';
import type { Lugar, Passo, Pessoa } from './gente.ts';
import { Oficina } from './oficina.ts';
import { acerta, deixarDesenhar, mudarOficina, tocarMesa } from './palco.ts';
import { ACADEMIA, COLUNAS, CONVIVENCIA, CORREDOR, OFICINA, PASSO, RECEPCAO, REUNIAO, SALAS_DO_PREDIO, TAPETE_LIVRE, arranjoDe, cantoDe, centroDaSala, colunasNovas, linhaDe, lugares, sorteDe, tapeteDe } from './plano.ts';
import type { Canto, Ponto } from './plano.ts';
import { FICHAS, luzes, modeloDe } from './recursos.ts';
import type { Luzes, Modulo, Recursos, TelaDoPosto } from './recursos.ts';
import { montarRua } from './rua.ts';
import type { Rua } from './rua.ts';
import { TEMAS, ambiente, comum, daMesa, malha, nevoa, pele } from './superficie.ts';
import type { Ambiente, Forma, Pele } from './superficie.ts';
import { esbocos, projeto } from './telas-oficina.ts';
import { sorte, um } from './vida.ts';
import type { Xicara } from './vida.ts';
import { Visual } from './visual.ts';

const ALTO = 3.1, FRENTE = 2.28, SOBE = 2.6; // a sala da frente para logo acima do quadro e do telão; SOBE em m/s: uma sala se ergue em 1,2 s
const FICA_VAZIA_MS = 4000, DESCANSA_DEPOIS_MS = 60_000;
const TELAO = 'reuniao', CAFE = 'convivencia', TREINO = 'academia', OFIC = 'oficina', LIVRE = TAPETE_LIVRE; // LIVRE: tapete de sala sem departamento
const TAPETE: Partial<Record<Modulo, string>> = { direcao: '#5b4f45', reuniao: '#46546e', convivencia: '#8a5a3c', academia: '#46546e', oficina: '#46546e' };
/** Cor da linha de luz na parede. */
const LINHA: Partial<Record<Modulo, string>> = { direcao: '#ffd9a3', reuniao: '#9cc3ff', convivencia: '#ffb58a', academia: '#6fe3ff', oficina: '#4f9dff' };
/** Luminária da mesa: morna para quem trabalha, âmbar forte para quem precisa de você. */
const ACESA = new THREE.Color(1, 1, 1), CHAMA = new THREE.Color(3.4, 1.25, 0.1), APAGADA = new THREE.Color(0, 0, 0);
const PORTA: Record<string, number> = { '0': 2, [TELAO]: 5, [CAFE]: 6, [TREINO]: 7, [OFIC]: 8 }; // índice em FICHAS.predio.portas.sala; as de equipe abrem no meio
/** Sessões abertas além da que está na sala do chefe sentam em sala de equipe: a placa não pode repetir "Direção". */
const SESSOES = { pt: 'Sessões principais', en: 'Main sessions' };
interface Sala { chave: string; numero: number | null; mod: Modulo; centro: Ponto; g: THREE.Group; placa: HTMLButtonElement; plano: THREE.Plane; alvo: number; frente: boolean; amb: Ambiente; alto: boolean; pele: Pele | null; corpo: THREE.Group | null; canto: { qual: Canto; g: THREE.Group; pele: Pele } | null; espera: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null; vaziaDesde: number | null; sobra: boolean; ativos: number; precisa: boolean }
interface Posto { agente: Agente; visual: Visual; chave: string; telas: { t: TelaDoPosto; m: THREE.Mesh; mat: THREE.MeshBasicMaterial }[]; central: Quadro; arquivo: Quadro | null; nome: HTMLButtonElement; tam: [number, number] | null; passo: number; farol: THREE.Sprite | null }

const plano = (y: number) => new THREE.Plane(new THREE.Vector3(0, -1, 0), y);
const rumoDe = (graus: number) => { const a = (graus * Math.PI) / 180; return Math.atan2(Math.cos(a), -Math.sin(a)); };
/** Junta geometrias de nós diferentes numa só, já em metros: a sala com as suas mesas vira um desenho. */
function juntar(formas: Forma[]): THREE.BufferGeometry {
  const g = mergeGeometries(formas.map(({ g, matriz }) => {
    const n = g.clone(), p = n.attributes.position!, v = new Float32Array(p.count * 3), q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) q.fromBufferAttribute(p, i).applyMatrix4(matriz).toArray(v, i * 3);
    n.setAttribute('position', new THREE.BufferAttribute(v, 3)); return n;
  }));
  if (!g) throw new Error('as partes da sala não se juntam'); return g;
}
/** O andar inteiro: recebe as PropsCena e cuida de salas, gente, telas, quadros, luz e etiquetas. */
export class Andar {
  readonly olho: Olho;
  #gl: THREE.WebGLRenderer; #cena: THREE.Scene; #rec: Recursos; #chao: HTMLElement; #props!: PropsCena;
  #salas = new Map<string, Sala>(); #postos = new Map<string, Posto>(); #gente: Gente; #rua: Rua; #vagas: (string | null)[];
  #hemi = new THREE.HemisphereLight(); #sol = new THREE.DirectionalLight(); #noite: boolean; #luzes: Partial<Record<'dia' | 'noite', Luzes>>;
  #formas = new Map<Modulo, { solida: Forma; telas: Forma }>(); #apagada = D.quadro(256, 160); #vidro = D.quadro(256, 256); #codigos: Quadro[]; #quadros = new Map<string, Quadro>();
  #predio: { p: Pele; mod: Modulo }[] = []; #letreiros: THREE.MeshBasicMaterial[] = []; #terreno: Pele; #corte = { alto: plano(ALTO), baixo: plano(1.1), sempre: plano(50) }; #ponta: THREE.Object3D[] = []; #anexos: THREE.Group[] = []; #contra = new THREE.DirectionalLight(); #oficina: Oficina | null = null; #brilho: THREE.Texture; #colunas = 0;
  #globos: THREE.InstancedMesh; #hastes: THREE.InstancedMesh; #t = 0; #primeira = true; #vistaAtual = ''; #parou = new AbortController(); #ultimoRelogio = 0;

  constructor(gl: THREE.WebGLRenderer, cena: THREE.Scene, camera: THREE.PerspectiveCamera, etiquetas: HTMLElement, rec: Recursos, noite: boolean) {
    this.#gl = gl; this.#cena = cena; this.#rec = rec; this.#chao = etiquetas; this.#noite = noite; this.#luzes = { [rec.luzDeNoite ? 'noite' : 'dia']: rec.luzes };
    gl.toneMapping = THREE.AgXToneMapping; gl.toneMappingExposure = 1.5; gl.localClippingEnabled = true; this.#contra.position.set(-4, 5, -8); cena.add(this.#hemi, this.#sol, this.#contra); // contra: recorta as pessoas do fundo
    comum.tPiso.value = rec.piso; comum.tCarv.value = rec.carvalho; comum.tTrama.value = rec.trama; const teclas = D.quadro(1024, 340, true); D.teclas(teclas.g); comum.tTeclas.value = teclas.t;
    D.apagada(this.#apagada.g); D.reflexo(this.#vidro.g); this.#codigos = [1, 2, 3, 4].map((s) => { const q = D.quadro(512, 960, true); D.codigo(q.g, s); return q; });
    this.#brilho = D.brilho();
    this.olho = new Olho(camera, gl.domElement); this.#gente = new Gente(cena, rec, () => { this.#mudou = true; }); this.#vagas = FICHAS.lugares.map((l) => (l.passagem ? '-' : null));
    this.#terreno = pele(null, ambiente('#fff', [0, 0]), '#fff', true); cena.add(malha(rec.partes.terreno!.sala!, this.#terreno.m)); this.#rua = montarRua(cena, FICHAS.terreno.pecas); this.#erguerPredio();
    const esfera = new THREE.SphereGeometry(0.085, 20, 14), haste = new THREE.CylinderGeometry(0.012, 0.012, 0.78, 8).translate(0, -0.46, 0);
    this.#globos = new THREE.InstancedMesh(esfera, new THREE.MeshBasicMaterial({ toneMapped: false }), 80); this.#hastes = new THREE.InstancedMesh(haste, new THREE.MeshLambertMaterial({ color: '#b08d4f' }), 80); this.#globos.count = this.#hastes.count = 0; this.#globos.frustumCulled = this.#hastes.frustumCulled = false; cena.add(this.#hastes, this.#globos);
    for (const [chave, numero, mod, centro] of [['0', 0, 'direcao', centroDaSala(0)], [TELAO, null, 'reuniao', REUNIAO], [CAFE, null, 'convivencia', CONVIVENCIA], [TREINO, null, 'academia', ACADEMIA], [OFIC, null, 'oficina', OFICINA]] as const) this.#nova(chave, numero, mod, centro);
    for (let n = 1; n <= SALAS_DO_PREDIO; n++) this.#nova(String(n), n, arranjoDe(n), centroDaSala(n));
    this.#ouvirCliques(gl.domElement); this.#vestir();
  }
  #mudou = true;

  // ---------- prédio
  #vidraca(p: THREE.Plane): THREE.Material { return new THREE.MeshBasicMaterial({ map: this.#vidro.t, transparent: true, depthWrite: false, toneMapped: false, clippingPlanes: [p], side: THREE.DoubleSide }); }
  #pecas(mod: 'predio' | 'anexo' | 'recepcao', onde: THREE.Object3D): Map<string, THREE.Mesh> {
    const m = new Map<string, THREE.Mesh>(), { baixo, sempre } = this.#corte, corte: Record<string, THREE.Plane> = { baixo, ponta: baixo, vidro_baixo: baixo, vidro_ponta: baixo, ...(mod === 'recepcao' ? { sala: plano(FRENTE) } : {}) };
    const amb = mod === 'recepcao' ? ambiente('#5b9dff', RECEPCAO) : ambiente('#4f8dff', [0, 0], [0, -1]);
    for (const [nome, forma] of Object.entries(this.#rec.partes[mod]!)) {
      const p = corte[nome] ?? sempre; let mat: THREE.Material;
      if (nome.startsWith('vidro')) mat = this.#vidraca(p);
      else if (nome === 't_letreiro') { const q = this.#quadro('letreiro', 1024, 256); D.pintar(q, 'letreiro', D.letreiro); mat = new THREE.MeshBasicMaterial({ map: q.t, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }); }
      else { const s = pele(p, amb); s.ligado.value = 1; this.#predio.push({ p: s, mod }); mat = s.m; }
      const o = malha(forma, mat); if (nome.startsWith('vidro')) o.renderOrder = 2; if (nome === 't_letreiro') o.renderOrder = 4; onde.add(o); m.set(nome, o);
    }
    return m;
  }
  #erguerPredio(): void {
    const g = new THREE.Group(), r = new THREE.Group(), p = this.#pecas('predio', g); r.position.set(RECEPCAO[0], 0, RECEPCAO[1]); this.#pecas('recepcao', r); this.#cena.add(g, r);
    this.#ponta = ['ponta', 'vidro_ponta'].flatMap((n) => p.get(n) ?? []); this.#pontaX = this.#ponta.map((o) => o.position.x);
  }
  #pontaX: number[] = [];
  #crescer(colunas: number): void { // o corredor ganha um trecho a cada duas salas novas, para a direita
    while (this.#rec.partes.anexo && this.#anexos.length < colunas) { const g = new THREE.Group(); g.position.x = 22.8 + PASSO * (this.#anexos.length + 1); this.#cena.add(g); this.#pecas('anexo', g); this.#anexos.push(g); this.#mudou = true; }
    this.#anexos.forEach((a, i) => { a.visible = i < colunas; }); if (colunas === this.#colunas) return; this.#colunas = colunas;
    this.#ponta.forEach((o, i) => { o.position.x = this.#pontaX[i]! + PASSO * colunas; }); nevoa.uMeio.value.set(4.6 + (PASSO * colunas) / 2, 1, 1 + colunas * 0.2); this.olho.limite.x1 = 34 + PASSO * colunas;
    for (let n = SALAS_DO_PREDIO + 1; n <= SALAS_DO_PREDIO + colunas * 2 && n <= 11; n++) if (!this.#salas.has(String(n))) this.#nova(String(n), n, arranjoDe(n), centroDaSala(n)).plano.constant = -0.2;
    this.#clarear();
  }
  #nova(chave: string, numero: number | null, mod: Modulo, centro: Ponto): Sala {
    const g = new THREE.Group(), placa = document.createElement('button'); g.position.set(centro[0], 0, centro[1]); this.#cena.add(g);
    placa.type = 'button'; placa.tabIndex = -1; placa.className = 'cena__placa'; placa.hidden = true; if (numero !== null) placa.onclick = () => this.#props.aoEntrarNaSala(numero); this.#chao.append(placa);
    const frente = centro[1] > 0, s: Sala = { chave, numero, mod, centro, g, placa, plano: plano(frente ? FRENTE : ALTO), alvo: 0, frente, amb: { ...ambiente(LINHA[mod] ?? linhaDe(LIVRE), centro), uVizinha: { value: mod === 'academia' ? 0 : 1 } }, alto: false, pele: null, corpo: null, canto: null, espera: null, vaziaDesde: null, sobra: false, ativos: 0, precisa: false };
    this.#salas.set(chave, s); this.#erguer(s, TAPETE[mod] ?? LIVRE); return s;
  }
  /** Sala e mesas viram um desenho só; cada mesa leva a sua marca, para a luminária dela acender sozinha. */
  #forma(mod: Modulo): { solida: Forma; telas: Forma } | null {
    const p = this.#rec.partes[mod]; if (!p?.posto0) return null; let f = this.#formas.get(mod); if (f) return f; const de = (r: RegExp) => Object.entries(p).filter(([n]) => r.test(n)), I = new THREE.Matrix4();
    f = { solida: { g: juntar(de(/^(sala|posto)/).map(([n, o]) => ({ g: daMesa(o.g, n === 'sala' ? -1 : Number(n.slice(5))), matriz: o.matriz }))), matriz: I }, telas: { g: juntar(de(/^t\d/).map(([, o]) => o)), matriz: I } }; this.#formas.set(mod, f); return f;
  }
  #erguer(s: Sala, tapete: string, canto: Canto | null = null): void {
    if (s.corpo) { s.pele!.tapete.value.set(tapete); if (s.numero) s.amb.uDestaque.value.set(linhaDe(tapete)); if (canto) this.#porCanto(s, canto); return; }
    const partes = this.#rec.partes[s.mod]; if (!partes) { // sala que ainda não chegou: piso liso, porque embaixo do prédio o terreno é preto
      if (s.espera) return; const m = new THREE.Mesh(new THREE.PlaneGeometry(9.12, 7.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false })); m.position.set(s.chave === TREINO ? -1.86 : 0, 0.03, 0); s.g.add(m); s.espera = m; return;
    }
    s.espera?.removeFromParent(); s.espera = null;
    const c = new THREE.Group(), p = pele(s.plano, s.amb, tapete), forma = this.#forma(s.mod), ficha = FICHAS[s.mod as 'direcao']; s.corpo = c; s.pele = p; s.g.add(c); c.add(malha(forma?.solida ?? partes.sala!, p.m)); if (s.numero) s.amb.uDestaque.value.set(linhaDe(tapete));
    if (this.#rec.mesas[s.mod]) { s.amb.tMesas.value = this.#rec.mesas[s.mod]!; s.amb.uForcaMesas.value = (ficha.escalaMesas ?? 0) * TEMAS.dia.mesas; ficha.postos.forEach(([x, y], n) => s.amb.uMesas.value[n]!.set(x, -y, 1)); }
    if (forma) c.add(malha(forma.telas, new THREE.MeshBasicMaterial({ map: this.#apagada.t, toneMapped: false, clippingPlanes: [s.plano] })));
    for (const [nome, f] of Object.entries(partes)) {
      if (nome === 'vidro') { const v = malha(f, this.#vidraca(s.plano)); v.renderOrder = 2; c.add(v); }
      if (nome.startsWith('q_')) c.add(this.#parede(s, nome, f, s.mod));
      const tela = { t_telao: [1280, 711], t_jogo: [800, 454] }[nome]; if (tela) { const q = this.#quadro(nome, tela[0]!, tela[1]!); if (nome === 't_jogo') D.pintar(q, 'jogo', D.jogo); c.add(malha(f, new THREE.MeshBasicMaterial({ map: q.t, toneMapped: false, clippingPlanes: [s.plano] }))); }
    }
    if (s.mod === 'oficina') { this.#oficina = new Oficina({ corpo: c, centro: new THREE.Vector3(s.centro[0], 0, s.centro[1]), plano: s.plano, partes, ficha: FICHAS.oficina, material: p.m, gente: this.#gente.pessoas, calmo: this.olho.calmo, paredes: (altas) => { s.alto = altas; } }); mudarOficina(this.#oficina.exposta); this.#marcaDaOficina = ''; }
    if (s.numero !== null) ficha.postos.forEach((_, n) => { // cadeira e caneca ficam soltas: a pessoa mexe nelas
      const mesa = `${s.numero}-${n}`, telas = ficha.telas[n]!, [x, y, z, giro, cor] = ficha.xicaras?.[n] ?? [0, 0, 0, 0, 'branco'], cadeira = new THREE.Group(), xicara = this.#gente.vida.xicaraDaMesa(s.centro[0] + x, z, s.centro[1] - y, giro, cor), f = partes[`cadeira${n}`]!;
      cadeira.add(malha({ g: daMesa(f.g, n), matriz: f.matriz }, p.m)); c.add(cadeira); this.#gente.cadeiras.set(mesa, { g: cadeira, recuo: 0, rumo: this.#posto(s, n)!.rumo }); this.#gente.mesas.set(mesa, { xicara, lados: telas.length > 2 ? [-1, 1] : telas[1]?.tipo === 'note' ? [-1] : [1] }); this.#xicaras.set(mesa, xicara);
    });
    if (canto) this.#porCanto(s, canto);
  }
  #parede(s: Sala, nome: string, f: Forma, mod: Modulo): THREE.Mesh {
    const [w, h] = { q_planta: [1056, 614], q_agora: [1056, 614], q_parede: [2048, 475], q_mural: [1056, 614], q_espelho: [660, 360], q_espelho2: [660, 360], q_robo: [1470, 590], q_esbocos: [1500, 448], q_cartoes: [1536, 558], q_plantaGrande: [1536, 576] }[nome] ?? [1408, 614];
    const q = this.#quadro(`${s.chave}:${nome}`, w!, h!), m = new THREE.MeshBasicMaterial({ map: q.t, lightMap: this.#rec.luzes[mod] ?? null, clippingPlanes: [s.plano] }); m.userData.quadro = mod; return malha(f, m);
  }
  /** O canto do time é um módulo à parte, com a sua própria luz: troca quando a sala muda de departamento. */
  #porCanto(s: Sala, qual: Canto): void {
    const partes = this.#rec.partes.cantos; if (!partes?.[`canto_${qual}`] || !s.corpo || s.canto?.qual === qual) return; this.#tirarCanto(s); const g = new THREE.Group(), p = pele(s.plano, { ...s.amb, uForcaMesas: { value: 0 } }); g.add(malha(partes[`canto_${qual}`]!, p.m));
    const quadro = ({ produto: 'q_cartoes', arquitetura: 'q_plantaGrande' } as Partial<Record<Canto, string>>)[qual]; if (quadro) g.add(this.#parede(s, quadro, partes[quadro]!, 'cantos')); s.corpo.add(g); s.canto = { qual, g, pele: p }; this.#mudou = true;
  }
  #tirarCanto(s: Sala): void { s.canto?.g.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose(); }); s.canto?.g.removeFromParent(); s.canto = null; }
  #xicaras = new Map<string, Xicara>();
  #derrubar(s: Sala): void {
    for (const [mesa, x] of this.#xicaras) if (mesa.startsWith(`${s.numero}-`)) { x.o.removeFromParent(); this.#xicaras.delete(mesa); this.#gente.cadeiras.delete(mesa); this.#gente.mesas.delete(mesa); }
    s.corpo?.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose(); }); for (const n of this.#quadros.keys()) if (n.startsWith(`${s.chave}:`)) { this.#quadros.get(n)!.t.dispose(); this.#quadros.delete(n); } this.#cena.remove(s.g); s.placa.remove(); this.#salas.delete(s.chave);
  }
  #quadro(nome: string, w: number, h: number): Quadro { let q = this.#quadros.get(nome); if (!q) this.#quadros.set(nome, (q = D.quadro(w, h))); return q; }

  // ---------- dia e noite, e sala apagada
  async tema(noite: boolean): Promise<void> { if (noite === this.#noite) return; this.#noite = noite; const k = noite ? 'noite' : 'dia'; this.#luzes[k] ??= await luzes(noite); if (this.#noite === noite) this.#vestir(); }
  #vestir(): void {
    const t = TEMAS[this.#noite ? 'noite' : 'dia'], n = parseInt(t.ceu.slice(1), 16); nevoa.uCeu.value.set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); nevoa.uNoite.value = this.#noite ? 1 : 0; this.#chao.parentElement!.style.background = t.ceu;
    this.#hemi.color.set(t.hemi[0]); this.#hemi.groundColor.set(t.hemi[1]); this.#hemi.intensity = t.hemi[2]; this.#sol.color.set(t.sol[0]); this.#sol.intensity = t.sol[1]; this.#sol.position.set(t.sol[2][0], t.sol[2][1], t.sol[2][2]); this.#contra.color.set(t.contra[0]); this.#contra.intensity = t.contra[1]; this.#rua.noite(this.#noite); this.#clarear();
  }
  #clarear(): void { // sala vazia baixa um pouco a luz do teto; a mesa de quem trabalha acende a sua luminária
    const n = this.#noite, t = TEMAS[n ? 'noite' : 'dia'], mapas = this.#luzes[n ? 'noite' : 'dia']; if (!mapas) return; Object.assign(mapas, n === this.#rec.luzDeNoite ? this.#rec.luzes : {});
    const por = (m: THREE.MeshBasicMaterial, mod: Modulo, vazia: boolean) => { const f = FICHAS[mod], mapa = mapas[mod] ?? null; if (!m.lightMap !== !mapa) m.needsUpdate = true; m.lightMap = mapa; m.lightMapIntensity = Math.PI * (n ? f.escalaNoite : f.escala) * (mod === 'terreno' ? t.rua : t.forca) * (vazia ? 0.92 : 1); m.color.set(vazia ? '#e6e9f4' : mod === 'terreno' && n ? '#b4c0ec' : '#fff'); };
    for (const { p, mod } of this.#predio) por(p.m, mod, false); por(this.#terreno.m, 'terreno', false);
    for (const s of this.#salas.values()) {
      s.espera?.material.color.set(n ? '#343b4d' : '#8d929b'); if (!s.corpo) continue; const vazia = s.chave !== OFIC && !this.#temGente(s); s.amb.uFita.value = vazia ? 0.7 : 1;
      for (const [p, mod] of [[s.pele, s.mod], [s.canto?.pele, 'cantos']] as const) if (p) { por(p.m, mod, vazia); p.ligado.value = vazia ? 0.6 : 1; }
      s.corpo.traverse((o) => { if (o instanceof THREE.Mesh) { const m = o.material as THREE.MeshBasicMaterial; if (m.userData.quadro) por(m, m.userData.quadro as Modulo, vazia); } }); for (const c of s.amb.uCorMesas.value) c.copy(APAGADA);
    }
    for (const p of this.#postos.values()) {
      const [sala, mesa] = p.chave.split('-'), s = this.#salas.get(sala!), { luz } = APARENCIA[p.visual.estado], sentado = this.#gente.pessoas.get(p.agente.id)?.aqui?.mesa === p.chave, chama = luz === 'chamando' && sentado; if (!s?.corpo) continue;
      s.amb.uCorMesas.value[Number(mesa)]?.copy(chama ? CHAMA : luz === 'acesa' && sentado ? ACESA : APAGADA);
      if (chama && !p.farol) { p.farol = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.#brilho, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false })); p.farol.renderOrder = 5; this.#cena.add(p.farol); } if (p.farol) { p.farol.visible = chama; const [x, z] = this.#posto(s, Number(mesa))!.em(-0.1, 0); p.farol.position.set(x, 1.35, z); }
    }
  }
  #temGente(s: Sala): boolean { return s.ativos > 0 || s.precisa || [...this.#gente.pessoas.values()].some((p) => p.aqui?.sala === s.chave); }

  // ---------- lugares e rotas
  #entrada(s: Sala): Passagem[] { const f = s.frente ? 1 : -1, n = PORTA[s.chave], x = n === undefined ? s.centro[0] - 0.15 : FICHAS.predio.portas.sala[n]!; return [[x, CORREDOR, true], [x, CORREDOR + f * 1.9]]; }
  /** Medidas da mesa. "em" leva um ponto dela para o mundo: quem senta fica em x = 0,60, com a tela em x negativo. */
  #posto(s: Sala, mesa: number): { rumo: number; em: (x: number, y: number) => [number, number]; lado: (x: number, z: number) => 1 | -1 } | null {
    const pos = FICHAS[s.mod as 'direcao'].postos[mesa]; if (!pos) return null; const [X, Y, giro = 0] = pos, a = (giro * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), [cx, cz] = s.centro;
    return { rumo: a - Math.PI / 2, em: (x, y) => [cx + X + x * c - y * n, cz - Y - x * n - y * c], lado: (x, z) => ((cz - z - Y) * c - (x - cx - X) * n < 0 ? -1 : 1) };
  }
  #mesa(s: Sala, mesa: number): Lugar | null {
    const d = this.#posto(s, mesa); if (!d) return null; const no = (x: number, y: number): Passagem => [s.centro[0] + x, s.centro[1] - y], feita = FICHAS[s.mod as 'direcao'].rotas?.[s.frente ? '1' : '-1'][mesa], [x, z] = d.em(0.6, 0);
    const r = feita ? feita.map(([a, b]) => no(a, b)) : [no(1.2, -1.95), no(2.75, -1.45), no(2.85, -0.5), d.em(0.78, -0.62)]; return { rota: [...this.#entrada(s), ...r], x, z, rumo: d.rumo, clipe: 'digitando', sala: s.chave, mesa: `${s.numero}-${mesa}` };
  }
  #descanso(n: number): Lugar {
    const l = FICHAS.lugares[n]!, s = l.sala === null ? null : this.#salas.get({ 6: CAFE, 7: TREINO, 8: OFIC }[l.sala])!, [cx, cz] = s?.centro ?? [0, 0], rota = l.rota.map(([a, b], i): Passagem => [cx + a, cz - b, s === null && i === 0]);
    return { rota: s ? [...this.#entrada(s), ...rota] : rota, x: cx + l.x, z: cz - l.y, y: l.alto ?? 0, rumo: rumoDe(l.giro), clipe: l.pose, sala: s?.chave ?? null, vaga: n, ...(l.roda ? { roda: l.roda } : {}), ...(l.faz ? { faz: l.faz } : {}), ...(l.lado === undefined ? {} : { lado: l.lado }), ...(l.alvo ? { alvo: new THREE.Vector3(cx + l.alvo[0], l.alvo[2], cz - l.alvo[1]) } : {}) };
  }
  #visita(p: Posto): Lugar | null {
    const [sala, mesa] = p.chave.split('-'), s = this.#salas.get(sala!), l = s && this.#mesa(s, Number(mesa)); if (!s || !l) return null; const d = this.#posto(s, Number(mesa))!, ponta = l.rota.at(-1)!, [x, z] = d.em(0.96, 0.88 * d.lado(ponta[0], ponta[1]));
    return { rota: l.rota, x, z, rumo: Math.atan2(l.x - x, l.z - z), clipe: 'em-pe-falando', sala: s.chave, visita: p.chave, olha: [l.x, l.z] };
  }

  // ---------- o estado do escritório vira cena
  atualizar(props: PropsCena): void {
    this.#props = props; this.olho.calmo = props.movimentoReduzido; const { estado } = props, agora = props.agora(), ja = this.#primeira || props.movimentoReduzido, m = lugares(Object.values(estado.agentes));
    const ocupadas = new Map<number, DepartamentoId>(); for (const a of m.values()) if (!ocupadas.has(a.sala!)) ocupadas.set(a.sala!, a.departamentoDaSala ?? a.departamento);
    const relogio = performance.now(); for (const s of this.#salas.values()) if (s.numero !== null) s.vaziaDesde = ocupadas.has(s.numero) ? null : (s.vaziaDesde ?? relogio);
    this.#ajustarAnexos(ocupadas.keys());
    for (const s of this.#salas.values()) {
      const dep = s.numero === null || s.numero === 0 ? null : (ocupadas.get(s.numero) ?? undefined); if (s.numero) this.#erguer(s, dep ? tapeteDe(dep) : LIVRE, cantoDe(dep ?? null)); if (ja) s.plano.constant = this.#ate(s);
      const daqui = [...m.values()].filter((a) => a.sala === s.numero); s.ativos = daqui.filter((a) => grupoDe(a) === 'trabalhando').length; s.precisa = daqui.some((a) => APARENCIA[a.estado].luz === 'chamando');
      const { idioma } = props, fixo = { [TELAO]: { pt: 'Reunião', en: 'Meeting room' }, [CAFE]: { pt: 'Convivência', en: 'Lounge' }, [TREINO]: { pt: 'Academia', en: 'Gym' }, [OFIC]: { pt: 'Oficina', en: 'Workshop' } }[s.chave], nome = (fixo ?? (dep === 'direcao' ? SESSOES : DEPARTAMENTOS[dep ?? 'direcao'].nome))[idioma], passagem = s.chave === TELAO ? encontros(estado)[0]?.situacao : undefined, marca = `${dep === undefined ? '' : nome}|${s.ativos}|${s.precisa}|${passagem ?? ''}|${idioma}`;
      if (s.placa.dataset.marca !== marca) { s.placa.dataset.marca = marca; const b = document.createElement('b'); b.textContent = String(s.ativos); const i = document.createElement('i'); if (passagem) i.textContent = TEXTO_DA_SITUACAO[passagem][idioma]; s.placa.replaceChildren(nome, ...(s.ativos ? [b] : []), ...(passagem ? [i] : [])); s.placa.classList.toggle('cena__placa--chama', s.precisa); s.placa.classList.toggle('cena__placa--andamento', passagem === 'em_andamento'); delete s.placa.dataset.tam; } s.placa.hidden = dep === undefined;
    }
    const vistos = new Set<string>();
    for (const a of m.values()) {
      vistos.add(a.id); let p = this.#postos.get(a.id); const chave = `${a.sala}-${a.mesa}`, sala = this.#salas.get(String(a.sala)), l = sala && this.#mesa(sala, a.mesa!); if (!l || !sala) continue;
      if (!p) { p = this.#postoNovo(a, chave); this.#postos.set(a.id, p); }
      const trocou = p.chave !== chave; p.agente = a; if (trocou) { this.#desligar(p); p.chave = chave; } const nome = nomeDe(a, props.idioma); if (p.nome.textContent !== nome) { p.nome.textContent = nome; p.tam = null; }
      let g = this.#gente.pessoas.get(a.id);
      if (!g) {
        const modelo = modeloDe(a); if (!this.#rec.corpos[modelo]) continue; // o corpo ainda não chegou: chegou() volta aqui
        g = this.#gente.criar(a.id, modelo, (sorteDe(a.id) % 97) / 17); if (ja || this.#chegando) this.#gente.por(g, l); else this.#entrar(g, l);
        if (this.#chegando && !ja) { this.#gente.esmaecer(0, 0.001)(g, 1); g.fila = [this.#gente.esmaecer(1, 0.4)]; }
      }
      else if (trocou) { if (ja) this.#gente.por(g, l); else { g.fila = [this.#gente.esmaecer(0)]; g.fila.push(this.#gente.fazer((q) => this.#entrar(q, l))); } }
    }
    for (const [id, p] of this.#postos) if (!vistos.has(id)) { this.#desligar(p); p.farol?.removeFromParent(); p.farol = null; p.nome.remove(); p.central.t.dispose(); this.#postos.delete(id); }
    for (const g of [...this.#gente.pessoas.values()]) if (!vistos.has(g.id) && !g.fila.includes(this.#fim)) this.#embora(g, estado.saidas.some((s) => s.id === g.id && s.motivo === 'terminou'), ja);
    if (this.#primeira || this.#chegando) this.#preparar(); this.#mudou = true; this.#primeira = false; this.#quadrosDaParede(); this.#mostrarNaOficina(); this.#enquadrar(props); this.#seguirVisual(agora);
  }
  #marcaDaOficina = '';
  #mostrarNaOficina(): void { const { estado, idioma } = this.#props, l = Object.values(estado.agentes).filter((a) => a.sala !== null), marca = JSON.stringify([idioma, l.map((a) => [a.id, a.titulo, a.estado, a.alvo, a.detalhe])]); if (!this.#oficina || marca === this.#marcaDaOficina) return; this.#marcaDaOficina = marca; this.#oficina.mostrar(l, idioma); }
  #chegando = false;
  /** Chegou mais um pedaço da cena: quem já trabalhava aparece à mesa, e a sala de lazer se ergue. */
  chegou(): void {
    if (!this.#props) return;
    for (const s of this.#salas.values()) if (!s.corpo && this.#rec.partes[s.mod]) { this.#erguer(s, TAPETE[s.mod] ?? LIVRE, s.numero ? 'neutro' : null); if (!this.#props.movimentoReduzido) s.plano.constant = 0.1; } // já com o piso: embaixo dele o terreno é preto
    this.#chegando = true; try { this.atualizar(this.#props); } finally { this.#chegando = false; }
  }
  /** Colunas além das quatro salas do prédio: nascem quando enchem e somem 4 s depois de esvaziar. */
  #ajustarAnexos(ocupadas: Iterable<number>): void {
    const recentes = [...this.#salas.values()].filter((s) => s.numero !== null && s.vaziaDesde !== null && performance.now() - s.vaziaDesde < FICA_VAZIA_MS && s.numero > SALAS_DO_PREDIO).map((s) => s.numero!), quer = colunasNovas([...ocupadas, ...recentes]);
    for (const s of this.#salas.values()) s.sobra = s.numero !== null && s.numero > SALAS_DO_PREDIO + quer * 2; const aindaHa = [...this.#salas.values()].filter((s) => s.sobra).map((s) => s.numero!); this.#crescer(Math.max(quer, colunasNovas(aindaHa)));
  }
  #fim = (p: Pessoa): boolean => { this.#gente.tirar(p); return true; };
  /** Entra pela porta da sala e vai até a mesa: quem começa um trabalho curto não perde tempo na rua. */
  #entrar(g: Pessoa, l: Lugar): void { this.#soltar(g.id); const [porta, dentro] = l.rota; g.aqui = null; g.g.position.set(porta![0], 0, porta![1]); g.g.rotation.y = Math.atan2(dentro![0] - porta![0], dentro![1] - porta![1]); this.#gente.posar(g, 'em-pe', 0); g.fila = [this.#gente.fazer(() => this.#gente.esmaecer(0, 0.001)(g, 1)), this.#gente.esmaecer(1, 0.4), this.#gente.andar(l.rota.map(([x, z]) => [x, z])), ...this.#gente.ocupar(g, l)]; }
  /** Levanta, sai pela porta e some no corredor. Quem terminou leva o papel. */
  #embora(g: Pessoa, terminou: boolean, ja: boolean): void {
    this.#soltar(g.id); if (ja || !g.aqui) { this.#gente.tirar(g); return; } const rota = [...g.aqui.rota].reverse().map(([x, z]): Passagem => [x, z]); this.#gente.vida.tirarXicara(g); g.fila = [...this.#gente.deixar(g), this.#gente.andar(rota, terminou ? 'andar-carregando' : 'andar'), this.#gente.esmaecer(0, 0.6), this.#fim];
  }
  #entrarJa(g: Pessoa): void { g.recua = false; this.#gente.vida.tirarXicara(g); }
  #soltar(id: string): void { this.#passeio.delete(id); const i = this.#vagas.indexOf(id); if (i >= 0) this.#vagas[i] = null; }
  /** Disponível há mais de um minuto: vai descansar. Voltou a trabalhar: aparece na porta da sala e senta. Quem precisa de você nunca sai da mesa. */
  #descansar(agora: number): void {
    if (this.#props.movimentoReduzido || !this.#rec.completo) return;
    for (const p of this.#postos.values()) {
      const g = this.#gente.pessoas.get(p.agente.id), parado = p.agente.estado === 'ocioso' && agora - Date.parse(p.agente.estadoDesde) > DESCANSA_DEPOIS_MS, fora = this.#passeio.has(p.agente.id); if (!g || parado === fora) continue;
      if (parado && g.aqui?.mesa && this.#andando() < 3) { const n = this.#vagas.indexOf(null); if (n < 0) continue; this.#vagas[n] = p.agente.id; this.#passeio.set(p.agente.id, { troca: sorte(30, 90), vaga: n, visitando: null, cafe: false, cafeAte: 0 }); this.#levar(g, this.#descanso(n)); }
      if (!parado && fora) { const s = this.#salas.get(String(p.agente.sala)), l = s && this.#mesa(s, p.agente.mesa!); if (l) { this.#soltar(p.agente.id); this.#entrarJa(g); g.fila = [this.#gente.esmaecer(0, 0.4), this.#gente.fazer((q) => this.#entrar(q, l))]; } }
    }
  }
  /** Quem está fora da mesa descansando: vaga reservada e quando muda de lugar. */
  #passeio = new Map<string, { troca: number; vaga: number; visitando: string | null; cafe: boolean; cafeAte: number }>();
  #andando(): number { return [...this.#passeio.keys()].filter((id) => (this.#gente.pessoas.get(id)?.fila.length ?? 0) > 0).length; }
  #levar(g: Pessoa, l: Lugar, depois: Passo[] = [], comXicara = false): void {
    const A = g.aqui?.rota ?? l.rota.slice(0, 1), B = l.rota; let k = 0; while (k < A.length && k < B.length && Math.hypot(A[k]![0] - B[k]![0], A[k]![1] - B[k]![1]) < 0.02) k++; // dentro da mesma sala não precisa voltar ao corredor
    const rota = k > 2 ? [...A.slice(k - 1).reverse(), ...B.slice(k)] : [...[...A].reverse(), ...B]; if (!comXicara) this.#gente.vida.tirarXicara(g); g.fila = [...this.#gente.deixar(g), this.#gente.andar(rota), ...this.#gente.ocupar(g, l), ...depois];
  }
  /** De tempos em tempos quem está livre muda de lugar, pega café ou visita alguém; no máximo três andando. */
  #passear(dt: number): void {
    const lugar = (n: number) => FICHAS.lugares[n]!, maosLivres = (n: number) => lugar(n).pose === 'sentado';
    for (const [id, q] of this.#passeio) {
      const g = this.#gente.pessoas.get(id); if (!g || g.fila.length || !g.aqui) continue; if (g.xicara && this.#t > q.cafeAte) g.acabou = true; if ((q.troca -= dt) > 0) continue; q.troca = sorte(8, 25); if (this.#andando() >= 3) continue;
      const livres = this.#vagas.flatMap((v, n) => (v === null ? [n] : [])), completa = (n: number) => FICHAS.lugares.some((o, m) => m !== n && this.#gente.pessoas.get(this.#vagas[m] ?? '')?.aqui && ((o.roda && o.roda === lugar(n).roda) || (o.faz && o.faz === lugar(n).faz) || (o.pose === 'pebolim' && lugar(n).pose === 'pebolim'))), reservar = (n: number) => { this.#vagas[q.vaga] = null; this.#vagas[n] = id; q.vaga = n; };
      const mudar = () => { const n = um(livres.flatMap((v) => (completa(v) ? [v, v, v] : [v]))); if (n === undefined) return false; reservar(n); this.#levar(g, this.#descanso(n)); return true; };
      const cafe = () => {
        if ([...this.#passeio.values()].some((o) => o.cafe)) return false; if (!maosLivres(q.vaga)) { const n = um(livres.filter(maosLivres)); if (n === undefined) return false; reservar(n); }
        q.cafe = true; this.#levar(g, this.#descanso(FICHAS.lugares.findIndex((l) => l.faz === 'cafe')), [this.#gente.esperar(3.7), this.#gente.fazer((o) => { q.cafe = false; q.cafeAte = this.#t + sorte(50, 90); this.#gente.vida.darXicara(o); this.#levar(o, this.#descanso(q.vaga), [], true); })]); return true;
      };
      const visitar = () => {
        const alvo = um([...this.#postos.values()].filter((o) => APARENCIA[o.agente.estado].luz === 'acesa' && o.agente.sala !== 0 && this.#gente.pessoas.get(o.agente.id)?.aqui?.mesa === o.chave && ![...this.#passeio.values()].some((v) => v.visitando === o.chave))), l = alvo && this.#visita(alvo); if (!l) return false;
        q.visitando = alvo.chave; this.#levar(g, l, [this.#gente.esperar(sorte(9, 15)), this.#gente.fazer((o) => { q.visitando = null; this.#levar(o, this.#descanso(q.vaga)); })]); return true;
      };
      const r = Math.random(); if (r < 0.45 ? mudar() || visitar() || cafe() : r < 0.72 ? cafe() || mudar() || visitar() : visitar() || mudar() || cafe()) q.troca = sorte(40, 120);
    }
  }

  // ---------- mesa de cada agente
  #postoNovo(a: Agente, chave: string): Posto {
    const nome = document.createElement('button'); nome.type = 'button'; nome.tabIndex = -1; nome.className = 'cena__nome'; nome.onclick = () => this.#props.aoSelecionar(a.id); this.#chao.append(nome);
    return { agente: a, visual: new Visual(a.estado, this.#props.agora()), chave, farol: null, telas: [], central: D.quadro(640, 360), arquivo: null, nome, tam: null, passo: 0.006 + (sorteDe(a.id) % 5) * 0.003 };
  }
  #ligar(p: Posto): void {
    const [sala, mesa] = p.chave.split('-'), s = this.#salas.get(sala!); if (!s?.corpo || p.telas.length) return; const partes = this.#rec.partes[s.mod]!;
    p.telas = FICHAS[s.mod as 'direcao'].telas[mesa!]!.map((t) => { const mat = new THREE.MeshBasicMaterial({ toneMapped: false, clippingPlanes: [s.plano], polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), m = malha(partes[t.nome]!, mat); m.visible = false; s.corpo!.add(m); return { t, m, mat }; });
  }
  #desligar(p: Posto): void { for (const { m, mat } of p.telas) { m.removeFromParent(); if (mat.map?.userData.copia) mat.map.dispose(); mat.dispose(); } p.telas = []; }
  #seguirVisual(agora: number): void { // segura cada visual pelo tempo mínimo do contrato
    for (const p of this.#postos.values()) {
      if (p.visual.seguir(p.agente.estado, agora)) this.#mudou = true; const g = this.#gente.pessoas.get(p.agente.id), v = APARENCIA[p.visual.estado], sentado = g?.aqui?.mesa === p.chave; if (g) this.#gente.animar(g, v.animacao, this.#props.movimentoReduzido);
      this.#ligar(p); const acesa = sentado && v.tela !== 'apagada';
      if (acesa) { const { idioma } = this.#props; D.pintar(p.central, [nomeDe(p.agente, idioma), p.agente.estado, p.agente.alvo, p.agente.detalhe, idioma, Math.floor((agora - Date.parse(p.agente.estadoDesde)) / (agora - Date.parse(p.agente.estadoDesde) < 60_000 ? 5000 : 60_000))].join('|'), (c) => D.telaCentral(c, p.agente, idioma, agora)); }
      p.telas.forEach(({ t, m, mat }, k) => { const liga = acesa && (t.tipo === 'centro' || v.luz === 'acesa'); m.visible = liga; if (!liga) return; if (t.tipo === 'centro') { if (mat.map !== p.central.t) { mat.map = p.central.t; mat.needsUpdate = true; } } else if (!mat.map) { mat.map = this.#codigos[(sorteDe(p.agente.id) + k) % 4]!.t.clone(); mat.map.userData.copia = true; mat.map.repeat.set(1, Math.min(0.95, (0.5 * t.h) / t.w)); mat.map.offset.y = (k * 0.47 + p.passo * 40) % 1; mat.needsUpdate = true; } });
      p.nome.className = `cena__nome${v.luz === 'chamando' ? ' cena__nome--chama' : v.luz === 'acesa' ? ' cena__nome--acesa' : ''}${p.agente.id === this.#props.selecionadoId ? ' cena__nome--sel' : ''}`;
    }
  }
  #acenderGlobos(): void {
    const m = new THREE.Matrix4(), cor = new THREE.Color(), longe = THREE.MathUtils.clamp(this.olho.camera.position.distanceTo(this.olho.controle.target) / 24, 1, 3.2); let i = 0;
    for (const p of this.#postos.values()) {
      const [sala, mesa] = p.chave.split('-'), s = this.#salas.get(sala!), d = s && this.#posto(s, Number(mesa)); if (!s?.corpo || !d || s.plano.constant < 1 || i >= 80) continue;
      const luz = APARENCIA[p.visual.estado].luz, [x, z] = s.mod === 'direcao' ? d.em(-0.55, -1.12) : d.em(-0.36, -0.78), k = luz === 'chamando' && !this.#props.movimentoReduzido ? 0.8 + 0.2 * Math.sin((this.#t * Math.PI * 2) / 1.6) : 1; if (p.farol?.visible) p.farol.scale.setScalar(Math.max(2.4, longe * 1.5) * k);
      cor.set(luz === 'apagada' ? '#d9d6ce' : luz === 'chamando' ? '#f2a31b' : '#ffd38a'); if (luz === 'fraca') cor.lerp(new THREE.Color('#d9d6ce'), 0.55); if (luz === 'apagada' && this.#noite) cor.multiplyScalar(0.3); cor.multiplyScalar(k);
      m.makeScale(longe, longe, longe).setPosition(x, 1.62, z); this.#globos.setMatrixAt(i, m); this.#globos.setColorAt(i, cor); m.makeTranslation(x, 1.6, z); this.#hastes.setMatrixAt(i, m); i++;
    }
    this.#globos.count = this.#hastes.count = i; this.#globos.instanceMatrix.needsUpdate = this.#hastes.instanceMatrix.needsUpdate = true; if (this.#globos.instanceColor) this.#globos.instanceColor.needsUpdate = true;
  }

  // ---------- quadros: só o que está no estado
  #quadrosDaParede(): void {
    const { estado, idioma } = this.#props, todos = Object.values(estado.agentes), marca = JSON.stringify([idioma, todos.map((a) => [a.id, a.titulo, a.sala, a.mesa, a.estado, a.alvo, a.detalhe]), estado.saidas.map((s) => s.id)]);
    const planta = (): SalaNaPlanta[] => [...this.#salas.values()].map((s) => ({ nome: s.placa.hidden ? '' : (s.placa.dataset.marca ?? '').split('|')[0]!, col: Math.round((s.centro[0] + 13.68) / PASSO), lin: s.centro[1] > 0 ? 1 : 0, ativa: s.ativos > 0, mesas: FICHAS[s.mod as 'direcao'].postos.map(([x, y], n) => { const a = todos.find((q) => q.sala === s.numero && q.mesa === n); return { x, y, estado: !a ? 'vaga' as const : APARENCIA[a.estado].luz === 'acesa' ? 'acesa' as const : APARENCIA[a.estado].luz === 'chamando' ? 'chamando' as const : 'quieta' as const }; }) })).concat({ nome: idioma === 'pt' ? 'Recepção' : 'Reception', col: 0, lin: 1, ativa: false, mesas: [] });
    for (const [nome, q] of this.#quadros) {
      const [sala, qual] = nome.split(':');
      if (nome === 't_telao') D.pintar(q, marca, (g) => { const e = encontros(estado)[0]; if (e?.situacao === 'em_andamento') D.telaoDaPassagem(g, e, idioma); else D.telaoDaDaily(g, estado, idioma); });
      else if (qual === 'q_robo') D.pintar(q, idioma, (g) => projeto(g, idioma));
      else if (qual === 'q_esbocos') D.pintar(q, idioma, (g) => esbocos(g, idioma));
      else if (qual === 'q_cartoes') D.pintar(q, marca, (g) => D.cartoes(g, estado, idioma));
      else if (qual?.startsWith('q_espelho')) D.pintar(q, 'espelho', D.espelho);
      else if (qual === 'q_arquitetura') D.pintar(q, idioma, (g) => D.arquitetura(g, idioma, D.PAPEL_AZUL));
      else if (qual === 'q_planta' || qual === 'q_mural' || qual === 'q_plantaGrande') D.pintar(q, marca, (g) => D.planta(g, planta(), COLUNAS + this.#colunas, idioma, D.PAPEL_AZUL));
      else if (qual === 'q_agora') D.pintar(q, marca, (g) => D.agoraMesmo(g, todos, idioma, D.PAPEL_AZUL));
      else if (qual === 'q_parede') D.pintar(q, marca, (g) => D.tarefas(g, estado, idioma));
      else if (qual === 'q_lousa') D.pintar(q, marca, (g) => (Number(sala) % 2 ? D.agoraMesmo(g, todos.filter((a) => a.sala === Number(sala)), idioma, D.LOUSA) : D.tarefas(g, estado, idioma)));
    }
  }

  // ---------- câmera
  #ate(s: Sala): number { return s.sobra ? -0.2 : s.frente && !s.alto ? FRENTE : ALTO; }
  #cantos(s: Sala, alto: number): THREE.Vector3[] { const [x, z] = s.centro; return (s.chave === TREINO ? [-6.5, 2.75] : [-4.7, 4.65]).flatMap((a) => [-3.7, s.chave === OFIC ? 5.1 : 3.6].flatMap((b) => [0, b < 0 ? alto : 0].map((y) => new THREE.Vector3(x + a, y, z + b)))); }
  #margens(comCartao: boolean) { const l = this.#gl.domElement.clientWidth || 1, h = this.#gl.domElement.clientHeight || 1, largo = l > 1000; return { esquerda: largo ? Math.min(320, l * 0.24) / l : 0.03, direita: largo && comCartao ? 380 / l : 0.03, cima: 84 / h, baixo: 76 / h }; }
  #enquadrar(props: PropsCena, forca = false): void {
    const { vista, salaEmFoco, selecionadoId } = props, p = selecionadoId === null ? null : this.#postos.get(selecionadoId), quem = p && this.#gente.pessoas.get(p.agente.id), solto = quem && (!quem.aqui || !quem.aqui.mesa);
    const existem = [...this.#salas.values()].filter((s) => !s.sobra), marca = `${vista}|${salaEmFoco}|${selecionadoId}|${vista === 'andar' ? this.#colunas : p?.chave}|${vista === 'mesa' && !quem}`; if (marca === this.#vistaAtual && !forca) return;
    const primeira = this.#vistaAtual === ''; this.#vistaAtual = marca; const m = this.#margens(selecionadoId !== null); const calmo = this.olho.calmo; if (primeira || forca) this.olho.calmo = true; let v: Vista;
    const perto = (alvo: THREE.Vector3, rumo = -Math.PI / 2): Vista => { // quem senta do outro lado da ilha é visto pela frente da sala, com a tela à mostra
      const g = THREE.MathUtils.radToDeg(rumo + Math.PI / 2), r = THREE.MathUtils.degToRad(Math.cos(rumo + Math.PI / 2) < 0 ? 118 - (g - 180) : 32 - g * 0.4); return { alvo, pos: alvo.clone().add(new THREE.Vector3(4.43 * Math.cos(r), 2.35, 4.43 * Math.sin(r))) };
    };
    if (vista === 'mesa' && p && quem) { const s = this.#salas.get(p.chave.split('-')[0]!)!, l = this.#mesa(s, p.agente.mesa!); const mira = this.#posto(s, p.agente.mesa!)?.em(0.12, 0); v = solto || !l || !mira ? perto(quem.g.position.clone().setY(0.95)) : perto(new THREE.Vector3(mira[0], 0.98, mira[1]), l.rumo); if (!solto) v.pos.x = THREE.MathUtils.clamp(v.pos.x, s.centro[0] - 4.3, s.centro[0] + 4.3); if (solto) { this.olho.ir(v); this.olho.seguir(() => quem.g.position); this.olho.calmo = calmo; return; } }
    else if (vista === 'sala' && salaEmFoco !== null && this.#salas.has(String(salaEmFoco))) { const s = this.#salas.get(String(salaEmFoco))!; v = this.olho.encaixar(this.#cantos(s, s.frente ? FRENTE : ALTO), new THREE.Vector3(0.42, 0.72, 0.92), m); }
    else v = this.olho.encaixar([...existem.flatMap((s) => this.#cantos(s, s.frente ? FRENTE : ALTO)), new THREE.Vector3(RECEPCAO[0] - 4.7, 0, RECEPCAO[1] + 4.2), new THREE.Vector3(RECEPCAO[0] - 4.7, FRENTE, RECEPCAO[1] - 3.6)], new THREE.Vector3(0.33, 0.98, 0.9), m);
    this.olho.ir(v); this.olho.calmo = calmo;
  }
  medir(): void { if (this.#props) this.#enquadrar(this.#props, true); for (const p of this.#postos.values()) p.tam = null; }
  #ouvirCliques(tela: HTMLElement): void {
    const { signal } = this.#parou, daTela = new THREE.Raycaster(); let de = [0, 0];
    tela.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType !== 'mouse') return; const r = tela.getBoundingClientRect(); daTela.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.olho.camera); tela.style.cursor = acerta(daTela, 'direcao') || acerta(daTela, 'mesa') ? 'pointer' : ''; }, { signal });
    tela.addEventListener('pointerdown', (e) => { de = [e.clientX, e.clientY]; }, { signal });
    tela.addEventListener('click', (e) => {
      if (Math.hypot(e.clientX - de[0]!, e.clientY - de[1]!) > 5 || e.detail > 1) return; const r = tela.getBoundingClientRect(), raio = new THREE.Raycaster(); raio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.olho.camera);
      let melhor: string | null = null, longe = Infinity; const caixa = new THREE.Box3(), onde = new THREE.Vector3();
      for (const g of this.#gente.pessoas.values()) if (this.#postos.has(g.id)) { const { x, z } = g.g.position, mesa = g.aqui?.mesa ? 1.0 : 0.3; caixa.min.set(x - mesa, 0, z - (mesa > 0.5 ? 0.85 : 0.3)); caixa.max.set(x + mesa, 1.75, z + (mesa > 0.5 ? 0.85 : 0.3)); if (raio.ray.intersectBox(caixa, onde)) { const d = onde.distanceTo(raio.ray.origin); if (d < longe) { longe = d; melhor = g.id; } } }
      if (acerta(raio, 'direcao') || (melhor === null && acerta(raio, 'mesa'))) return tocarMesa();
      if (melhor !== this.#props.selecionadoId) this.#props.aoSelecionar(melhor);
    }, { signal });
  }

  // ---------- etiquetas: uma nunca tapa a outra, nem aparece debaixo de um painel da tela; quando não cabe, some a menos importante
  #tapadas = new WeakMap<HTMLElement, boolean>(); #vezes = 0;
  /** Pergunta ao navegador o que está por cima daquele ponto. Vale por alguns quadros, porque painel não corre. */
  #tapada(b: HTMLElement, r: readonly number[]): boolean {
    if (this.#vezes % 8 === 0 || !this.#tapadas.has(b)) { const cena = this.#chao.parentElement!, c = this.#gl.domElement.getBoundingClientRect(), y = c.top + (r[1]! + r[3]!) / 2; this.#tapadas.set(b, [r[0]! + 4, r[2]! - 4].some((x) => { const e = document.elementFromPoint(c.left + x, y); return e !== null && !cena.contains(e); })); }
    return this.#tapadas.get(b)!;
  }
  #etiquetas(): void {
    this.#vezes++; const l = this.#gl.domElement.clientWidth, h = this.#gl.domElement.clientHeight, cam = this.olho.camera, perto = cam.position.distanceTo(this.olho.controle.target) < 27, ocupado: number[][] = [], rostos: number[][] = [], v = new THREE.Vector3(), muitos = this.#postos.size > 12;
    const por = (b: HTMLElement, ponto: THREE.Vector3, tam: [number, number], obriga = false) => {
      v.copy(ponto).project(cam); if (v.z > 1 || Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.05) { b.style.visibility = 'hidden'; return; } const [w, a] = tam, cx = ((v.x + 1) / 2) * l, cy = ((1 - v.y) / 2) * h;
      const cobre = (r: number[]) => rostos.some((o) => r[0]! < o[2]! && r[2]! > o[0]! && r[1]! < o[3]! && r[3]! > o[1]!);
      for (const [dx, dy] of [[0, 0], [0, -10], [0, -22], [-w * 0.45, -4], [w * 0.45, -4], [0, -36], [-w * 0.55, -20], [w * 0.55, -20]] as const) { const x = Math.min(l - w / 2 - 4, Math.max(w / 2 + 4, cx + dx)), y = Math.min(h - 4, Math.max(a + 4, cy + dy)), r = [x - w / 2 - 3, y - a - 2, x + w / 2 + 3, y + 2]; if (ocupado.some((o) => r[0]! < o[2]! && r[2]! > o[0]! && r[1]! < o[3]! && r[3]! > o[1]!) || cobre(r)) continue; if (this.#tapada(b, r)) break; ocupado.push(r); b.style.visibility = 'visible'; b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; return; }
      if (this.#tapadas.get(b)) obriga = false; b.style.visibility = obriga ? 'visible' : 'hidden'; if (obriga) b.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px) translate(-50%,-100%)`;
    };
    // o nome fica por perto, mas nunca em cima de uma pessoa: nem da dona dele, nem da vizinha de mesa
    for (const g of this.#gente.pessoas.values()) if (g.g.visible) { const { x, y, z } = g.g.position, alto = g.aqui && g.clipe !== 'em-pe' && g.clipe !== 'telefone' ? 1.36 : 1.78; v.set(x, y + alto, z).project(cam); if (v.z > 1) continue; const cx = ((v.x + 1) / 2) * l, topo = ((1 - v.y) / 2) * h; v.set(x, y + alto - 0.62, z).project(cam); const pe = ((1 - v.y) / 2) * h, meia = Math.max(3, (pe - topo) * 0.42); rostos.push([cx - meia, topo, cx + meia, pe]); }
    const peso = (p: Posto) => (p.agente.id === this.#props.selecionadoId ? 3 : 0) + { chamando: 4, acesa: 2, fraca: 1, apagada: 0 }[APARENCIA[p.visual.estado].luz], fila = [...this.#postos.values()].filter((p) => { const luz = APARENCIA[p.visual.estado].luz, mostra = perto || luz === 'chamando' || p.agente.id === this.#props.selecionadoId || (!muitos && luz === 'acesa'); if (!mostra) p.nome.style.visibility = 'hidden'; return mostra; }).sort((a, b) => peso(b) - peso(a));
    const nome = (p: Posto, obriga = false) => { const g = this.#gente.pessoas.get(p.agente.id); if (!g) { p.nome.style.visibility = 'hidden'; return; } p.tam ??= [p.nome.offsetWidth, p.nome.offsetHeight]; por(p.nome, g.g.position.clone().setY(g.aqui && g.clipe !== 'em-pe' && g.clipe !== 'telefone' ? 1.5 : 1.9), p.tam, obriga); };
    for (const p of fila) if (APARENCIA[p.visual.estado].luz === 'chamando') nome(p, true); // quem precisa de você aparece sempre
    for (const s of this.#salas.values()) if (!s.placa.hidden && s.corpo) { const t = s.placa.dataset.tam?.split(',').map(Number) ?? [s.placa.offsetWidth, s.placa.offsetHeight]; s.placa.dataset.tam = t.join(); const [x, z] = s.centro; por(s.placa, new THREE.Vector3(x - (s.frente ? 0 : 2.6), s.frente ? 0 : s.plano.constant, s.frente ? z + 4.25 : z - 3.6), t as [number, number], true); }
    for (const p of fila) if (APARENCIA[p.visual.estado].luz !== 'chamando') nome(p);
  }

  /** Sem placa de vídeo um quadro leva segundos: a cena espera entre um e outro, para a página continuar respondendo. */
  #pesado(): boolean {
    const t = performance.now(), custo = t - this.#desenhouEm; if (this.#desenhouEm > 0 && custo > 200) this.#esperaAte = t + Math.min(custo * 2, 4000); this.#desenhouEm = 0; return t < this.#esperaAte;
  }
  #desenhouEm = 0; #esperaAte = 0;
  /** Os programas da placa compilam em paralelo antes do primeiro desenho: a página não trava ao abrir. */
  #pronto = false; #vezDePreparar = 0;
  #preparar(): void { const vez = ++this.#vezDePreparar; this.#pronto = false; this.#gl.compileAsync(this.#cena, this.olho.camera).catch(() => {}).finally(() => { if (vez === this.#vezDePreparar) this.#pronto = true; }); }
  quadro(dtBruto: number): void {
    if (!this.#props || !this.#pronto || this.#pesado()) return; const dt = Math.min(dtBruto, 0.05); this.olho.quadro(dt); this.viver(dt);
    this.#acenderGlobos(); this.#desenhouEm = performance.now(); this.#chao.hidden = deixarDesenhar({ gl: this.#gl, cena: this.#cena, camera: this.olho.camera, alvo: this.olho.controle.target }, dt); if (this.#chao.hidden) return; this.#gl.render(this.#cena, this.olho.camera); this.#etiquetas();
  }
  /** Tudo o que se mexe sozinho. Separado do desenho para o teste poder adiantar o tempo. */
  viver(dt: number): void {
    const calmo = this.#props.movimentoReduzido; this.#t += dt;
    for (const s of this.#salas.values()) {
      const ate = this.#ate(s), p = s.plano; if (p.constant !== ate) p.constant = calmo ? ate : p.constant < ate ? Math.min(ate, p.constant + dt * SOBE) : Math.max(ate, p.constant - dt * SOBE);
      if (s.sobra && p.constant <= -0.2) { this.#derrubar(s); this.#mudou = true; }
    }
    for (const [mesa, x] of this.#xicaras) x.o.visible = (this.#salas.get(mesa.split('-')[0]!)?.plano.constant ?? 0) > 1;
    const agora = this.#props.agora(); if (agora - this.#ultimoRelogio > 500 || agora < this.#ultimoRelogio) { this.#ultimoRelogio = agora; this.#seguirVisual(agora); this.#descansar(agora); const { agentes } = this.#props.estado; this.#ajustarAnexos(Object.values(agentes).flatMap((a) => (a.sala === null ? [] : [a.sala]))); }
    if (this.#mudou) { this.#mudou = false; this.#clarear(); this.#seguirVisual(agora); }
    if (!calmo) this.#passear(dt); this.#gente.passo(dt, this.#t, calmo); if (!calmo) { this.#rua.andar(dt); this.#oficina?.passo(dt); for (const p of this.#postos.values()) for (const { mat, m } of p.telas) if (m.visible && mat.map?.userData.copia) mat.map.offset.y = (mat.map.offset.y + dt * p.passo) % 1; }
  }
  /** O que cada pessoa está fazendo, para conferir no teste. */
  resumo(): string[] { return [...this.#gente.pessoas.values()].map((p) => `${p.aqui ? (p.aqui.olha ? 'visita' : (p.aqui.faz ?? p.aqui.roda ?? (p.aqui.mesa ? 'mesa' : p.aqui.clipe))) : 'andando'}`); }
  destruir(): void { this.#parou.abort(); mudarOficina(null); this.#oficina?.destruir(); this.olho.destruir(); this.#gente.destruir(); this.#chao.replaceChildren(); this.#cena.clear(); for (const q of this.#quadros.values()) q.t.dispose(); }
}
