import { APARENCIA, SELO_DAILY, TEXTO_DA_DAILY, TEXTO_DA_SITUACAO, TEXTO_DO_RESULTADO, TIPOS_DE_ENCONTRO, daily, duracao, frase, grupoDe, nomeDe } from '@firma/contrato';
import type { Agente, Encontro, EstadoEscritorio, Idioma } from '@firma/contrato';
import * as THREE from 'three';

// Tudo o que aparece escrito ou desenhado dentro da cena. Só entra dado do estado; o resto é desenho sem número nem texto.
const AZUL = '#1746c9', TINTA = '#1c2333', VERMELHO = '#c2371f', VERDE = '#2c7a4b', AMBAR = '#f2a31b', BRANCO = '#f3f3ef';
const MAO = "'Patrick Hand',cursive", LETRA = "'Archivo Variable',Archivo,sans-serif";
type G = CanvasRenderingContext2D;
interface Estilo { papel: string; tinta: string; traco: string; seta: string; risco: string; malha: boolean }
export const LOUSA: Estilo = { papel: BRANCO, tinta: TINTA, traco: AZUL, seta: VERMELHO, risco: '#e0a800', malha: false };
export const PAPEL_AZUL: Estilo = { papel: '#12389c', tinta: '#fff', traco: '#fff', seta: '#ffd21f', risco: '#ffd21f', malha: true };

export interface Quadro { g: G; t: THREE.CanvasTexture; marca: string }
export function quadro(w: number, h: number, repete = false): Quadro {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return { g: c.getContext('2d')!, t, marca: '' };
}
/** Só redesenha quando o conteúdo muda. */
export function pintar(q: Quadro, marca: string, desenha: (g: G) => void): void {
  if (q.marca === marca) return;
  q.marca = marca; q.g.setTransform(1, 0, 0, 1, 0, 0); q.g.globalAlpha = 1; q.g.textAlign = 'left'; desenha(q.g); q.t.needsUpdate = true;
}

const sorteio = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const fundo = (g: G, cor: string) => { g.globalAlpha = 1; g.fillStyle = cor; g.fillRect(0, 0, g.canvas.width, g.canvas.height); };
export function cortar(g: Pick<G, 'measureText'>, t: string, w: number): string {
  if (g.measureText(t).width <= w) return t;
  while (t && g.measureText(`${t}…`).width > w) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
/** Traço de caneta: treme um pouco e passa duas vezes. */
export function caneta(g: G, cor: string, grosso = 5, semente = 7) {
  const r = sorteio(semente), t = (n: number) => (r() - 0.5) * n;
  const usar = () => { g.strokeStyle = g.fillStyle = cor; g.lineWidth = grosso; g.lineCap = g.lineJoin = 'round'; };
  const risca = (...p: number[]) => {
    usar();
    for (let v = 0; v < 2; v++) {
      g.globalAlpha = v ? 0.45 : 0.95; g.beginPath(); g.moveTo(p[0]! + t(3), p[1]! + t(3));
      for (let i = 2; i < p.length; i += 2) g.quadraticCurveTo((p[i - 2]! + p[i]!) / 2 + t(6), (p[i - 1]! + p[i + 1]!) / 2 + t(6), p[i]! + t(4), p[i + 1]! + t(4));
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  return {
    risca,
    caixa: (x: number, y: number, w: number, h: number) => { risca(x, y, x + w, y); risca(x + w, y, x + w, y + h); risca(x + w, y + h, x, y + h); risca(x, y + h, x, y - 3); },
    roda: (x: number, y: number, a: number) => { usar(); g.beginPath(); g.ellipse(x, y, a, a, 0, 0.2, 6.4); g.stroke(); },
    seta: (x1: number, y1: number, x2: number, y2: number) => { risca(x1, y1, x2, y2); const a = Math.atan2(y2 - y1, x2 - x1); for (const d of [2.6, -2.6]) risca(x2, y2, x2 + Math.cos(a + d) * 22, y2 + Math.sin(a + d) * 22); },
    fala: (s: string, x: number, y: number, tam: number, max = 9999, meio = false) => { usar(); g.font = `400 ${tam}px ${MAO}`; g.textBaseline = 'alphabetic'; g.textAlign = meio ? 'center' : 'left'; g.fillText(cortar(g, s, max), x, y); g.textAlign = 'left'; },
  };
}
export function folhaDe(g: G, e: Estilo): void {
  const W = g.canvas.width, H = g.canvas.height;
  fundo(g, e.papel);
  if (!e.malha) return;
  g.strokeStyle = '#fff'; g.lineWidth = 1; g.globalAlpha = 0.13; g.beginPath();
  for (let x = 0; x <= W; x += 24) { g.moveTo(x, 0); g.lineTo(x, H); }
  for (let y = 0; y <= H; y += 24) { g.moveTo(0, y); g.lineTo(W, y); }
  g.stroke(); g.globalAlpha = 1;
}

/** Claude Code neste Mac -> leitor dos arquivos de sessão -> servidor local -> tela 3D e lista. */
export function arquitetura(g: G, idioma: Idioma, e: Estilo): void {
  const pt = idioma === 'pt', p = caneta(g, e.tinta, 5, 11), a = caneta(g, e.traco, 6, 21), s = caneta(g, e.seta, 6, 9), y = 200, h = 210;
  folhaDe(g, e);
  p.fala(pt ? 'Firma: como funciona' : 'Firma: how it works', 48, 82, 64); s.risca(48, 100, 640, 96);
  a.caixa(48, y, 250, h); a.caixa(400, y, 270, h); a.caixa(772, y, 260, h); a.caixa(1136, 140, 226, 170); a.caixa(1136, 380, 226, 150);
  a.risca(48, y + 38, 298, y + 38); a.risca(80, y + 74, 106, y + 94, 80, y + 114); a.risca(122, y + 114, 168, y + 114);
  for (let i = 0; i < 3; i++) { a.caixa(440 + i * 26, y + 26 + i * 14, 80, 74); a.caixa(824, y + 24 + i * 30, 156, 26); a.roda(842, y + 37 + i * 30, 4); a.roda(1176, 418 + i * 34, 8); a.risca(1200, 418 + i * 34, 1320 - i * 24, 418 + i * 34); }
  a.risca(1180, 230, 1249, 196, 1318, 230, 1249, 264, 1180, 230); a.risca(1180, 230, 1180, 252, 1249, 286, 1318, 252, 1318, 230);
  p.fala('Claude Code', 173, y + 158, 42, 240, true); p.fala(pt ? 'neste Mac' : 'on this Mac', 173, y + 196, 36, 240, true);
  p.fala(pt ? 'leitor dos arquivos' : 'session file', 535, y + 160, 38, 262, true); p.fala(pt ? 'de sessão' : 'reader', 535, y + 196, 38, 250, true);
  p.fala(pt ? 'servidor local' : 'local server', 902, y + 158, 40, 250, true); p.fala('127.0.0.1', 902, y + 196, 36, 250, true);
  p.fala(pt ? 'tela 3D' : '3D view', 1249, 350, 42, 220, true); p.fala(pt ? 'lista' : 'list', 1249, 572, 42, 220, true);
  s.seta(310, 305, 388, 305); s.seta(682, 305, 760, 305); s.seta(1044, 285, 1124, 235); s.seta(1044, 335, 1124, 430);
}

const PAPEIS = ['#ffe27a', '#a9d3ff', '#ffc2a1', '#b9e6b0', '#f3b7d2', '#d6c6ff'];
/** Um papelzinho por agente: em andamento, travado, entregue. */
export function tarefas(g: G, estado: EstadoEscritorio, idioma: Idioma): void {
  const W = g.canvas.width, H = g.canvas.height, d = daily(estado), k = caneta(g, TINTA, 5, 17), r = sorteio(5);
  fundo(g, BRANCO);
  const cols = [
    { nome: TEXTO_DA_DAILY.andando[idioma], cor: AZUL, itens: d.andando.map((a) => ({ nome: nomeDe(a, idioma), sala: a.sala ?? 0 })) },
    { nome: TEXTO_DA_DAILY.travados[idioma], cor: AMBAR, itens: d.travados.map((a) => ({ nome: nomeDe(a, idioma), sala: a.sala ?? 0 })) },
    { nome: TEXTO_DA_DAILY.terminaram[idioma], cor: VERDE, itens: d.terminaram.slice(-12).map((a) => ({ nome: a.titulo ?? (idioma === 'pt' ? 'Subagente' : 'Subagent'), sala: 1 })) },
  ];
  if (cols.every((c) => c.itens.length === 0)) { k.fala(idioma === 'pt' ? 'Nada ainda' : 'Nothing yet', W / 2, H / 2, 64, W, true); return; }
  const w = (W - 48) / 3;
  cols.forEach((c, i) => {
    const x = 24 + i * w; k.fala(c.nome, x + 14, 66, 54, w - 30); caneta(g, c.cor, 6, i + 2).risca(x + 12, 84, x + w - 24, 82);
    if (i) caneta(g, '#8a91a5', 4, i).risca(x - 6, 24, x - 6, H - 24);
    const n = c.itens.length > 6 ? 2 : 1, lp = (w - 30 - (n - 1) * 10) / n, ap = (H - 124) / 6 - 8;
    c.itens.slice(0, 12).forEach((a, j) => {
      g.save(); g.translate(x + 12 + Math.floor(j / 6) * (lp + 10) + lp / 2, 102 + (j % 6) * (ap + 8) + ap / 2); g.rotate((r() - 0.5) * 0.04);
      g.fillStyle = '#0002'; g.fillRect(-lp / 2 + 4, -ap / 2 + 5, lp, ap); g.fillStyle = PAPEIS[a.sala % PAPEIS.length]!; g.fillRect(-lp / 2, -ap / 2, lp, ap);
      g.fillStyle = TINTA; g.font = `400 36px ${MAO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(cortar(g, a.nome, lp - 24), 0, 2); g.restore();
    });
  });
}
const trabalha = (a: Agente) => grupoDe(a) === 'trabalhando';
/** Em desenvolvimento agora: quem trabalha e no quê. */
export function agoraMesmo(g: G, agentes: Agente[], idioma: Idioma, e: Estilo): void {
  const W = g.canvas.width, H = g.canvas.height, k = caneta(g, e.tinta, 5, 29), l = agentes.filter(trabalha), pt = idioma === 'pt';
  folhaDe(g, e);
  k.fala(pt ? 'Em desenvolvimento agora' : 'In progress now', 40, 78, 60, W - 80); caneta(g, e.risco, 6, 3).risca(40, 98, Math.min(W - 60, 600), 95);
  if (!l.length) { k.fala(pt ? 'Ninguém trabalhando agora.' : 'Nobody working right now.', 40, 180, 46, W - 80); return; }
  const n = l.length > 4 ? 2 : 1, lin = Math.min(5, Math.ceil(l.length / n)), alto = Math.min(150, (H - 130) / lin), w = (W - 60) / n;
  l.slice(0, lin * n).forEach((a, i) => {
    const x = 40 + Math.floor(i / lin) * w, y = 130 + (i % lin) * alto, resto = i === lin * n - 1 && l.length > lin * n;
    caneta(g, e.risco, 6, i + 2).roda(x + 14, y + 24, 9); k.fala(resto ? `${pt ? 'e mais' : 'and'} ${l.length - i}` : nomeDe(a, idioma), x + 40, y + 40, 46, w - 60);
    if (!resto) k.fala(frase(a, idioma), x + 40, y + 80, 34, w - 60);
  });
}
export interface SalaNaPlanta { nome: string; col: number; lin: number; ativa: boolean; mesas: { x: number; y: number; estado: 'vaga' | 'acesa' | 'chamando' | 'quieta' }[] }
const COR_DO_CARTAO = { fila: '#8fa0c4', fazendo: '#ffc400', chama: AMBAR, entregue: '#7fd3a0' };
/** Mural de feltro: um cartão por agente, na coluna da situação dele. */
export function cartoes(g: G, estado: EstadoEscritorio, idioma: Idioma): void {
  const W = g.canvas.width, H = g.canvas.height, r = sorteio(9), pt = idioma === 'pt', d = daily(estado), livres = Object.values(estado.agentes).filter((a) => a.estado === 'ocioso'), LIN = 4; fundo(g, '#2b3140');
  const de = (l: Agente[]) => l.map((a) => ({ nome: nomeDe(a, idioma), sub: frase(a, idioma), sala: a.sala ?? 0 })), cols = [[pt ? 'Livres' : 'Free', de(livres), COR_DO_CARTAO.fila], [TEXTO_DA_DAILY.andando[idioma], de(d.andando), COR_DO_CARTAO.fazendo], [TEXTO_DA_DAILY.travados[idioma], de(d.travados), COR_DO_CARTAO.chama], [TEXTO_DA_DAILY.terminaram[idioma], d.terminaram.slice(-8).map((s) => ({ nome: s.titulo ?? (pt ? 'Subagente' : 'Subagent'), sub: '', sala: 1 })), COR_DO_CARTAO.entregue]] as const;
  const lado = cols.map(([, l]) => Math.max(1, Math.ceil(l.length / LIN))), cw = Math.min(330, (W - 60 - 3 * 34) / lado.reduce((a, b) => a + b)), ch = (H - 118) / LIN - 14; let x = 30;
  cols.forEach(([nome, l, cor], i) => {
    const w = lado[i]! * cw; g.fillStyle = cor; g.fillRect(x, 74, w - 12, 6); g.fillStyle = BRANCO; g.font = `400 46px ${MAO}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(cortar(g, nome, w - 12), x, 56);
    l.forEach((a, j) => {
      const px = x + Math.floor(j / LIN) * cw, py = 98 + (j % LIN) * (ch + 14), lw = cw - 14; g.save(); g.translate(px + lw / 2, py + ch / 2); g.rotate((r() - 0.5) * 0.035); g.fillStyle = '#0005'; g.fillRect(-lw / 2 + 4, -ch / 2 + 6, lw, ch); g.fillStyle = '#f6f2e6'; g.fillRect(-lw / 2, -ch / 2, lw, ch); g.fillStyle = PAPEIS[a.sala % PAPEIS.length]!; g.fillRect(-lw / 2, -ch / 2, lw, 13);
      g.fillStyle = TINTA; g.font = `400 34px ${MAO}`; g.textBaseline = 'middle'; g.fillText(cortar(g, a.nome, lw - 24), -lw / 2 + 12, a.sub ? -6 : 8); if (a.sub) { g.font = `400 24px ${MAO}`; g.fillStyle = '#4a5266'; g.fillText(cortar(g, a.sub, lw - 24), -lw / 2 + 12, 28); }
      g.fillStyle = VERMELHO; g.beginPath(); g.arc(0, -ch / 2 + 6, 6, 0, 7); g.fill(); g.restore();
    }); x += w + 34;
  });
}
/** Planta do andar: sala com gente trabalhando fica destacada, um ponto por agente. */
export function planta(g: G, salas: SalaNaPlanta[], colunas: number, idioma: Idioma, e: Estilo): void {
  const W = g.canvas.width, H = g.canvas.height, k = caneta(g, e.tinta, 4, 23), y0 = 116, cw = (W - 80 - (colunas - 1) * 6) / colunas, ch = (H - y0 - 60) / 2;
  folhaDe(g, e); k.fala(idioma === 'pt' ? 'Firma: planta do andar' : 'Firma: floor plan', 40, 78, 60, W - 80);
  for (const s of salas) {
    const x = 40 + s.col * (cw + 6), y = y0 + s.lin * (ch + 24), cor = s.ativa && e.malha ? '#0c1a4a' : e.tinta;
    if (s.ativa) { g.fillStyle = e.malha ? '#ffd21f' : '#ffe680'; g.fillRect(x, y, cw, ch); }
    caneta(g, e.traco, 5, s.col + s.lin * 9 + 3).caixa(x, y, cw, ch); caneta(g, cor, 4, 3).fala(s.nome, x + 12, y + 36, 32, cw - 20);
    for (const m of s.mesas) {
      const mx = x + cw * (0.46 + m.x / 10.5), my = y + 56 + (ch - 66) * (0.5 - m.y / 6.4), w = Math.min(40, cw * 0.17);
      g.strokeStyle = cor; g.globalAlpha = 0.7; g.lineWidth = 3; g.strokeRect(mx - w / 2, my - 11, w, 22); g.globalAlpha = 1;
      if (m.estado !== 'vaga') { g.beginPath(); g.arc(mx + w / 2 + 13, my, 9, 0, 7); g.fillStyle = { acesa: '#ffc400', chamando: AMBAR, quieta: e.papel }[m.estado]; g.fill(); g.strokeStyle = cor; g.stroke(); }
    }
  }
}
/** Telão: a daily em três colunas, sempre com o selo de que é montada do histórico. */
export function telaoDaDaily(g: G, estado: EstadoEscritorio, idioma: Idioma): void {
  const W = g.canvas.width, H = g.canvas.height, d = daily(estado), w = (W - 96) / 3;
  fundo(g, '#0c1a4a'); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = `800 58px ${LETRA}`; g.fillText('Daily', 48, 70);
  g.font = `400 27px ${LETRA}`; g.globalAlpha = 0.85; g.fillText(cortar(g, SELO_DAILY[idioma], W - 260), 214, 74); g.globalAlpha = 1;
  const cols = [['terminaram', d.terminaram.map((s) => s.titulo ?? (idioma === 'pt' ? 'Subagente' : 'Subagent')).reverse(), '#7fd0a0'], ['andando', d.andando.map((a) => nomeDe(a, idioma)), '#ffd21f'], ['travados', d.travados.map((a) => nomeDe(a, idioma)), AMBAR]] as const;
  cols.forEach(([id, nomes, cor], i) => {
    const x = 48 + i * w; g.fillStyle = cor; g.fillRect(x, 126, w - 28, 6); g.fillStyle = '#fff'; g.font = `700 38px ${LETRA}`; g.fillText(cortar(g, TEXTO_DA_DAILY[id][idioma], w - 90), x, 166); g.textAlign = 'right'; g.fillText(String(nomes.length), x + w - 28, 166); g.textAlign = 'left';
    g.font = `400 31px ${LETRA}`; const cabe = Math.floor((H - 240) / 50); nomes.slice(0, cabe).forEach((n, j) => { g.fillText(cortar(g, j === cabe - 1 && nomes.length > cabe ? `${idioma === 'pt' ? 'e mais' : 'and'} ${nomes.length - j}` : n, w - 34), x, 226 + j * 50); });
    if (!nomes.length) { g.globalAlpha = 0.6; g.fillText(idioma === 'pt' ? 'Nada ainda' : 'Nothing yet', x, 226); g.globalAlpha = 1; }
  });
}

/** Telão durante uma passagem de trabalho: quem o chefe chamou de uma vez, com a tarefa e o resultado de cada um. */
export function telaoDaPassagem(g: G, e: Encontro, idioma: Idioma): void {
  const W = g.canvas.width, H = g.canvas.height, pt = idioma === 'pt', cor = { trabalhando: '#ffd21f', entregou: '#7fd0a0', falhou: '#ff9d8a' } as const;
  fundo(g, '#0c1a4a'); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = `800 58px ${LETRA}`; g.fillText(cortar(g, TIPOS_DE_ENCONTRO.passagem.nome[idioma], W - 420), 48, 70); g.textAlign = 'right'; g.font = `700 34px ${LETRA}`; g.fillStyle = '#ffd21f'; g.fillText(TEXTO_DA_SITUACAO[e.situacao][idioma], W - 48, 72); g.textAlign = 'left'; g.fillRect(48, 122, W - 96, 5);
  const cabe = Math.floor((H - 170) / 74); e.participantes.slice(0, cabe).forEach((p, i) => {
    const y = 172 + i * 74, resto = i === cabe - 1 && e.participantes.length > cabe; g.fillStyle = resto ? '#fff' : cor[p.resultado]; g.beginPath(); g.arc(62, y, 11, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `600 36px ${LETRA}`; g.fillText(cortar(g, resto ? `${pt ? 'e mais' : 'and'} ${e.participantes.length - i}` : (p.titulo ?? (pt ? 'Subagente' : 'Subagent')), W - 400), 92, y);
    if (!resto) { g.textAlign = 'right'; g.font = `400 30px ${LETRA}`; g.fillText(TEXTO_DO_RESULTADO[p.resultado][idioma], W - 48, y); g.textAlign = 'left'; }
  });
}
/** Clarão âmbar em cima da mesa de quem precisa de você. */
export function brilho(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, d = g.createRadialGradient(64, 64, 2, 64, 64, 64); for (const [k, a] of [[0, 0.95], [0.18, 0.62], [0.5, 0.2], [1, 0]] as const) d.addColorStop(k, `rgba(255,150,24,${a})`);
  g.fillStyle = d; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

// ---------- telas das mesas
export function telaCentral(g: G, a: Agente, idioma: Idioma, agora: number): void {
  const W = g.canvas.width, H = g.canvas.height, e = H / 360, v = APARENCIA[a.estado], alerta = v.tela === 'alerta';
  fundo(g, alerta ? AMBAR : '#f6f7fb'); g.textBaseline = 'alphabetic'; g.fillStyle = '#0c1a4a';
  g.font = `800 ${44 * e}px ${LETRA}`; g.fillText(cortar(g, nomeDe(a, idioma), W - 64 * e), 32 * e, 76 * e);
  g.font = `400 ${31 * e}px ${LETRA}`; let linha = '', y = 132;
  for (const p of frase(a, idioma).split(' ')) { const nova = linha ? `${linha} ${p}` : p; if (linha && g.measureText(nova).width > W - 64 * e) { g.fillText(linha, 32 * e, y * e); linha = p; y += 42; if (y > 240) break; } else linha = nova; }
  if (y <= 240) g.fillText(cortar(g, linha, W - 64 * e), 32 * e, y * e);
  g.font = `600 ${28 * e}px 'Martian Mono Variable',monospace`; g.fillText(duracao(a.estadoDesde, agora), 32 * e, 318 * e);
}
export function codigo(g: G, semente: number): void {
  const r = sorteio(semente * 97 + 5), W = g.canvas.width, H = g.canvas.height, cores = ['#7fb0ff', '#c8a2ff', '#ffd27a', '#8fe0b0', '#d5dbee', '#d5dbee', '#ff9d8a'];
  fundo(g, '#131826'); let rec = 0;
  for (let y = 0; y < H; y += 24) {
    g.fillStyle = '#3a4460'; g.fillRect(12, y + 9, 14, 6); if (r() < 0.13) { rec = 0; continue; }
    rec = Math.max(0, Math.min(4, rec + Math.round((r() - 0.45) * 2.4))); let x = 48 + rec * 26; const n = 1 + Math.floor(r() * 4);
    for (let i = 0; i < n && x < W - 40; i++) { const w = Math.min(W - 24 - x, 22 + r() * 92); g.fillStyle = cores[Math.floor(r() * cores.length)]!; g.globalAlpha = 0.9; g.beginPath(); g.roundRect(x, y + 7, w, 9, 4); g.fill(); g.globalAlpha = 1; x += w + 12; }
  }
}
export function apagada(g: G): void { const d = g.createLinearGradient(0, 0, g.canvas.width, g.canvas.height); d.addColorStop(0, '#1b2029'); d.addColorStop(0.42, '#10131a'); d.addColorStop(0.43, '#0a0c11'); d.addColorStop(1, '#0d1016'); g.fillStyle = d; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
export function reflexo(g: G): void {
  const W = g.canvas.width, H = g.canvas.height; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(220,235,255,.10)'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.13)';
  for (const [a, b] of [[0.05, 0.26], [0.34, 0.42]] as const) { g.beginPath(); g.moveTo(W * a, H); g.lineTo(W * b, H); g.lineTo(W * (b + 0.5), 0); g.lineTo(W * (a + 0.5), 0); g.fill(); }
}
export function letreiro(g: G): void { // a placa da entrada: letras acesas, com halo
  const W = g.canvas.width, H = g.canvas.height; fundo(g, '#0a1230'); g.font = `800 ${H * 0.74}px ${LETRA}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#5b9dff';
  for (const [b, cor] of [[H * 0.22, '#5b9dff'], [H * 0.09, '#cfe2ff'], [0, '#fff']] as const) { g.shadowBlur = b; g.fillStyle = cor; g.fillText('Firma', W / 2, H * 0.54); } g.shadowBlur = 0; g.textAlign = 'left';
}
export function jogo(g: G): void {
  const W = g.canvas.width, H = g.canvas.height; fundo(g, '#151b3a'); g.fillStyle = '#2b3568'; for (let y = 14; y < H; y += 34) g.fillRect(W / 2 - 3, y, 6, 18);
  g.fillStyle = '#ffd21f'; g.fillRect(46, H * 0.34, 16, 96); g.fillStyle = '#7fc4ff'; g.fillRect(W - 62, H * 0.48, 16, 96); g.fillStyle = '#fff'; g.beginPath(); g.arc(W * 0.63, H * 0.42, 11, 0, 7); g.fill();
}
export function teclas(g: G): void {
  const W = g.canvas.width, H = g.canvas.height, F = [Array(14).fill(1), [...Array(13).fill(1), 2], [1.5, ...Array(12).fill(1), 1.5], [1.8, ...Array(11).fill(1), 2.2], [2.3, ...Array(10).fill(1), 2.7], [1.2, 1.2, 1.3, 6, 1.3, 1, 1, 1, 1]] as number[][], h = (H - 14) / 6;
  fundo(g, '#0c0d10');
  F.forEach((l, i) => { const u = (W - 14) / l.reduce((a, b) => a + b); let x = 7; l.forEach((t, j) => { const w = t * u, ponta = j === 0 || j === l.length - 1; g.fillStyle = (i === 0 && j === 0) || (i === 3 && j === l.length - 1) ? '#c98a2b' : ponta || (i === 5 && t !== 6) ? '#3b3e46' : '#565a64'; g.beginPath(); g.roundRect(x + 2.5, 9.5 + i * h, w - 5, h - 5, 6); g.fill(); g.fillStyle = '#ffffff17'; g.beginPath(); g.roundRect(x + 6, 11 + i * h, w - 12, h - 12, 5); g.fill(); x += w; }); });
}
/** Parede de espelho: claro em cima, chão refletido embaixo e dois brilhos. */
export function espelho(g: G): void {
  const W = g.canvas.width, H = g.canvas.height, d = g.createLinearGradient(0, 0, 0, H); for (const [k, cor] of [[0, '#dfe8ee'], [0.55, '#c3d0d9'], [0.72, '#a99b8b'], [1, '#8f7a64']] as const) d.addColorStop(k, cor); g.fillStyle = d; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.28)'; for (const [a, b] of [[0.08, 0.2], [0.26, 0.3], [0.62, 0.8]] as const) { g.beginPath(); g.moveTo(W * a, H); g.lineTo(W * b, H); g.lineTo(W * (b + 0.16), 0); g.lineTo(W * (a + 0.16), 0); g.fill(); }
  g.fillStyle = 'rgba(70,85,95,.5)'; for (const x of [W / 3, (W * 2) / 3]) g.fillRect(x - 1, 0, 2, H);
}
