/** Lançar, ler e parar (BASE §10), com processos de verdade e um claude falso. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { frase, PORTAS } from '@firma/contrato';
import type { EventoEscritorio, RespostaComando, ResultadoTarefa } from '@firma/contrato';
import type { InjectOptions } from 'fastify';
import { afterEach, beforeEach, it, vi } from 'vitest';
import { lerProjetos } from '../src/comandos/projetos.ts';
import { criarTarefas } from '../src/comandos/tarefas.ts';
import { criarEscritorio } from '../src/escritorio/escritorio.ts';
import { criarAcesso } from '../src/http/acesso.ts';
import { criarHttp } from '../src/http/http.ts';
import { criarNormalizador } from '../src/normalizador/normalizador.ts';
import { claudeQueTrabalha, repositorioHostil } from './apoio/claude-que-trabalha.ts';

const host = `127.0.0.1:${PORTAS.servidor}`, MINUTO = 60_000;
let raiz = '', falso: ReturnType<typeof claudeQueTrabalha>, hostil: ReturnType<typeof repositorioHostil>, fim: (() => Promise<unknown>)[] = [];
beforeEach(() => { raiz = realpathSync(mkdtempSync(join(tmpdir(), 'firma-tarefas-'))); falso = claudeQueTrabalha(raiz); hostil = repositorioHostil(raiz); vi.stubEnv('PATH', `${falso.bin}:${process.env.PATH}`); });
afterEach(async () => { for (const f of fim.splice(0)) await f(); vi.unstubAllEnvs(); rmSync(raiz, { recursive: true, force: true }); });

async function subir() {
  let codigo = '', agora = Date.now();
  const projetos = [{ id: 'loja', nome: 'Loja', caminho: hostil.pasta }], escritorio = criarEscritorio({ capacidades: ['tarefa.criar', 'agente.parar'], projetos }), eventos: EventoEscritorio[] = [];
  escritorio.ouvir((ev) => eventos.push(ev));
  const normalizador = criarNormalizador({ origemDaSessao: (id) => (tarefas.lancada(id) ? 'lancado' : 'observado') });
  const tarefas = criarTarefas({ projetos, normalizador, publicar: escritorio.aplicar, agora: () => agora });
  const app = criarHttp({ acesso: criarAcesso({ dev: false, aoTrocarCodigo: (c) => { codigo = c; } }), escritorio, comandos: tarefas, web: null });
  fim.push(async () => { const parou = tarefas.encerrar(); const t = setInterval(() => { agora += 1000; }, 20); await parou; clearInterval(t); await app.close(); });
  const cookie = String((await app.inject({ url: `/entrar?codigo=${codigo}`, headers: { host } })).headers['set-cookie']).split(';')[0]!;
  const pedir = (o: InjectOptions) => app.inject({ ...o, headers: { host, cookie, origin: `http://${host}`, ...o.headers } });
  const mandar = async (corpo: object) => { const r = await pedir({ method: 'POST', url: '/api/comandos', payload: { comandoId: randomUUID(), confirmado: true, ...corpo } }); return { status: r.statusCode, corpo: r.json<RespostaComando>(), cru: r.body }; };
  const criar = async (texto: string, resto: object = {}) => { const r = await mandar({ tipo: 'tarefa.criar', projetoId: 'loja', texto, ...resto }); assert(r.corpo.aceito, r.cru); return r.corpo.agenteId!; };
  const ler = async (id: string) => { const r = await pedir({ url: `/api/tarefas/${id}` }); return { status: r.statusCode, corpo: r.json<ResultadoTarefa>() }; };
  const esperar = (id: string, situacao: ResultadoTarefa['situacao']) => vi.waitFor(async () => { tarefas.relogio(); assert.equal((await ler(id)).corpo.situacao, situacao); }, 5000);
  return { app, escritorio, normalizador, tarefas, eventos, pedir, mandar, criar, ler, esperar, passar: (ms: number) => { agora += ms; tarefas.relogio(); }, agente: (id: string) => escritorio.estado().agentes[id] };
}
const vivo = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const nasceu = (n = 1) => vi.waitFor(() => { assert.equal(falso.chamadas().length, n); return falso.chamadas().at(-1)!; }, 5000);

it('os argumentos são exatamente os da BASE, na ordem, e nada que a tela mande a mais chega ao processo', async () => {
  const { criar } = await subir(), texto = 'Liste as rotas --model opus --dangerously-skip-permissions';
  const id = await criar(texto, { args: ['--dangerously-skip-permissions'], model: 'opus', cwd: '/', caminho: '/etc', sessaoId: 'x', env: { PATH: '/' }, permissionMode: 'bypassPermissions' });
  const c = await nasceu();
  assert.deepEqual(c.args, ['-p', '--session-id', id, '--setting-sources', 'user', '--safe-mode', '--disable-slash-commands', '--strict-mcp-config', '--permission-mode', 'dontAsk', '--max-budget-usd', '0.50', '--output-format', 'json', '--model', 'haiku', '--tools', 'Read,Grep,Glob', '--disallowedTools', 'Read(**/.env*)']);
  assert.equal(c.texto, texto); assert.equal(c.pasta, hostil.pasta); assert.match(id, /^[0-9a-f-]{36}$/);
});
it('repositório hostil: nem o gancho nem o apiKeyHelper rodam; sem a trava, rodariam', async () => {
  const { criar, esperar } = await subir(); await esperar(await criar('Liste as rotas'), 'terminou'); assert.deepEqual(hostil.armadilhas(), []);
  execFileSync('claude', ['-p'], { cwd: hostil.pasta, input: 'oi' }); assert.equal(hostil.armadilhas().length, 2, 'a armadilha funciona');
});
it('a resposta sai só na rota dela; o agente fica com "Resposta pronta" até o usuário fechar, sem sinal nenhum', async () => {
  const { criar, esperar, ler, agente, mandar, eventos, escritorio } = await subir(), id = await criar('Liste as rotas sem teste');
  assert.equal(agente(id)?.origem, 'lancado'); assert.equal(agente(id)?.titulo, 'Liste as rotas sem teste'); assert.equal(agente(id)?.projeto, 'hostil'); await esperar(id, 'terminou');
  assert.deepEqual((await ler(id)).corpo, { agenteId: id, situacao: 'terminou', texto: 'RESPOSTA-SECRETA: 3 rotas\nsem teste', custoUsd: 0.0123 });
  assert.equal(frase(agente(id)!, 'pt'), 'Resposta pronta'); assert.equal(agente(id)?.custoUsd, 0.0123);
  assert.doesNotMatch(JSON.stringify([eventos, escritorio.estado()]), new RegExp(`RESPOSTA-SECRETA|${raiz}`));
  assert.equal((await mandar({ tipo: 'agente.parar', agenteId: id })).status, 200); assert.equal(agente(id), undefined); assert.equal((await ler(id)).status, 404);
});
it('sem ninguém fechar, a resposta sai sozinha em 10 minutos', async () => {
  const { criar, esperar, passar, agente, ler } = await subir(), id = await criar('oi'); await esperar(id, 'terminou');
  passar(9 * MINUTO); assert(agente(id)); passar(MINUTO + 1); assert.equal(agente(id), undefined); assert.equal((await ler(id)).status, 404);
});
it('falhou: a tela sabe que falhou e não recebe resposta nem mensagem de erro', async () => {
  const { criar, esperar, ler, agente, eventos } = await subir();
  for (const texto of ['quebre', 'dê erro', 'mande lixo']) { const id = await criar(texto); await esperar(id, 'falhou'); assert.equal((await ler(id)).corpo.texto, null); assert.equal(agente(id)?.estado, 'erro'); }
  assert.doesNotMatch(JSON.stringify(eventos), /RESPOSTA-SECRETA/);
});
it('passou de 10 minutos: é parada e conta como falha', async () => {
  const { criar, esperar, passar } = await subir(), id = await criar('demore'), { pid } = await nasceu(); passar(10 * MINUTO + 1); await esperar(id, 'falhou'); assert.equal(vivo(pid), false);
});
it('no máximo duas por vez, e a terceira não cria processo; pedido repetido roda uma vez só', async () => {
  const { criar, mandar } = await subir(), igual = { tipo: 'tarefa.criar', projetoId: 'loja', texto: 'demore', comandoId: randomUUID() };
  const [a, b] = await Promise.all([mandar(igual), mandar(igual)]); assert.deepEqual(a, b); assert.deepEqual(await mandar(igual), a); await criar('demore'); await nasceu(2);
  const terceira = await mandar({ tipo: 'tarefa.criar', projetoId: 'loja', texto: 'demore' }); assert.equal(terceira.status, 429); assert(!terceira.corpo.aceito && terceira.corpo.erro.codigo === 'limite');
  await new Promise((r) => { setTimeout(r, 300); }); assert.equal(falso.chamadas().length, 2);
});
it('parar: SIGINT basta para quem obedece, e o agente sai', async () => {
  const { criar, mandar, esperar, agente, eventos, ler } = await subir(), id = await criar('demore'), { pid } = await nasceu();
  assert.equal((await mandar({ tipo: 'agente.parar', agenteId: id })).status, 200); await esperar(id, 'parada');
  assert.equal(vivo(pid), false); assert.equal(agente(id), undefined); assert.equal((await ler(id)).corpo.texto, null); assert(eventos.some((ev) => ev.tipo === 'agente.saiu' && ev.dados.motivo === 'parado'));
  const de_novo = await mandar({ tipo: 'agente.parar', agenteId: id }); assert.equal(de_novo.status, 409);
});
it('parar: quem ignora o SIGINT recebe SIGTERM depois de 5 s, nunca antes', async () => {
  const { criar, mandar, esperar, passar } = await subir(), id = await criar('teimoso'), { pid } = await nasceu(); await mandar({ tipo: 'agente.parar', agenteId: id });
  await vi.waitFor(() => assert.equal(falso.sinais(), 'INT')); passar(4900); await new Promise((r) => { setTimeout(r, 200); }); assert.equal(vivo(pid), true); assert.equal((await mandar({ tipo: 'agente.parar', agenteId: id })).status, 409);
  passar(101); await esperar(id, 'parada'); assert.equal(vivo(pid), false); assert.equal(falso.sinais(), 'INT');
});
it('sessão observada não é parada pela tela, nem com ordem direta ao servidor', async () => {
  const { mandar, escritorio, normalizador, agente } = await subir(); escritorio.aplicar(normalizador.registro(JSON.stringify({ sessionId: 'dele', cwd: raiz, status: 'busy' }), Date.now()));
  const r = await mandar({ tipo: 'agente.parar', agenteId: 'dele' }); assert.equal(r.status, 404); assert.equal(agente('dele')?.origem, 'observado');
});
it('projeto desconhecido, pasta que sumiu, claude ausente e comando de versão futura: recusados, sem agente novo', async () => {
  const { mandar, escritorio } = await subir(), tarefa = { tipo: 'tarefa.criar', projetoId: 'loja', texto: 'oi' };
  assert.equal((await mandar({ ...tarefa, projetoId: 'outro' })).status, 404); assert.equal((await mandar({ ...tarefa, texto: 'veja @/etc/passwd' })).status, 400); assert.equal((await mandar({ tipo: 'pedido.responder', pedidoId: 'p', decisao: 'permitir' })).status, 501);
  vi.stubEnv('PATH', '/nada'); const semClaude = await mandar(tarefa); assert.equal(semClaude.status, 500); assert.doesNotMatch(semClaude.cru, new RegExp(raiz));
  vi.stubEnv('PATH', falso.bin); rmSync(hostil.pasta, { recursive: true }); assert.equal((await mandar(tarefa)).status, 404);
  assert.deepEqual(escritorio.estado().agentes, {}); assert.equal(falso.chamadas().length, 0);
});
it('a rota da resposta exige cookie e só conhece tarefa do escritório', async () => {
  const { pedir } = await subir(); assert.equal((await pedir({ url: '/api/tarefas/x', headers: { cookie: '' } })).statusCode, 401); assert.equal((await pedir({ url: '/api/tarefas/x' })).statusCode, 404); assert.equal((await pedir({ url: '/api/tarefas/__proto__' })).statusCode, 404);
});
it('servidor fechando: para tudo o que criou, conta quantas, e não aceita mais nada', async () => {
  const { criar, tarefas, mandar, passar } = await subir(); await criar('demore'); await criar('teimoso'); await nasceu(2); const pids = falso.chamadas().map((c) => c.pid);
  const saida = tarefas.encerrar(); assert.equal((await mandar({ tipo: 'tarefa.criar', projetoId: 'loja', texto: 'oi' })).status, 501);
  await vi.waitFor(() => assert.equal(falso.sinais(), 'INT')); passar(5001); assert.deepEqual(await saida, { paradas: 2, teimosas: 0 }); assert.deepEqual(pids.map(vivo), [false, false]); assert.equal(falso.chamadas().length, 2);
});
it('projetos.json: só entra o que tem id, nome e pasta que existe; o caminho é resolvido', () => {
  const arquivo = join(raiz, 'projetos.json'), atalho = join(raiz, 'atalho'); symlinkSync(hostil.pasta, atalho); mkdirSync(join(raiz, 'ok'));
  assert.deepEqual(lerProjetos(arquivo), { projetos: [], recusados: 0 }, 'sem arquivo não é erro');
  writeFileSync(arquivo, JSON.stringify([{ id: 'a', nome: 'Loja', caminho: atalho }, { id: 'a', nome: 'Repetido', caminho: atalho }, { id: 'b', nome: '/Users/x/y', caminho: join(raiz, 'ok') }, { id: '../c', nome: 'C', caminho: raiz }, { id: 'd', nome: 'D', caminho: 'relativo' }, { id: 'e', nome: 'E', caminho: join(raiz, 'nao-existe') }, { id: 'f', nome: 'F', caminho: arquivo }, 7]));
  assert.deepEqual(lerProjetos(arquivo), { projetos: [{ id: 'a', nome: 'Loja', caminho: hostil.pasta }], recusados: 7 });
  writeFileSync(arquivo, '{'); assert.deepEqual(lerProjetos(arquivo), { projetos: [], recusados: 1 });
});
