/** Acesso (BASE §11): código de um uso, cookie, Host e Origin com porta, cabeçalhos. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { InjectOptions } from 'fastify';
import { PORTAS, VERSAO_CONTRATO } from '@firma/contrato';
import { afterEach, it } from 'vitest';
import { criarEscritorio } from '../src/escritorio/escritorio.ts';
import { criarAcesso } from '../src/http/acesso.ts';
import { criarHttp } from '../src/http/http.ts';

const HOST = `127.0.0.1:${PORTAS.servidor}`, ORIGEM = `http://${HOST}`;
const limpezas: (() => unknown)[] = [];
afterEach(async () => { for (const f of limpezas.splice(0)) await f(); });

function subir(opcoes: { dev?: boolean; web?: string } = {}) {
  const codigos: string[] = [];
  const acesso = criarAcesso({ dev: opcoes.dev ?? false, aoTrocarCodigo: (c) => codigos.push(c) });
  const app = criarHttp({ acesso, escritorio: criarEscritorio(), comandos: { executar: async (c) => ({ aceito: false, comandoId: c.comandoId, erro: { codigo: 'nao_disponivel', mensagem: 'x' } }), resultado: () => null }, web: opcoes.web ?? null });
  limpezas.push(() => app.close());
  const pedir = (o: InjectOptions) => app.inject({ ...o, headers: { host: HOST, ...o.headers } });
  const entrar = async () => String((await pedir({ url: `/entrar?codigo=${codigos.at(-1)}` })).headers['set-cookie']).split(';')[0]!;
  return { codigos, pedir, entrar };
}
const comando = (cookie: string, headers: Record<string, string> = {}): InjectOptions => ({
  method: 'POST', url: '/api/comandos', headers: { cookie, origin: ORIGEM, 'content-type': 'application/json', ...headers },
  payload: JSON.stringify({ tipo: 'agente.parar', comandoId: '3f2b8c1e-6d47-4a53-9b0a-2c1d5e7f8a90', agenteId: 'a', confirmado: true }),
});

it('saúde é livre e diz só a versão', async () => {
  const r = await subir().pedir({ url: '/api/saude' });
  assert.equal(r.statusCode, 200); assert.deepEqual(r.json(), { ok: true, versao: VERSAO_CONTRATO });
});
it('sem cookie, com cookie errado ou com o próprio código no cookie: 401', async () => {
  const { pedir, codigos } = subir();
  for (const cookie of ['', 'firma=x', `firma=${codigos[0]}`]) {
    const r = await pedir(comando(cookie)); assert.equal(r.statusCode, 401, cookie); assert.equal(r.json().erro.codigo, 'nao_autorizado');
  }
});
it('código: 128 bits, vale um uso, e outro é anunciado', async () => {
  const { pedir, codigos } = subir(), [codigo] = codigos;
  assert.match(codigo!, /^[0-9a-f]{32}$/);
  const r = await pedir({ url: `/entrar?codigo=${codigo}` });
  assert.equal(r.statusCode, 303); assert.equal(r.headers.location, '/');
  const cookie = String(r.headers['set-cookie']);
  assert.match(cookie, /^firma=[\w-]{43}; /); assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Strict/); assert.match(cookie, /Path=\//); assert(!cookie.includes(codigo!));
  assert.equal(r.headers['cache-control'], 'no-store'); assert.equal(r.headers['referrer-policy'], 'no-referrer');
  assert.equal(codigos.length, 2); assert.notEqual(codigos[1], codigo);
  for (const url of [`/entrar?codigo=${codigo}`, '/entrar', '/entrar?codigo=', '/entrar?codigo=a&codigo=b', `/entrar?codigo=${'é'.repeat(16)}`]) {
    const de_novo = await pedir({ url }); assert.equal(de_novo.statusCode, 401, url); assert.equal(de_novo.headers['set-cookie'], undefined);
  }
  assert.equal(codigos.length, 2, 'código errado não gasta o atual');
});
it('quem já entrou e recarrega o endereço do código não gasta outro', async () => {
  const { pedir, entrar, codigos } = subir(), cookie = await entrar();
  assert.equal((await pedir({ url: `/entrar?codigo=${codigos[0]}`, headers: { cookie } })).statusCode, 303); assert.equal(codigos.length, 2);
});
it('Host estranho é recusado em qualquer rota', async () => {
  const { pedir } = subir();
  for (const host of ['localhost:4760', '127.0.0.1', `127.0.0.1:${PORTAS.web}`, 'evil.com', `evil.com:${PORTAS.servidor}`, `${HOST}.evil.com`]) for (const url of ['/api/saude', '/', '/nada']) assert.equal((await pedir({ url, headers: { host } })).statusCode, 403, host);
});
it('Origin de outra porta é recusado, mesmo com o cookie certo', async () => {
  const { pedir, entrar } = subir(), cookie = await entrar();
  for (const origin of [`http://127.0.0.1:${PORTAS.web}`, 'http://127.0.0.1:3000', 'http://127.0.0.1', `http://localhost:${PORTAS.servidor}`, `https://${HOST}`, 'null', 'https://evil.com']) {
    const r = await pedir(comando(cookie, { origin })); assert.equal(r.statusCode, 403, origin); assert.equal(r.json().erro.codigo, 'origem_recusada'); assert.equal(r.headers['access-control-allow-origin'], undefined);
  }
  const { origin: _, ...semOrigem } = comando(cookie).headers as Record<string, string>;
  assert.equal((await pedir({ ...comando(cookie), headers: semOrigem })).statusCode, 403, 'POST sem Origin');
  assert.equal((await pedir({ url: '/api/saude', headers: { cookie, origin: 'http://127.0.0.1:3000' } })).statusCode, 403, 'GET com Origin alheio');
});
it('Sec-Fetch-Site: só same-origin e none passam', async () => {
  const { pedir } = subir();
  for (const [site, status] of [['same-origin', 200], ['none', 200], ['same-site', 403], ['cross-site', 403]] as const) assert.equal((await pedir({ url: '/api/saude', headers: { 'sec-fetch-site': site } })).statusCode, status, site);
});
it('em desenvolvimento, a porta da web também entra, e só ela', async () => {
  const { pedir, entrar } = subir({ dev: true }), cookie = await entrar();
  assert.equal((await pedir(comando(cookie, { origin: `http://127.0.0.1:${PORTAS.web}` }))).statusCode, 501);
  assert.equal((await pedir(comando(cookie, { origin: 'http://127.0.0.1:3000' }))).statusCode, 403);
});
it('comandos: só JSON, até 16 KB, sem devolver o que veio', async () => {
  const { pedir, entrar } = subir(), cookie = await entrar();
  const casos: InjectOptions[] = [
    { ...comando(cookie), payload: '{"PRIVADO' }, { ...comando(cookie), payload: '[]' }, { ...comando(cookie), payload: JSON.stringify({ tipo: 'PRIVADO' }) },
    { ...comando(cookie), payload: JSON.stringify({ texto: 'PRIVADO'.repeat(3000) }) }, { ...comando(cookie, { 'content-type': 'text/plain' }), payload: 'PRIVADO' }, { ...comando(cookie, { 'content-type': 'application/x-www-form-urlencoded' }), payload: 'a=PRIVADO' },
  ];
  for (const c of casos) { const r = await pedir(c); assert.equal(r.statusCode, 400, r.body); assert.equal(r.json().aceito, false); assert.equal(r.json().erro.codigo, 'comando_invalido'); assert.doesNotMatch(r.body, /PRIVADO/); }
  const futuro = await pedir(comando(cookie)); assert.equal(futuro.statusCode, 501); assert.equal(futuro.json().erro.codigo, 'nao_disponivel');
});
it('toda resposta leva os cabeçalhos de proteção, inclusive a recusa e o 404', async () => {
  const { pedir } = subir();
  for (const o of [{ url: '/api/saude' }, { url: '/nada' }, { url: '/api/saude', headers: { host: 'evil.com' } }]) {
    const { headers } = await pedir(o);
    assert.match(String(headers['content-security-policy']), /default-src 'self'.*frame-ancestors 'none'/); assert.equal(headers['x-content-type-options'], 'nosniff'); assert.equal(headers['cross-origin-resource-policy'], 'same-origin'); assert.equal(headers['referrer-policy'], 'no-referrer');
  }
});
it('serve a web pronta, sem sair da pasta', async () => {
  const web = mkdtempSync(join(tmpdir(), 'firma-web-')); limpezas.push(() => rmSync(web, { recursive: true }));
  writeFileSync(join(web, 'index.html'), '<title>Firma</title>'); writeFileSync(join(web, '.env'), 'PRIVADO');
  const { pedir } = subir({ web });
  assert.match((await pedir({ url: '/' })).body, /<title>Firma/);
  for (const url of ['/.env', '/../../../etc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/api/nada']) { const r = await pedir({ url }); assert(r.statusCode >= 400 && r.statusCode < 500, url); assert.doesNotMatch(r.body, /PRIVADO|root:/); }
});
