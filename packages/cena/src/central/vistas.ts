import { DEPARTAMENTOS, nomeDe } from '@firma/contrato';
import type { Agente } from '@firma/contrato';
import * as THREE from 'three';
import { modeloDe } from '../motor/recursos.ts';
import { Tracos, apagar, letreiros, mancha, pontos, prende } from './luz.ts';
import type { Cor, Letreiro, P3, Ponto, Risco } from './luz.ts';
import { Malote } from './malote.ts';
import { COR_DO_TOM } from './nucleo.ts';
import { limites } from './palco.ts';
import type { Cartao, Palco, Vista } from './palco.ts';
import { Folha, fonte, icone, largura, linhas, medida, placaDeNome, sinal, vidro } from './papel.ts';
import type { Pena } from './papel.ts';
import { pessoaDeLuz } from './pessoa.ts';
import { MESA, MESA_DO_CHEFE, arestas, tomDe } from './planta.ts';
import type { Posto } from './planta.ts';
import { TEXTOS_DE_LUZ } from './textos.ts';
import type { Lista, VistaDaCentral } from './tipos.ts';

// O que a Central sabe abrir. Cada vista monta as suas peças uma vez; o palco cuida de nascer, girar e sumir.
const { PI, sin, cos, min, max, floor } = Math;
type De<T extends VistaDaCentral['tipo']> = Extract<VistaDaCentral, { tipo: T }>;
const CLARO = '#e6edff', FRACO = '#cbd9ff', titulo = (x: Pena, texto: string) => fonte(x, 800, 20).fillText(texto, 18, 30);
const corDaQuina = (cor: Cor): Cor => (cor === 'azul' ? 'claro' : cor);

export function montarVista(p: Palco, v: Vista, d: VistaDaCentral): void {
  switch (d.tipo) {
    case 'repouso': return repouso(p, v, d);
    case 'agente': return agente(p, v, d);
    case 'predio': return predio(p, v, d);
    case 'lista': return lista(p, v, d);
    case 'quadro': return quadro(p, v, d);
    case 'arquitetura': return arquitetura(p, v);
    case 'malote': return malote(p, v);
  }
}
/** Troca só os dados, sem refazer a vista. Devolve false quando é preciso montar de novo. */
export function atualizarVista(p: Palco, v: Vista, d: VistaDaCentral): boolean {
  if (d.tipo === 'malote') return true;
  if (d.tipo !== 'agente' || v.dados.tipo !== 'agente') return JSON.stringify(v.dados) === JSON.stringify(d) && (d.tipo !== 'predio' || v.quem === p.quem);
  if (v.dados.id !== d.id || v.dados.animacao !== d.animacao || v.dados.linha.tom !== d.linha.tom) return false;
  if (JSON.stringify(v.dados) !== JSON.stringify(d)) cartaoDoAgente(p, v, d); return true;
}

/** Dois vidros em profundidades diferentes e, na beira da mesa, um cartão para cada coisa que abre. */
function repouso(p: Palco, v: Vista, { mesas, saidas, fichas }: De<'repouso'>): void {
  const { W, H, k } = p; if (p.retrato || W < 1080) return; const w = 288 * max(k, 0.92), x = min(W * 0.355, 540), topo = H / 2 - max(136 * k, 126), c: Cartao[] = [];
  const painel = (l: Lista, lado: 1 | -1, d: number, ordem: number) => {
    const vis = l.linhas.slice(0, H < 700 ? 3 : 5), corpos = vis.map((q) => linhas(medida(400, 14), q.texto, w - 66, 2)), h = vis.length ? 52 + corpos.reduce((s, q) => s + 32 + q.length * 17, 0) + 6 : 78;
    c.push({ x: lado * x, y: topo - h / 2, d, w, h, ry: lado * -0.46, ordem, pinta(g) { vidro(g, w, h, { alfa: 0.7 }); titulo(g, l.titulo); if (!vis.length) fonte(g, 400, 15, FRACO).fillText(l.vazio, 18, 58); let Y = 66; vis.forEach((q, i) => { sinal(g, q.tom, 27, Y - 5, 7.5); const hora = q.hora ? largura(q.hora, 700, 13) + 10 : 0; fonte(g, 700, 16).fillText(linhas(g, q.nome, w - 62 - hora, 1)[0] ?? '', 46, Y); if (q.hora) fonte(g, 700, 13, '#ffd44a').fillText(q.hora, w - 16 - hora + 10, Y); fonte(g, 400, 14, FRACO); corpos[i]!.forEach((t, n) => g.fillText(t, 46, Y + 19 + n * 17)); Y += 32 + corpos[i]!.length * 17; }); } });
  };
  if (mesas) painel(mesas, -1, 3.7, 0); painel(saidas, 1, 5.7, 0.12);
  if (W >= 1240) { const z = min(1.12, W / 1440), px = [330, 466, 602], py = [-150, -128, -106], pd = [3.1, 3.6, 4.2]; fichas.slice(0, 6).forEach((f, i) => { const m = i % 3, s = i < 3 ? -1 : 1; c.push({ abre: { tipo: 'ficha', n: i }, x: s * px[m]! * z, y: py[m]! * k - 26, d: pd[m]!, w: 124, h: 82, ry: s * -0.2 * (m + 1), ordem: 0.22 + m * 0.08, pinta(g, a, b) { vidro(g, a, b, { alfa: 0.8 }); icone(g, f.icone, 14, 12); fonte(g, 700, largura(f.nome, 700, 15) > 102 ? 13 : 15).fillText(linhas(g, f.nome, 104, 1)[0] ?? '', 12, 55); fonte(g, 400, 13, FRACO).fillText(linhas(g, f.texto, 104, 1)[0] ?? '', 12, 72); } }); }); }
  p.cartoes(v, c, v.g, new Folha(2048, 1024));
}

function agente(p: Palco, v: Vista, d: De<'agente'>): void {
  const { tom } = d.linha, viva = tom === 'acesa', cor = COR_DO_TOM[tom], gira = p.nascer(v, p.sobre(p.retrato ? 0.08 : -0.1, 0.05), p.retrato ? 0.62 : 0.86), t = new Tracos(), chefe = d.sala === 0; v.rot.y = PI - 0.62; v.balanco = 0.16;
  for (const [a, b] of arestas(chefe ? MESA_DO_CHEFE : MESA)) t.seg(a, b, { cor: viva ? 'claro' : 'azul', brilho: viva ? 0.85 : 0.75, ordem: max(0, a[1]) * 0.25 });
  t.arco([0, 0, 0], 1.38, { n: 72, cor, brilho: 0.9, grosso: 1.4, corre: 0.4 }).arco([0, 0, 0], 1.46, { n: 72, brilho: 0.4, pula: 2 }); for (let i = 0; i < 48; i++) { const r = (i / 48) * PI * 2, l = i % 4 ? 0.04 : 0.1; t.seg([cos(r) * 1.5, 0, sin(r) * 1.5], [cos(r) * (1.5 + l), 0, sin(r) * (1.5 + l)], { brilho: 0.55, ordem: 0.3 }); }
  p.por(v, t.malha({ larg: 0.85, ref: p.longe, prof: 0.35 }), gira).renderOrder = 3; p.por(v, mancha(3.3, { cor: tom === 'chama' ? 'chama' : 'fundo', forca: 0.5, fundo: false }), gira).rotation.x = -PI / 2;
  pessoaDeLuz(gira, modeloDe(d), d.animacao, viva || tom === 'chama' ? 1 : 0.55, d.animacao ? [0.6, 0] : [0.42, chefe ? -1.75 : -1.22]).then((q) => { if (!v.morta) v.pessoa = q; }, console.warn); cartaoDoAgente(p, v, d);
}
function cartaoDoAgente(p: Palco, v: Vista, { linha, lugar, estado }: De<'agente'>): void {
  if (v.cartao) { apagar(v.cartao); v.cartao.removeFromParent(); } const g = (v.cartao = new THREE.Group()), { W, H, k, retrato } = p, { tom, nome } = linha, w = retrato ? min(W - 32, 380) : 352 * max(1, k * 0.95), t1 = retrato ? 24 : 30, nomes = linhas(medida(800, t1), nome, w - 44, 2), corpo = linhas(medida(400, 17), linha.texto, w - 44, retrato ? 1 : 4), h = 84 + nomes.length * (t1 + 4) + corpo.length * 24;
  v.g.add(g); p.cartoes(v, [{ x: retrato ? 0 : min(330 * k + (w - 352) / 2, W / 2 - w * 0.62), y: retrato ? p.alturaDe(p.sobre(0, 0, 0.5)) - 20 - h / 2 : H * 0.15, d: 3.5, w, h, ry: retrato ? 0 : -0.24, ordem: 0.2, cor: corDaQuina(COR_DO_TOM[tom]), pinta(x) {
    vidro(x, w, h, { alfa: 0.8 }); fonte(x, 600, 14.5, '#b9cbff').fillText(linhas(x, lugar, w - 44, 1)[0] ?? '', 22, 32); fonte(x, 800, t1); nomes.forEach((l, i) => x.fillText(l, 22, 36 + (i + 1) * (t1 + 4))); const y = 64 + nomes.length * (t1 + 4);
    sinal(x, tom, 30, y - 6, 8); fonte(x, 700, 17, tom === 'acesa' ? '#ffd44a' : tom === 'chama' ? '#ffb26b' : '#fff').fillText(estado, 48, y); fonte(x, 400, 17, CLARO); corpo.forEach((l, i) => x.fillText(l, 22, y + 28 + i * 24)); } }], g, new Folha(1024, 1024));
}

/** O andar em miniatura, com o nome de quem está trabalhando ou precisa de você. */
function predio(p: Palco, v: Vista, { sala }: De<'predio'>): void {
  const { W, H, retrato, dados } = p, aperto = retrato || W < 900, salas = p.salas(), agentes = p.agentes(), T = TEXTOS_DE_LUZ[dados.idioma], [bx0, bx1, bz0, bz1] = limites(salas), CX = (bx0 + bx1) / 2, CZ = (bz0 + bz1) / 2, larg = retrato ? W * 1.02 : min(W * 0.74, 1120), gira = p.nascer(v, p.sobre(0, retrato ? 0.62 : 0.92), (larg * p.upp(p.longe)) / (bx1 - bx0), retrato ? 0.62 : 0.34); v.rot.y = retrato ? -0.62 : -0.36; v.balanco = retrato ? 0.02 : 0.08;
  const t = new Tracos(), finas = new Tracos(), chao: { p: P3; w: number; d: number; cor: [number, number, number]; forte: boolean }[] = [], nomes: Letreiro[] = [], gente: Ponto[] = [], folha = new Folha(2048, 1024), sobe = (n: number | null) => (sala !== null && n === sala ? 2.6 : 0);
  // cada letreiro procura um lugar livre antes de aparecer
  gira.rotation.y = v.rot.y; v.dono!.o.updateWorldMatrix(true, true); const olho = new THREE.PerspectiveCamera(p.pose.fov, W / H, 1, 100), postas: number[][] = [[W - 132 * p.k, 0, W, (retrato ? 100 : 150) * p.k]], pt = new THREE.Vector3(); olho.position.copy(p.pose.pos); olho.quaternion.copy(p.pose.q); olho.updateMatrixWorld();
  const cabe = (l: Omit<Letreiro, 'uv'>, firme: boolean): boolean => { gira.localToWorld(pt.set(...l.p)).project(olho); const x = prende(((pt.x + 1) / 2) * W, l.w / 2 + 4, W - l.w / 2 - 4), y = ((1 - pt.y) / 2) * H - (l.dy ?? 0), r = [x - l.w / 2 - 4, y - l.h - 3, x + l.w / 2 + 4, y + 3]; if (!firme && postas.some((o) => r[0]! < o[2]! && r[2]! > o[0]! && r[1]! < o[3]! && r[3]! > o[1]!)) return false; postas.push(r); return true; };
  const rotular = (a: Agente, q: Posto, y0: number) => {
    const tom = tomDe(a.estado), aceso = tom !== 'quieta', x = q.x - CX, z = q.z - CZ, e = placaDeNome(nomeDe(a, dados.idioma), { tom, tam: retrato ? 11.5 : 13, max: aperto ? 150 : 190 }); let alto = aceso ? 1.9 : 1.2; for (let n = 0; !cabe({ ...e, p: [x, y0 + alto, z], dy: 2 }, n > 34); n++) alto += retrato ? 0.9 : 0.4;
    if (aceso) { t.seg([x, y0 + 0.8, z], [x, y0 + alto, z], { cor: COR_DO_TOM[tom], brilho: 1, grosso: 2, ordem: 0.45 }); chao.push({ p: [x, y0 + 0.05, z], w: 1.9, d: 1.95, cor: tom === 'acesa' ? [0.95, 0.62, 0.05] : [0.95, 0.3, 0.02], forte: true }); }
    const onde: P3 = [x, y0 + alto, z]; nomes.push({ ...e, uv: folha.reserva(e), p: onde, dy: 2, ordem: 0.6 }); v.alvos.push({ abre: { tipo: 'agente', id: a.id }, l: onde, pai: gira, w: e.w, h: e.h, dy: e.h / 2 + 2 });
  };
  for (const q of salas.flatMap((s) => (sala === null || s.numero === sala ? s.postos : []))) { const a = agentes.find((x) => x.sala === q.sala && x.mesa === q.mesa); if (a && tomDe(a.estado) === 'chama') rotular(a, q, sobe(q.sala)); } // quem precisa de você escolhe o lugar antes de todos
  for (const s of salas) {
    const X = s.centro[0] - CX, Z = s.centro[1] - CZ, daqui = agentes.filter((a) => a.sala !== null && a.sala === s.numero), acesos = daqui.filter((a) => tomDe(a.estado) === 'acesa').length, viva = daqui.some((a) => tomDe(a.estado) !== 'quieta'), dela = sala !== null && s.numero === sala, foco = sala === null || dela, y0 = sobe(s.numero), ordem = Math.hypot(X, Z) / 40, comEscala = (q: P3): P3 => [q[0] + X, q[1] + y0, q[2] + Z];
    for (const [a, b] of arestas(s.caixas, 0.5)) t.seg(comEscala(a), comEscala(b), { cor: viva || dela ? 'claro' : 'azul', brilho: (foco ? (viva || dela ? 1 : 0.62) : 0.26) * 0.46, ordem: ordem + max(0, min(a[1], b[1])) * 0.1 }); const b = viva && foco ? 0.05 : foco ? 0.02 : 0.008, [, , , w, d] = s.caixas[0]!; chao.push({ p: [X + s.caixas[0]![0], y0 + 0.02, Z - s.caixas[0]![1]], w, d, cor: [0.36 * b, 0.7 * b, 2 * b], forte: false });
    if (dela) for (const [a, c] of [[-4.5, -3.5], [4.5, -3.5], [4.5, 3.5], [-4.5, 3.5]] as const) t.seg([X + a, 0, Z + c], [X + a, 2.6, Z + c], { cor: 'claro', brilho: 0.5, ordem: 0.4 });
    const dono = daqui[0]?.departamentoDaSala ?? daqui[0]?.departamento, nome = s.numero === null ? T.salas[s.chave] : s.numero === 0 ? DEPARTAMENTOS.direcao.nome[dados.idioma] : dono === 'direcao' ? T.sessoes : dono && DEPARTAMENTOS[dono].nome[dados.idioma];
    if (foco && nome) { const e = placaDeNome(nome, { conta: acesos, tam: retrato ? 11.5 : 14 }), l: Letreiro = { ...e, uv: folha.reserva(e), p: Z < 0 ? [X, 3.1 + y0, Z - 3.6] : [X, y0, Z + 3.7], dy: Z < 0 ? 10 : -e.h - 8, ordem: 0.55 }; for (let n = 0; !cabe(l, n > 26); n++) l.dy! += Z < 0 ? 4 : -4; nomes.push(l); }
    for (const q of s.postos) {
      const a = daqui.find((x) => x.mesa === q.mesa), tom = a && tomDe(a.estado), aceso = tom === 'acesa' || tom === 'chama', x = q.x - CX, z = q.z - CZ, cor: Cor = tom ? COR_DO_TOM[tom] : 'azul', op: Risco = { cor, brilho: !foco ? 0.14 : aceso ? (aperto ? 0.8 : 1.5) : tom ? 0.7 : 0.4, ordem: 0.25 + Math.hypot(X, Z) / 60 }; for (const [c, e] of arestas(q.caixas, 0.38)) finas.seg(comEscala(c), comEscala(e), op);
      if (a && tom && foco && aperto) { const onde: P3 = [x, y0 + 1.6, z]; gente.push([...onde, cor, aceso ? 1.4 : 1, aceso ? 0.09 : 0.06]); v.alvos.push({ abre: { tipo: 'agente', id: a.id }, l: onde, pai: gira, w: 22, h: 18, dy: 0 }); } // na tela estreita, um ponto por pessoa e o nome só de quem chama
      if (a && tom && tom !== 'chama' && !(aperto || (!aceso && sala === null))) rotular(a, q, y0);
    }
  }
  const z = bz1 - CZ + 1.2, A = bx0 - CX, B = bx1 - CX; t.seg([A, 0, z], [B, 0, z], { cor: 'claro', brilho: 0.5, ordem: 0.5 }); for (const x of [A, B]) t.seg([x, 0, z - 0.5], [x, 0, z + 0.5], { cor: 'claro', brilho: 0.7, ordem: 0.5 }); for (const q of [-0.9, 0.8]) t.seg([A, 0, q - CZ], [B, 0, q - CZ], { brilho: 0.35 }); // a medida do prédio e o corredor
  const lado = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), m = new THREE.Matrix4(), c = new THREE.Color(); for (const forte of [false, true]) { const l = chao.filter((q) => q.forte === forte); if (!l.length) continue; const o = new THREE.InstancedMesh(lado, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: forte ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false }), l.length); l.forEach((q, i) => { o.setMatrixAt(i, m.makeScale(q.w, 1, q.d).setPosition(...q.p)); o.setColorAt(i, c.setRGB(...q.cor)); }); o.frustumCulled = false; o.material.userData.teto = forte ? 0.78 : 1; v.pisos.push(o); gira.add(o); }
  p.por(v, t.malha({ larg: 0.82, ref: p.longe, prof: 0.3, fundo: false }), gira); p.por(v, finas.malha({ larg: 0.6, ref: p.longe, prof: 0.3, fundo: false }), gira); if (gente.length) p.por(v, pontos(gente, { fundo: false }), gira); p.por(v, letreiros(nomes, folha.textura()), gira);
}

/** Uma coluna em luz, cada item num plano. */
function lista(p: Palco, v: Vista, { lista: l, tom }: De<'lista'>): void {
  const { W, H, k, retrato } = p, w = retrato ? W - 40 : min(620, W * 0.5), D0 = 4.4, folha = new Folha(), L: Cartao[] = [], larg = w - (retrato ? 60 : 70), pe = -H / 2 + (retrato ? 250 : 215) * max(k, 0.85), gira = grupoDeFrente(p, v, D0, 0.6), cor = corDaQuina(COR_DO_TOM[tom]); let y = H / 2 - (retrato ? 96 : 100) * max(k, 0.8);
  const por = (h: number, q: Omit<Cartao, 'w' | 'h' | 'd'> & { d?: number }) => { const d = q.d ?? 3.9, e = p.em(retrato ? 0 : 20, y - h / 2, d); L.push({ ...q, w, h, d, p: [e[0], e[1], e[2] + D0] }); y -= h + 8; }; por(44, { quina: false, pinta(x) { fonte(x, 800, 28).fillText(l.titulo, 4, 32); } }); const y0 = y;
  if (!l.linhas.length) por(54, { cor, pinta(x, a, b) { vidro(x, a, b); fonte(x, 400, 18, CLARO).fillText(l.vazio, 20, 33); } });
  l.linhas.some((q, i) => {
    const corpo = linhas(medida(400, 16), q.texto, larg, 2), h = 40 + corpo.length * 22, falta = l.linhas.length - i; if (y - h < pe + (falta > 1 ? 40 : 0) && i > 0) { por(38, { cor, d: 3.9 + i * 0.22, ordem: 0.55, pinta(x, a, b) { vidro(x, a, b, { alfa: 0.7 }); fonte(x, 600, 15, CLARO).fillText(TEXTOS_DE_LUZ[p.dados.idioma].mais(falta), 18, 24); } }); return true; }
    por(h, { abre: q.id === null ? null : { tipo: 'agente', id: q.id }, cor: corDaQuina(COR_DO_TOM[q.tom]), d: 3.9 + i * 0.22, ordem: min(0.6, 0.08 + i * 0.07), pinta(x, a, b) { vidro(x, a, b, { alfa: 0.76 }); sinal(x, q.tom, 28, 23, 8.5); const hora = q.hora ? largura(q.hora, 700, 15) + 18 : 0; fonte(x, 700, 18).fillText(linhas(x, q.nome, larg - hora, 1)[0] ?? '', 52, 29); if (q.hora) fonte(x, 700, 15, '#ffd44a').fillText(q.hora, a - hora, 28); fonte(x, 400, 16, CLARO); corpo.forEach((r, j) => x.fillText(r, 52, 51 + j * 22)); } }); return false;
  });
  p.cartoes(v, L, gira, folha); if (retrato) return; const u = p.upp(D0), t = new Tracos(), x = (-w / 2 - 22) * u; t.seg([x, y0 * u, 0], [x, y * u, -0.5], { cor, brilho: 0.9, grosso: 1.6 }); p.por(v, t.malha({ larg: 1.3, fundo: false }), gira);
}
function grupoDeFrente(p: Palco, v: Vista, d: number, giro: number): THREE.Group { const g = new THREE.Group(); g.position.z = -d; v.g.add(g); v.gira = g; v.volta = true; v.lim = { y: [-giro, giro], x: [-0.15, 0.15] }; return g; }

/** Três colunas: travado, em andamento e entregue. Na tela estreita, uma por vez, com as abas em cima. */
function quadro(p: Palco, v: Vista, { colunas }: De<'quadro'>): void {
  const { W, H, k, retrato } = p, T = TEXTOS_DE_LUZ[p.dados.idioma], topo = H / 2 - max((retrato ? 132 : 118) * k, 92), sobe = retrato ? 22 : 0, livre = topo + H * (retrato ? 0.27 : 0.26) - 66 + sobe, folha = new Folha(), L: Cartao[] = [];
  const prontas = colunas.map((c, n) => {
    const h = 74, w = retrato ? 304 : 272, cabem = max(1, floor(livre / (h + 8))), sobra = c.linhas.length > cabem ? c.linhas.length - cabem + 1 : 0, vis = sobra ? c.linhas.slice(0, cabem - 1) : c.linhas, ordem = n * 0.12;
    const itens: (Cartao & { x: number; y: number })[] = retrato ? [] : [{ x: 0, y: 0, d: 0, w, h: 58, quina: false, ordem, pinta(x) { fonte(x, 800, 44, c.tom === 'saiu' || c.linhas.length === 0 ? '#fff' : c.tom === 'chama' ? '#ff9130' : '#ffd44a').fillText(String(c.linhas.length), 0, 42); const l = x.measureText(String(c.linhas.length)).width; fonte(x, 600, 18, CLARO).fillText(c.titulo, l + 12, 41); } }];
    vis.forEach((q, i) => itens.push({ abre: q.id === null ? null : { tipo: 'agente', id: q.id }, x: 0, y: sobe - 66 - i * (h + 8) - h / 2 + 29, d: 0, w, h, cor: corDaQuina(COR_DO_TOM[q.tom]), ordem: min(0.6, ordem + 0.05 + i * 0.04), pinta(x, a, b) { vidro(x, a, b, { alfa: 0.78 }); sinal(x, q.tom, 19, 23, 6.5); fonte(x, 700, 16).fillText(linhas(x, q.nome, a - 46, 1)[0] ?? '', 34, 28); fonte(x, 400, 13.5, '#d5e0ff'); linhas(x, q.texto, a - 48, 2).forEach((r, j) => x.fillText(r, 34, 47 + j * 16)); } }));
    if (sobra || !c.linhas.length) itens.push({ x: 0, y: sobe - 66 - vis.length * (h + 8) - 19 + 29, d: 0, w, h: 38, quina: false, ordem: ordem + 0.3, pinta(x, a, b) { vidro(x, a, b, { alfa: 0.62 }); fonte(x, 500, 14.5, CLARO).fillText(sobra ? T.mais(sobra) : c.vazio, 14, 24); } }); return { w, itens };
  });
  if (retrato) {
    const d = 4, u = p.upp(d), passo = 1.4, fileira = new THREE.Group(), n = colunas.length, lado = (i: number) => (n - 1) / 2 - i, cheia = max(0, colunas.findIndex((c) => c.linhas.length)); fileira.position.z = -d; v.g.add(fileira); v.gira = new THREE.Group(); v.passo = passo; v.lim = { y: [-passo * lado(0), passo * lado(0)], x: [0, 0] }; v.rot.y = lado(cheia) * passo;
    prontas.forEach((c, i) => { for (const q of c.itens) L.push({ ...q, d, p: [(q.x - lado(i) * (W + 60)) * u, (topo - 29 + q.y) * u, 0] }); }); p.cartoes(v, L, fileira, folha);
    const abas = colunas.map((c) => ({ c, w: largura(`${c.linhas.length} ${c.titulo}`, 700, 14) + 20 })), soma = abas.reduce((s, a) => s + a.w, 0) + 6 * (n - 1), y = topo + 6; let x = -soma / 2; const meios = abas.map((a) => { const m = x + a.w / 2; x += a.w + 6; return m; });
    p.cartoes(v, abas.map(({ c, w }, i): Cartao => ({ abre: { tipo: 'coluna', giro: lado(i) * passo }, x: meios[i]!, y, d, w, h: 40, quina: false, pinta(x_, a, b) { vidro(x_, a, b, { alfa: 0.8 }); fonte(x_, 700, 14, c.linhas.length === 0 ? FRACO : c.tom === 'chama' ? '#ffb26b' : c.tom === 'acesa' ? '#ffd44a' : '#fff').fillText(`${c.linhas.length} ${c.titulo}`, 10, 25); } })));
    const fio = p.por(v, new Tracos().seg([-0.5, 0, 0], [0.5, 0, 0], { cor: 'branco', brilho: 1.3, grosso: 2 }).malha({ larg: 1.3, fundo: false })); v.aba = (giro) => { fileira.position.x = (giro / passo) * (W + 60) * u; const i = prende(-giro / passo + (n - 1) / 2, 0, n - 1), a = floor(i), b = min(n - 1, a + 1), k = i - a, em = (l: readonly number[]) => l[a]! + (l[b]! - l[a]!) * k; fio.position.set(...p.em(em(meios), y - 20, d)); fio.scale.x = (em(abas.map((q) => q.w)) - 12) * u; }; return;
  }
  const vao = 36, total = prontas.reduce((s, c) => s + c.w, 0) + vao * 2, z = min(1, (W - 60) / total), D0 = 4.6, gira = grupoDeFrente(p, v, D0, 0.5); let x = -total / 2;
  prontas.forEach((c, i) => { const ry = [0.26, 0, -0.26][i]!, d = [4.7, 3.5, 5.6][i]!, cx = (x + c.w / 2) * z; x += c.w + vao; for (const q of c.itens) { const e = p.em(cx, topo - 29 + q.y * z, d); L.push({ ...q, d: d * z, ry, p: [e[0], e[1], e[2] + D0] }); } }); p.cartoes(v, L, gira, folha);
}

/** O caminho dos dados: do Claude Code até a tela. */
function arquitetura(p: Palco, v: Vista): void {
  const { W, k, retrato } = p, gira = p.nascer(v, p.sobre(0, retrato ? 0.75 : 0.95), min((retrato ? 74 : 138) * k, W / (retrato ? 6.6 : 11.6)) * p.upp(p.longe), retrato ? 0.28 : 0.04), t = new Tracos(), f = new Tracos(); v.balanco = 0.1; v.rot.y = retrato ? 0.5 : 0;
  const nos: P3[] = retrato ? [[-1.7, 1.5, -0.6], [1.5, 0.9, 0.3], [-1.5, -0.8, 0.5], [1.5, -1.5, 0.9]] : [[-3.15, -0.1, 1.35], [-1.42, 0.32, -1.5], [1.42, 0.32, -1.5], [3.15, -0.1, 1.35]], em = (n: number, [x, y, z]: P3): P3 => [nos[n]![0] + x, nos[n]![1] + y, nos[n]![2] + z];
  const b = (n: number, c: P3, s: P3, op: Risco = {}) => t.caixa(em(n, c), s, { ordem: n * 0.16, ...op }), l = (n: number, a: P3, c: P3, op: Risco = {}) => t.seg(em(n, a), em(n, c), { ordem: n * 0.16 + 0.1, ...op });
  b(0, [0, -0.42, 0.3], [1.5, 0.06, 0.95], { cor: 'claro' }); for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) if (!(r === 3 && c > 1 && c < 8)) l(0, [-0.6 + c * 0.13, -0.38, -0.02 + r * 0.12], [-0.51 + c * 0.13, -0.38, -0.02 + r * 0.12], { brilho: 0.6 }); // o computador, com o terminal aberto
  const tela = (x: number, y: number): P3 => [x, y, -0.18 - (y + 0.36) * 0.22]; for (const [a, c, d, e] of [[-0.75, -0.36, 0.75, -0.36], [0.75, -0.36, 0.75, 0.62], [0.75, 0.62, -0.75, 0.62], [-0.75, 0.62, -0.75, -0.36]] as const) l(0, tela(a, c), tela(d, e), { cor: 'branco', brilho: 1, grosso: 1.4 }); for (const [y, w, cor, dx] of [[0.44, 0.5, 'acesa', 0], [0.28, 0.95, 'claro', 0.1], [0.12, 0.62, 'claro', 0.1], [-0.04, 0.82, 'azul', 0.1], [-0.2, 0.4, 'claro', 0.1]] as const) l(0, tela(-0.6 + dx, y), tela(-0.6 + dx + w * 0.9, y), { cor, brilho: 0.95, grosso: 1.5 });
  for (let i = 0; i < 5; i++) { const z = -0.5 + i * 0.25, meio = i === 2; b(1, [0, 0, z], [0.86, 1.1, 0.01], { cor: meio ? 'branco' : 'azul', brilho: meio ? 1 : 0.55 }); if (meio) [0.6, 0.42, 0.55, 0.3, 0.48].forEach((w, r) => l(1, [-0.3, 0.36 - r * 0.17, z], [-0.3 + w, 0.36 - r * 0.17, z], { cor: r === 1 ? 'acesa' : 'claro', brilho: 0.9, grosso: 1.3 })); } b(1, [0, 0, 0], [1.24, 1.42, 0.12], { cor: 'claro', brilho: 0.95 }); l(1, [-0.62, 0, 0.07], [0.62, 0, 0.07], { cor: 'branco', brilho: 1.3, grosso: 1.8 }); // folhas passando por um leitor
  b(2, [0, 0.05, 0], [1, 1.5, 0.8], { cor: 'claro' }); for (let i = 0; i < 5; i++) { const y = -0.52 + i * 0.28; b(2, [0, y, 0.02], [0.9, 0.2, 0.74], { brilho: 0.6 }); for (let c = 0; c < 6; c++) l(2, [-0.36 + c * 0.08, y, 0.41], [-0.32 + c * 0.08, y, 0.41], { cor: c > 3 && i % 2 ? 'acesa' : 'claro', brilho: 1, grosso: 2 }); l(2, [0.16, y, 0.41], [0.38, y, 0.41], { brilho: 0.8 }); }
  b(3, [0, 0.22, 0], [2, 1.22, 0.06], { cor: 'claro', brilho: 1 }); b(3, [0, -0.55, 0], [0.09, 0.32, 0.05]); b(3, [0, -0.72, 0.05], [0.7, 0.04, 0.4]); for (const x of [-0.6, -0.04, 0.54]) for (const y of [0.42, -0.04]) b(3, [x, y, 0.16], [0.5, 0.36, 0.2], { cor: x === -0.04 && y > 0 ? 'acesa' : 'azul', brilho: 0.85 }); // a tela, com o andar dentro
  for (const i of [0, 1, 2]) { const de = new THREE.Vector3(...nos[i]!), ate = new THREE.Vector3(...nos[i + 1]!), u = ate.clone().sub(de).normalize(), folga = [0.85, 0.72, 0.62, 1.1]; de.addScaledVector(u, folga[i]!); ate.addScaledVector(u, -folga[i + 1]!); const c = new THREE.QuadraticBezierCurve3(de, de.clone().lerp(ate, 0.5).add(new THREE.Vector3(0, 0.34, 0.3)), ate).getPoints(26).map((q): P3 => [q.x, q.y, q.z]), q = c.at(-1)!, r = c.at(-3)!; f.poli(c, { cor: 'acesa', brilho: 0.85, grosso: 1.9, fluxo: 2, ordem: 0.2 + i * 0.16, corre: 0.16 }).seg(q, [r[0], r[1] + 0.09, r[2]], { cor: 'acesa', grosso: 1.6, ordem: 0.5 }).seg(q, [r[0], r[1] - 0.09, r[2]], { cor: 'acesa', grosso: 1.6, ordem: 0.5 }); }
  const folha = new Folha(1536, 1024), T1 = retrato ? 15.5 : 20, T2 = retrato ? 12.5 : 14.5, nomes = TEXTOS_DE_LUZ[p.dados.idioma].partes.map(([a, c], i): Letreiro => { const w = max(largura(a, 800, T1), largura(c, 400, T2)) + 24, h = T1 + T2 + 21, e = { w, h, pinta(x: Pena) { vidro(x, w, h, { alfa: 0.78 }); fonte(x, 800, T1).textAlign = 'center'; x.fillText(a, w / 2, T1 + 6); fonte(x, 400, T2, '#d5e0ff').fillText(c, w / 2, h - 10); } }; return { ...e, uv: folha.reserva(e), p: em(i, [0, -0.82, 0.2]), dy: -h - 4, ordem: i * 0.14 + 0.1 }; });
  p.por(v, t.malha({ larg: 1.3, ref: p.longe, prof: 0.4, fundo: false }), gira); p.por(v, f.malha({ larg: 1.5, fundo: false }), gira); p.por(v, letreiros(nomes, folha.textura()), gira);
}

/** O robô sobe inteiro e, um instante depois, se abre em peças. */
function malote(p: Palco, v: Vista): void {
  const { W, H, k, retrato } = p, T = TEXTOS_DE_LUZ[p.dados.idioma], r = (v.malote = new Malote()), gira = p.nascer(v, p.sobre(0, retrato ? 0.16 : 0.1), retrato ? 1.5 : 2.1); gira.add(r.g); v.rot.y = -0.4; v.balanco = 0.16; v.espera = 0.55;
  const t = new Tracos(); t.arco([0, 0.004, 0], 0.285, { n: 64, cor: 'claro', brilho: 0.8, corre: 0.4 }); for (let i = 0; i < 36; i++) { const a = (i / 36) * PI * 2, l = i % 3 ? 0.302 : 0.316; t.seg([cos(a) * 0.293, 0.004, sin(a) * 0.293], [cos(a) * l, 0.004, sin(a) * l], { brilho: 0.7, ordem: 0.3 }); } p.por(v, t.malha({ larg: 1.1, ref: p.longe }), gira);
  const folha = new Folha(1024, 256); v.nomes = letreiros(r.etiquetas.map((q, i): Letreiro => { const n = placaDeNome(T.malote[q.nome], { tam: retrato ? 13 : 15.5 }); return { ...n, uv: folha.reserva(n), p: q.p, dx: q.lado * (n.w / 2 - 6), dy: q.baixo ? -n.h + 4 : -4, ordem: 0.35 + i * 0.06 }; }), folha.textura()); gira.add(v.nomes);
  const anda = p.oficina?.robo.andando ?? false, w = retrato ? min(W - 32, 360) : 276, h = 128; p.cartoes(v, [{ x: retrato ? 0 : -min(W * 0.36, 560, W / 2 - w * 0.62 - 10), y: retrato ? p.alturaDe(p.sobre(0, 0, 0.6)) - 26 - h / 2 : H * 0.235 - 40 * (1 - k), d: 3.5, w, h, ry: retrato ? 0 : 0.4, ordem: 0.2, pinta(x) { vidro(x, w, h, { alfa: 0.78 }); fonte(x, 800, 30).fillText('Malote', 20, 42); fonte(x, 400, 16, CLARO).fillText(T.leva, 20, 70); sinal(x, anda ? 'acesa' : 'quieta', 29, 98, 7.5); fonte(x, 700, 15.5, anda ? '#ffd44a' : '#fff').fillText(anda ? T.levando : T.naBase, 46, 104); } }]);
}
