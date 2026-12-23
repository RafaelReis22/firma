/** O leitor contra uma pasta ~/.claude de mentira, escrita no ritmo da leitura real e lida a cada 300 ms. */
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { estadoInicial, frase, nomeDe, reduzir } from '@firma/contrato';
import type { Agente, EstadoEscritorio, EventoEscritorio } from '@firma/contrato';
import { afterEach, beforeEach, it, vi } from 'vitest';
import { criarLeitor } from '../src/leitor/leitor.ts';
import { criarRegistros } from '../src/leitor/registros.ts';
import { criarNormalizador } from '../src/normalizador/normalizador.ts';
import { criarClaudeDeMentira, leituras, RAIZ, SEGREDO } from './apoio/claude-de-mentira.ts';

vi.mock('node:fs', async (original) => {
  const real = await original<typeof fs>();
  return { ...real, openSync: vi.fn(real.openSync), readFileSync: vi.fn(real.readFileSync) };
});

let casa: ReturnType<typeof criarClaudeDeMentira>, agora = 0;
beforeEach(() => { casa = criarClaudeDeMentira(); });
afterEach(() => casa.apagar());

function ligar() {
  const leitor = criarLeitor({ pasta: casa.pasta, normalizador: criarNormalizador(), agora: () => agora, registros: criarRegistros({ pasta: casa.pasta, vivo: (pid) => casa.vivos.has(pid), agora: () => agora, reserva: () => [] }) });
  let e = estadoInicial('ao_vivo');
  const eventos: EventoEscritorio[] = [];
  return { eventos, estado: () => e, ciclo: () => { const novos = leitor.ciclo(); eventos.push(...novos); e = novos.reduce(reduzir, e); return e; } };
}
type Ligado = ReturnType<typeof ligar>;
/** Toca um caso da leitura real de ponta a ponta. `ligarEm`: o servidor só sobe tantos ms depois do começo. */
function assistir(caso: number, ver: (e: EstadoEscritorio, ms: number) => void = () => {}, ligarEm = 0, ateMs = Infinity): Ligado {
  const ls = leituras.filter((l) => l.caso === caso), t0 = ls[0]!.epoca, leitor = ligar();
  let i = 0;
  for (agora = t0; agora <= Math.min(ls.at(-1)!.epoca + 3000, t0 + ateMs); agora += 300) {
    while (i < ls.length && ls[i]!.epoca <= agora) casa.tocar(ls[i++]!);
    if (agora - t0 >= ligarEm) ver(leitor.ciclo(), agora - t0);
  }
  return leitor;
}
const subs = (e: EstadoEscritorio) => Object.values(e.agentes).filter((a) => a.papel === 'subagente');
const epocaDe = (caso: number, status: string) => Number(leituras.find((l) => l.caso === caso && l.bruto?.status === status)!.bruto.statusUpdatedAt);

const T = Date.parse('2026-01-05T12:00:00Z'), ID = '11111111-2222-4333-8444-555555555555';
const registro = (status: string | undefined, em: number, resto: object = {}) => casa.registro({ pid: 7, sessionId: ID, cwd: RAIZ, startedAt: T, ...(status ? { status, statusUpdatedAt: em } : {}), ...resto }, em);
const hora = (em: number) => ({ timestamp: new Date(em).toISOString() });
const usa = (id: string, name: string, input: object, em: number) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }], stop_reason: 'tool_use' }, ...hora(em) });
const devolve = (id: string, em: number, resultado: object = {}) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id }] }, toolUseResult: resultado, ...hora(em) });
const fim = (em: number) => ({ type: 'assistant', message: { content: [{ type: 'text', text: 'PRIVADO' }], stop_reason: 'end_turn' }, ...hora(em) });
const pedido = (em: number) => ({ type: 'user', message: { role: 'user', content: 'PRIVADO' }, ...hora(em) });

it('caso real 1: nove subagentes com o próprio nome, chefe nunca disponível com equipe, e todos saem', () => {
  const descricoes = new Map(leituras.filter((l) => l.fonte === 'meta').map((l) => [`${l.sessaoId}:${l.agentId}`, l.bruto.description])), nomes = new Map<string, string>();
  const { estado } = assistir(1, (e) => {
    for (const a of subs(e)) if (a.titulo) nomes.set(a.id, a.titulo);
    const chefe = Object.values(e.agentes).find((a) => a.papel === 'principal');
    if (subs(e).length > 0) assert.notEqual(chefe?.estado, 'ocioso');
  });
  assert.deepEqual(Object.fromEntries(nomes), Object.fromEntries(descricoes));
  assert.deepEqual(estado().agentes, {}); assert.equal(estado().saidas.length, 9);
});
it('caso real 1: a mão sobe e desce em até 1 s, e é de quem pediu', () => {
  const maos = new Set<string>(); let subiu = 0, desceu = 0;
  const { eventos } = assistir(1, (e) => {
    const m = Object.values(e.agentes).filter((a) => a.estado === 'aguardando');
    m.forEach((a) => maos.add(`${nomeDe(a, 'pt')}: ${frase(a, 'pt')}`));
    if (m.length > 0) subiu ||= agora; else if (subiu) desceu ||= agora;
  });
  const negou = Number(leituras.filter((l) => l.caso === 1 && l.bruto?.status === 'idle' && l.epoca > subiu)[0]!.epoca);
  assert.deepEqual([...maos], ['Publicar no GitHub: Quer rodar git push']);
  assert.equal(eventos.filter((ev) => ev.tipo === 'agente.pediu').length, 1, 'nem por um instante a mão passa para outro');
  assert(subiu - epocaDe(1, 'waiting') <= 1000, `subiu em ${subiu - epocaDe(1, 'waiting')} ms`); assert(desceu - negou <= 1000, `desceu em ${desceu - negou} ms`);
});
it('caso real 2: comando deixado rodando e Esc', () => {
  const historia: string[] = [];
  assistir(2, (e) => Object.values(e.agentes).forEach((a) => { const f = frase(a, 'pt'); if (historia.at(-1) !== f) historia.push(f); }));
  assert(historia.includes('Esperando sleep'), JSON.stringify(historia)); assert.equal(historia.at(-1), 'Interrompido por você');
});
it('nenhum conteúdo sai, e o arquivo .key ao lado nunca é aberto', () => {
  vi.mocked(fs.openSync).mockClear(); vi.mocked(fs.readFileSync).mockClear();
  const { eventos } = assistir(1); assert(eventos.length > 60);
  assert.doesNotMatch(JSON.stringify(eventos), new RegExp(`PRIVADO|abacate|/Users/|--token|\\.output|${SEGREDO}`));
  const abertos = [...vi.mocked(fs.openSync).mock.calls, ...vi.mocked(fs.readFileSync).mock.calls].map(([f]) => String(f));
  assert(abertos.length > 100); assert.deepEqual(abertos.filter((f) => f.endsWith('.key')), []);
});
it('servidor ligado no meio: aparece quem ainda trabalha, com a mão já levantada e a história certa', () => {
  let primeiro: EstadoEscritorio | null = null;
  assistir(1, (e) => { primeiro ??= e; }, 21_000, 21_300);
  const e = primeiro!; assert.deepEqual(subs(e).map((a) => `${a.titulo}: ${a.estado}`), ['Publicar no GitHub: aguardando']);
  const chefe = Object.values(e.agentes).find((a) => a.papel === 'principal')!;
  assert.equal(chefe.estado, 'delegando'); assert.equal(chefe.titulo, 'Publicar o plano no GitHub'); assert.equal(chefe.entrouEm, new Date(1797970981964).toISOString());
  assert.deepEqual(chefe.batidas.map((b) => b.em), chefe.batidas.map((b) => b.em).sort(), 'cartão em ordem');
});
it('servidor ligado com a sessão já livre: só a principal, e as entregas são as que houve, com a hora em que houve', () => {
  const deQuemViuTudo = assistir(1).estado().saidas; casa.apagar(); casa = criarClaudeDeMentira();
  let primeiro: EstadoEscritorio | null = null;
  assistir(1, (e) => { primeiro ??= e; }, 36_000, 36_300);
  assert.deepEqual(Object.values(primeiro!.agentes).map((a) => frase(a, 'pt')), ['Disponível']);
  const resumo = (e: EstadoEscritorio['saidas']) => e.map((x) => `${x.titulo} ${x.motivo} ${x.saiuEm}`).sort(); assert.deepEqual(resumo(primeiro!.saidas), resumo(deQuemViuTudo));
});
it('processo morto equivale a registro apagado, e registro de processo morto nem entra', () => {
  agora = T; registro('busy', T); const l = ligar(); assert.equal(Object.keys(l.ciclo().agentes).length, 1);
  casa.vivos.clear(); agora += 300; assert.deepEqual(l.ciclo().agentes, {}); assert.deepEqual(ligar().ciclo().agentes, {});
});
it('registro lido pela metade não derruba a sessão; outra sessão no mesmo processo troca', () => {
  agora = T; registro('busy', T); const l = ligar(); l.ciclo();
  writeFileSync(casa.arquivoDoRegistro(7), '{"pid":7,"sess'); agora += 300; assert.deepEqual(Object.keys(l.ciclo().agentes), [ID]);
  registro('idle', agora, { sessionId: 'outra-sessao' }); agora += 300; assert.deepEqual(Object.keys(l.ciclo().agentes), ['outra-sessao']);
});
it('nome de arquivo e id estranhos são ignorados', () => {
  agora = T; registro('busy', T, { sessionId: '../../fora' }); for (const nome of ['abc.json', '9.json.tmp', '0.json', '8.json']) writeFileSync(join(casa.pasta, 'sessions', nome), JSON.stringify({ sessionId: nome === '8.json' ? 7 : 'x', cwd: RAIZ }));
  casa.vivos.add(0).add(8).add(9); assert.deepEqual(ligar().ciclo().agentes, {});
});
it('sessão retomada: a conversa de ontem não volta ao cartão, só o título', () => {
  agora = T + 600; const ontem = T - 86_400_000;
  casa.linha(ID, undefined, pedido(ontem), ontem); casa.linha(ID, undefined, usa('v', 'Read', { file_path: `${RAIZ}/velho.ts` }, ontem), ontem); casa.linha(ID, undefined, { type: 'ai-title', aiTitle: 'Arrumar o carrinho' }, ontem);
  casa.linha(ID, 'abc123', usa('w', 'Read', {}, ontem), ontem); casa.meta(ID, 'abc123', { description: 'De ontem' }, ontem);
  registro('busy', T + 500); const l = ligar(), a = l.ciclo().agentes[ID]!;
  assert.equal(a.titulo, 'Arrumar o carrinho'); assert.doesNotMatch(JSON.stringify(l.eventos), /velho|De ontem/); assert.equal(a.entrouEm, new Date(T).toISOString());
});
it('subagente que já tinha terminado fica de fora e volta se for retomado', () => {
  agora = T + 5000; casa.linha(ID, undefined, pedido(T + 100), T + 100); casa.meta(ID, 'abc123', { description: 'Roadmap' }, T + 200); casa.linha(ID, 'abc123', fim(T + 900), T + 900); registro('busy', T + 100);
  const l = ligar(); assert.equal(subs(l.ciclo()).length, 0);
  casa.linha(ID, 'abc123', pedido(T + 6000), T + 6000); agora = T + 6100;
  const [a] = subs(l.ciclo()); assert.equal(a?.titulo, 'Roadmap'); assert.equal(a.entrouEm, new Date(T + 6000).toISOString());
});
it('subagente parado há muito tempo, que nunca avisou o fim, não vira fantasma nem entrega', () => {
  agora = T + 20 * 60_000; casa.linha(ID, undefined, pedido(T + 100), T + 100); casa.linha(ID, undefined, usa('t1', 'Agent', { description: 'Roadmap' }, T + 200), T + 200);
  casa.linha(ID, undefined, devolve('t1', T + 210, { isAsync: true, agentId: 'abc123' }), T + 210); casa.meta(ID, 'abc123', { description: 'Roadmap', toolUseId: 't1' }, T + 210); casa.linha(ID, 'abc123', pedido(T + 220), T + 220);
  registro('busy', T + 100); const l = ligar(), e = l.ciclo(); assert.deepEqual(Object.values(e.agentes).map((a) => `${a.papel} ${a.estado}`), ['principal pensando']); assert.deepEqual(e.saidas, []);
});
it('subagente de subagente: chefe certo e tipo do meta.json, mesmo se tudo chegar numa leitura só', () => {
  agora = T; registro('busy', T); casa.linha(ID, undefined, pedido(T), T); const l = ligar(); l.ciclo();
  casa.linha(ID, undefined, usa('t1', 'Agent', { description: 'Preparar café' }, T + 1000), T + 1000); casa.linha(ID, undefined, devolve('t1', T + 1010, { isAsync: true, agentId: 'aaa111' }), T + 1010);
  casa.meta(ID, 'aaa111', { agentType: 'general-purpose', description: 'Preparar café', toolUseId: 't1', spawnDepth: 1 }, T + 1010);
  casa.linha(ID, 'aaa111', usa('t2', 'Agent', { description: 'Olhar' }, T + 1100), T + 1100); casa.linha(ID, 'aaa111', devolve('t2', T + 1110, { isAsync: true, agentId: 'bbb222' }), T + 1110);
  casa.meta(ID, 'bbb222', { agentType: 'code-reviewer', description: 'Olhar', toolUseId: 't2', spawnDepth: 2 }, T + 1110); casa.linha(ID, 'bbb222', pedido(T + 1120), T + 1120);
  agora = T + 1300; const e = l.ciclo(), neto = e.agentes[`${ID}:bbb222`]!;
  assert.equal(neto.paiId, `${ID}:aaa111`); assert.equal(neto.departamento, 'revisao'); assert.equal(neto.tipoAgente, 'code-reviewer');
});
it('agente interno do Claude Code, sem meta.json, não vira pessoa', () => {
  agora = T; registro('busy', T); casa.linha(ID, undefined, pedido(T), T); casa.linha(ID, 'acompact-1f2e', pedido(T), T); const l = ligar(); l.ciclo(); agora += 3000; assert.equal(subs(l.ciclo()).length, 0);
});
it('claude -p, sem situação no registro: a resposta final encerra o turno', () => {
  agora = T; registro(undefined, T); casa.linha(ID, undefined, pedido(T), T); const l = ligar(), estado = () => (l.ciclo().agentes[ID] as Agente).estado;
  assert.equal(estado(), 'pensando'); casa.linha(ID, undefined, fim(T + 500), T + 500); agora = T + 600; assert.equal(estado(), 'ocioso');
});
it('mesma sessão em dois processos: vale o registro mais novo, sem piscar', () => {
  agora = T + 100; registro('idle', T); casa.registro({ pid: 8, sessionId: ID, cwd: RAIZ, startedAt: T, status: 'busy', statusUpdatedAt: T + 50 }, T + 50); const l = ligar();
  assert.equal(l.ciclo().agentes[ID]?.estado, 'pensando'); const antes = l.eventos.length; agora += 300; l.ciclo(); assert.equal(l.eventos.length, antes);
});
it('conversa que muda de pasta de projeto é achada pelo nome', () => {
  agora = T; registro('busy', T); const outra = join(casa.pasta, 'projects', '-outra', `${ID}.jsonl`); mkdirSync(dirname(outra)); writeFileSync(outra, `${JSON.stringify({ type: 'ai-title', aiTitle: 'Roadmap' })}\n`);
  assert.equal(ligar().ciclo().agentes[ID]?.titulo, 'Roadmap');
});
it('leitura básica chega à tela por evento, uma vez, e some quando o registro volta', () => {
  agora = T; const l = ligar(); l.ciclo(); fs.renameSync(join(casa.pasta, 'sessions'), join(casa.pasta, 'guardada')); l.ciclo(); agora += 2300;
  assert.equal(l.ciclo().leitura, 'basica'); agora += 300; l.ciclo(); fs.renameSync(join(casa.pasta, 'guardada'), join(casa.pasta, 'sessions')); assert.equal(l.ciclo().leitura, 'completa');
  assert.deepEqual(l.eventos.map((ev) => ev.tipo), ['escritorio.leitura', 'escritorio.leitura']);
});
it('tarefa do escritório: o registro dela some e ela continua na mesa, com a resposta, até fecharem', () => {
  agora = T; const n = criarNormalizador({ origemDaSessao: () => 'lancado' }), leitor = criarLeitor({ pasta: casa.pasta, normalizador: n, agora: () => agora, registros: criarRegistros({ pasta: casa.pasta, vivo: (pid) => casa.vivos.has(pid), agora: () => agora, reserva: () => [] }), lancada: (id) => id === ID });
  let e = n.lancou(ID, RAIZ, 'Listar rotas', T).reduce(reduzir, estadoInicial('ao_vivo')); const passar = (evs: EventoEscritorio[] = []) => { agora += 300; e = [...evs, ...leitor.ciclo()].reduce(reduzir, e); return e.agentes[ID]; };
  registro(undefined, T); casa.linha(ID, undefined, usa('r', 'Read', { file_path: `${RAIZ}/src/rotas.ts` }, T + 100), T + 100); assert.equal(frase(passar()!, 'pt'), 'Lendo src/rotas.ts'); assert.equal(e.agentes[ID]?.titulo, 'Listar rotas');
  casa.vivos.clear(); casa.fechar(ID); assert(passar()); assert.equal(frase(passar(n.entregou(ID, 0.01, true, agora))!, 'pt'), 'Resposta pronta'); assert.equal(passar(n.fechou(ID, agora, 'terminou')), undefined);
});
