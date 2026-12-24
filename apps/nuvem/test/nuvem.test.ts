/** Da máquina da nuvem até a mesa: gancho, caderno, pacote fechado, mural e a tela. Nada aqui usa a internet. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { estadoInicial, frase, reduzir } from '@firma/contrato';
import type { EstadoEscritorio, EventoEscritorio } from '@firma/contrato';
import { abrir, criarChaves, criarToken, fechar, MAX_CORPO, resumo, salaDe } from '@firma/servidor/cofre';
import { criarNormalizador } from '@firma/servidor/normalizador';
import { criarNuvem, RITMO } from '@firma/servidor/nuvem';
import { afterEach, describe, it, vi } from 'vitest';
import { criarMural } from '../ponto/mural.js';
import { enxugar } from '../src/gancho.ts';
import { empacotar, montarPlugin } from '../src/pacote.ts';
import { criarRemessa } from '../src/remessa.ts';

type Payload = Record<string, unknown> & { hook_event_name: string; session_id: string };
const reais = readFileSync(new URL('./eventos-reais.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { execucao: number; chegadaMs: number; payload: Payload });
const T = Date.parse('2026-12-24T17:00:00Z'), J = JSON.stringify;
const chaves = criarChaves(), envio = criarToken(), leitura = criarToken(), outra = criarChaves();

/** Um mural de verdade com a guarda em memória, e a Firma do outro lado dele. */
function montar() {
  let agora = T, caiu = false, pedidos = 0;
  const caixa = new Map<string, unknown>();
  const guarda = { get: async (c: string) => structuredClone(caixa.get(c) ?? null), set: async (c: string, v: unknown) => { caixa.set(c, structuredClone(v)); } };
  const mural = criarMural({ guarda: () => guarda, agora: () => agora, confere: (p: Request, papel: string) => p.headers.get('authorization') === `Bearer ${papel === 'envio' ? envio : leitura}` });
  const buscar = (async (url: string, init: RequestInit) => { pedidos++; if (caiu) throw new TypeError('sem rede'); return mural.GET(new Request(url, { headers: init.headers })); }) as unknown as typeof fetch;
  const n = criarNormalizador(), eventos: EventoEscritorio[] = [], ditos: string[] = [];
  let e = estadoInicial('ao_vivo');
  const nuvem = criarNuvem({ config: { endereco: 'https://mural.teste', leitura, privada: chaves.privada }, estado: () => e, aplicar: (evs) => { for (const ev of n.repassar(evs)) { eventos.push(ev); e = reduzir(e, ev); } }, agora: () => agora, buscar, dizer: (f) => ditos.push(f) });
  const deixar = async (sala: string, numero: number, corpo: string, token = envio) => (await mural.POST(new Request('https://mural.teste/api/mural', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: J({ sala, n: numero, corpo }) }))).status;
  return { nuvem, caixa, eventos, ditos, mural, deixar, estado: (): EstadoEscritorio => e, passar: (ms: number) => { agora += ms; }, hora: () => agora, cair: (v: boolean) => { caiu = v; }, pedidos: () => pedidos };
}
const entregar = (m: ReturnType<typeof montar>, sessao: string, r: ReturnType<typeof criarRemessa>) => { const sala = salaDe(envio, sessao); return m.deixar(sala, r.ultimo(), fechar(chaves.publica, sala, r.pacote())); };
const S = 'b0b0b0b0-1111-4222-8333-444455556666';
const passo = (nome: string, resto: object = {}): Payload => ({ hook_event_name: nome, session_id: S, cwd: '/home/user/loja', ...resto });
const usa = (id: string, nome: string, entrada: object, resto: object = {}) => passo('PreToolUse', { tool_name: nome, tool_use_id: id, tool_input: entrada, ...resto });

describe('cofre', () => {
  const pacote = { v: 1 as const, sessao: 'nuvem-x', presentes: [], eventos: [{ a: 'segredo' }] }, sala = salaDe(envio, 'x');
  it('só a chave certa abre, e só na sala certa', () => {
    const f = fechar(chaves.publica, sala, pacote);
    assert.deepEqual(abrir(chaves.privada, sala, f), pacote); assert.equal(abrir(outra.privada, sala, f), null); assert.equal(abrir(chaves.privada, salaDe(envio, 'y'), f), null);
    const mexido = Buffer.from(f, 'base64url'); mexido[70]! ^= 1; assert.equal(abrir(chaves.privada, sala, mexido.toString('base64url')), null);
    for (const lixo of ['', 'a', 'A'.repeat(500), '....']) assert.equal(abrir(chaves.privada, sala, lixo), null);
  });
  it('o mesmo pacote nunca sai igual, e nada dele aparece por fora', () => {
    const a = fechar(chaves.publica, sala, pacote); assert.notEqual(a, fechar(chaves.publica, sala, pacote)); assert.doesNotMatch(Buffer.from(a, 'base64url').toString('latin1'), /segredo|nuvem-x/);
  });
  it('sessão que não se diz da nuvem não abre: ninguém se passa por agente deste computador', () => { assert.equal(abrir(chaves.privada, sala, fechar(chaves.publica, sala, { ...pacote, sessao: S })), null); });
});

describe('gancho', () => {
  it('eventos reais: conversa, resposta e conteúdo de arquivo não entram nem no caderno', () => {
    for (const { payload } of reais) assert.doesNotMatch(J(enxugar(payload)), /Leia notas|cafe acabou|Responda APENAS|last_assistant|transcript|does not exist.*Note/);
  });
});

describe('do aviso até a mesa', () => {
  const execucao = (i: number) => reais.filter((r) => r.execucao === i);
  it('uma sessão real chega inteira: o chefe, o subagente com o nome certo e a saída dos dois', async () => {
    const m = montar(), linhas = execucao(1), id = linhas[0]!.payload.session_id, r = criarRemessa(id), vistos = new Set<string>();
    for (const { payload, chegadaMs } of linhas) {
      r.receber(enxugar(payload), T + chegadaMs); assert.equal(await entregar(m, id, r), 200); m.passar(3000); await m.nuvem.passada();
      for (const a of Object.values(m.estado().agentes)) vistos.add(`${a.papel}: ${a.titulo}`);
    }
    assert.deepEqual([...vistos].sort(), ['principal: null', 'subagente: Contar linhas do arquivo notas.txt'].concat([...vistos].filter((v) => v === 'subagente: null')).sort());
    assert.deepEqual(m.estado().agentes, {}, 'SessionEnd esvazia a sala'); assert.deepEqual(m.estado().saidas.map((s) => [s.titulo, s.motivo]), [['Contar linhas do arquivo notas.txt', 'terminou']]);
    assert.doesNotMatch(J(m.eventos), /notas\.txt com Read|cafe|\/Users\//);
  });
  it('comando só leva o programa: argumento com segredo fica na nuvem', async () => {
    const m = montar(), r = criarRemessa(S); r.receber(passo('UserPromptSubmit'), T); r.receber(usa('a', 'Bash', { command: 'curl -H "Authorization: tok_abacate" https://x.dev && npm test' }), T + 100);
    await entregar(m, S, r); await m.nuvem.passada();
    const a = m.estado().agentes[`nuvem-${S}`]!; assert.equal(frase(a, 'pt'), 'Testando com npm test'); assert.equal(a.projeto, 'loja'); assert.doesNotMatch(J(r.pacote()), /abacate/);
  });
  it('conversa sem projeto não mostra o nome da pasta de casa', () => {
    const r = criarRemessa(S); r.receber({ ...passo('SessionStart'), cwd: '/home/claude' }, T); assert.match(J(r.pacote()), /"projeto":"Conversa na nuvem"/);
  });
  it('pedido levanta a mão, e o passo seguinte baixa', async () => {
    const m = montar(), r = criarRemessa(S), ver = async () => { await entregar(m, S, r); m.passar(3000); await m.nuvem.passada(); return m.estado().agentes[`nuvem-${S}`]!.estado; };
    r.receber(passo('UserPromptSubmit'), T); r.receber(usa('a', 'Bash', { command: 'git push' }), T + 100); r.receber(passo('PermissionRequest', { tool_name: 'Bash' }), T + 200); r.relogio(T + 1500);
    assert.equal(await ver(), 'aguardando'); r.receber(passo('PostToolUse', { tool_use_id: 'a', tool_name: 'Bash' }), T + 9000); assert.equal(await ver(), 'pensando'); r.receber(passo('Stop'), T + 9500); assert.equal(await ver(), 'ocioso');
  });
  it('dois subagentes do mesmo tipo chamados juntos: sem certeza, entram sem nome em vez de nome trocado', () => {
    const r = criarRemessa(S); r.receber(passo('UserPromptSubmit'), T);
    r.receber(usa('a', 'Agent', { description: 'Tela', subagent_type: 'geral' }), T + 10); r.receber(usa('b', 'Agent', { description: 'Banco', subagent_type: 'geral' }), T + 11);
    r.receber(passo('SubagentStart', { agent_id: 'x1', agent_type: 'geral' }), T + 50); r.relogio(T + 2000); assert.doesNotMatch(J(r.pacote()), /Tela|Banco/);
    r.receber(passo('PostToolUse', { tool_name: 'Agent', tool_use_id: 'b', tool_response: { agentId: 'x1', status: 'async_launched' } }), T + 2100); assert.match(J(r.pacote()), /Banco/); assert.doesNotMatch(J(r.pacote()), /Tela/);
  });
  it('mensageiro que cai e relê o caderno não repete nada na tela', async () => {
    const m = montar(), notas: [Payload, number][] = [[passo('UserPromptSubmit'), T], [usa('a', 'Read', { file_path: '/home/user/loja/a.ts' }), T + 500], [passo('PostToolUse', { tool_use_id: 'a' }), T + 700], [usa('b', 'Edit', { file_path: '/home/user/loja/b.ts' }), T + 5000]];
    const ler = () => { const r = criarRemessa(S); for (const [p, em] of notas) r.receber(p, em); return r; };
    await entregar(m, S, ler()); await m.nuvem.passada(); const antes = m.eventos.length, batidas = J(m.estado().agentes[`nuvem-${S}`]!.batidas);
    const r = ler(); r.relogio(T + 9000); m.passar(5000); await entregar(m, S, r); await m.nuvem.passada(); assert.equal(m.eventos.length, antes); assert.equal(J(m.estado().agentes[`nuvem-${S}`]!.batidas), batidas);
  });
  it('conversa longa: a Firma aberta no meio ainda vê quem está na mesa, e o pacote cabe', async () => {
    const r = criarRemessa(S); r.receber(passo('UserPromptSubmit'), T);
    for (let i = 0; i < 3000; i++) { r.receber(usa(`f${i}`, 'Read', { file_path: `/home/user/loja/src/pasta-${i % 37}/arquivo-${i}.ts` }), T + 1000 + i * 400); r.receber(passo('PostToolUse', { tool_use_id: `f${i}` }), T + 1200 + i * 400); }
    const m = montar(), sala = salaDe(envio, S), corpo = fechar(chaves.publica, sala, r.pacote()); assert(corpo.length < MAX_CORPO, String(corpo.length));
    await m.deixar(sala, r.ultimo(), corpo); await m.nuvem.passada(); assert.equal(m.estado().agentes[`nuvem-${S}`]?.projeto, 'loja');
  });
});

describe('a Firma desconfia', () => {
  const pronto = async () => { const m = montar(), r = criarRemessa(S); r.receber(passo('UserPromptSubmit'), T); r.receber(usa('a', 'Bash', { command: 'npm test' }), T + 100); await entregar(m, S, r); await m.nuvem.passada(); return { m, r, ele: () => m.estado().agentes[`nuvem-${S}`] }; };
  it('sem o token certo ninguém escreve nem lê', async () => {
    const m = montar(); assert.equal(await m.deixar('a'.repeat(32), 1, 'A'.repeat(100), leitura), 401);
    assert.equal((await m.mural.GET(new Request('https://x/api/mural', { headers: { authorization: `Bearer ${envio}` } }))).status, 401);
    assert.equal(await m.deixar('../x', 1, 'A'.repeat(100)), 400); assert.equal(await m.deixar('a'.repeat(32), 1, 'A'.repeat(MAX_CORPO + 1)), 400);
  });
  it('evento forjado com a chave pública: sai de outra sessão, com texto proibido ou como tarefa lançada, e não entra', async () => {
    const m = montar(), sala = salaDe(envio, S), r = criarRemessa(S); r.receber(passo('SessionStart'), T); const p = r.pacote(), [bom] = p.eventos as EventoEscritorio[];
    const mau = [{ ...bom, seq: 1, sessaoId: S, agenteId: S }, { ...bom, seq: 2, dados: { ...(bom as { dados: object }).dados, origem: 'lancado' } }, { ...bom, seq: 3, dados: { ...(bom as { dados: object }).dados, projeto: '/Users/alguem' } }, { v: 1, tipo: 'x' }, null];
    await m.deixar(sala, 5, fechar(chaves.publica, sala, { ...p, eventos: mau })); await m.nuvem.passada(); assert.deepEqual(m.estado().agentes, {});
  });
  it('sessão que silencia no meio do trabalho vira "sem sinal"; se volta, retoma o que fazia', async () => {
    const { m, r, ele } = await pronto(); assert.equal(ele()?.estado, 'testando'); m.passar(6 * 60_000); await m.nuvem.passada(); assert.equal(ele()?.estado, 'sem_sinal');
    await entregar(m, S, r); await m.nuvem.passada(); assert.equal(ele()?.estado, 'testando');
  });
  it('sessão parada há mais de 35 min, ou que saiu do mural, vai embora', async () => {
    const a = await pronto(); a.m.passar(36 * 60_000); await a.m.nuvem.passada(); assert.equal(a.ele(), undefined);
    const b = await pronto(); b.m.caixa.clear(); await b.m.nuvem.passada(); assert.equal(b.ele(), undefined);
  });
  it('sem internet: avisa uma vez, guarda o que tem por 5 min e depois não afirma mais nada', async () => {
    const { m, ele } = await pronto(); m.cair(true); await m.nuvem.passada(); m.passar(60_000); await m.nuvem.passada(); assert.equal(m.ditos.length, 1); assert.equal(ele()?.estado, 'testando'); assert.equal(m.nuvem.ritmo(), RITMO.vazio);
    m.passar(5 * 60_000); await m.nuvem.passada(); assert.equal(ele()?.estado, 'sem_sinal'); m.cair(false); await m.nuvem.passada(); assert.equal(m.ditos.length, 2);
  });
  it('sem novidade, o pacote não volta pela rede', async () => {
    const { m } = await pronto(), sala = salaDe(envio, S), n = (m.caixa.get(`sala:${sala}`) as { n: number }).n;
    const r = (await (await m.mural.GET(new Request(`https://x/api/mural?tenho=${sala}.${n}`, { headers: { authorization: `Bearer ${leitura}` } }))).json()) as { salas: object[] }; assert.deepEqual(Object.keys(r.salas[0]!), ['sala', 'n', 'em']);
  });
});

describe('o plugin montado', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'firma-nuvem-'));
  afterEach(() => { try { process.kill(Number(readFileSync(join(pasta, 'caderno', `${S}.pid`), 'utf8'))); } catch { /* já saiu */ } });
  it('roda como na nuvem: o gancho não fala nada, o mensageiro entrega e o computador abre', async () => {
    const recebidos: { sala: string; corpo: string }[] = [];
    const servidor = createServer((q, s) => { let t = ''; q.on('data', (d) => { t += d; }); q.on('end', () => { if (q.headers.authorization === `Bearer ${envio}`) recebidos.push(JSON.parse(t)); s.end('{}'); }); });
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
    const { port } = servidor.address() as { port: number };
    for (const { nome, conteudo } of await montarPlugin({ endereco: `http://127.0.0.1:${port}`, envio, publica: chaves.publica })) { mkdirSync(dirname(join(pasta, nome)), { recursive: true }); writeFileSync(join(pasta, nome), conteudo); }
    const env = { ...process.env, FIRMA_NUVEM_PASTA: join(pasta, 'caderno'), HTTPS_PROXY: '', HTTP_PROXY: '', http_proxy: '', https_proxy: '' };
    const gancho = (p: object, noVm = 'true') => execFileSync(process.execPath, [join(pasta, 'gancho.mjs')], { input: J(p), env: { ...env, CLAUDE_CODE_REMOTE: noVm } }).toString();
    assert.equal(gancho(passo('UserPromptSubmit'), ''), ''); assert.throws(() => readFileSync(join(pasta, 'caderno', `${S}.jsonl`)), 'no computador ele não anota nada');
    assert.equal(gancho(passo('UserPromptSubmit', { prompt: 'abacate' })), ''); assert.equal(gancho(usa('a', 'Bash', { command: 'npm test' })), '');
    await vi.waitFor(() => { const u = recebidos.at(-1); assert(u); assert.match(J(abrir(chaves.privada, u.sala, u.corpo)), /npm test/); }, { timeout: 8000, interval: 200 });
    assert.equal(gancho(passo('SessionEnd')), ''); await vi.waitFor(() => assert.throws(() => readFileSync(join(pasta, 'caderno', `${S}.pid`))), { timeout: 6000 });
    assert.match(J(abrir(chaves.privada, recebidos.at(-1)!.sala, recebidos.at(-1)!.corpo)), /agente\.saiu/); assert.doesNotMatch(readFileSync(join(pasta, 'caderno', `${S}.jsonl`), 'utf8'), /abacate/);
    servidor.close(); rmSync(pasta, { recursive: true, force: true });
  }, 25_000);
  it('gancho com entrada quebrada sai calado e bem', async () => {
    const p = spawn(process.execPath, [new URL('../src/gancho.ts', import.meta.url).pathname], { env: { ...process.env, CLAUDE_CODE_REMOTE: 'true' } }); p.stdin.end('{quebrado'); assert.equal(await new Promise((r) => p.on('close', r)), 0);
  });
  it('o zip abre em outro programa e traz o que o Claude precisa', async () => {
    const zip = join(mkdtempSync(join(tmpdir(), 'firma-zip-')), 'p.zip'); writeFileSync(zip, await empacotar({ endereco: 'https://x.dev', envio, publica: chaves.publica }));
    const nomes = execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n').sort(); execFileSync('unzip', ['-tq', zip]);
    assert.deepEqual(nomes, ['.claude-plugin/plugin.json', 'config.json', 'gancho.mjs', 'hooks/hooks.json', 'mensageiro.mjs', 'skills/testar/SKILL.md', 'testar.mjs']);
    assert.doesNotMatch(execFileSync('unzip', ['-p', zip]).toString(), new RegExp(`${leitura}|${chaves.privada}`), 'o plugin não leva a chave que abre'); assert.equal(resumo(envio).length, 64);
  }, 20_000);
});
