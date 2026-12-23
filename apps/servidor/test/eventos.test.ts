/** Estado em memória e SSE: instantâneo uma vez, depois eventos, com ping a cada 15 s. */
import assert from 'node:assert/strict';
import { get } from 'node:http';
import type { Readable } from 'node:stream';
import { PORTAS } from '@firma/contrato';
import type { EstadoEscritorio, EventoEscritorio } from '@firma/contrato';
import { afterEach, it, vi } from 'vitest';
import { criarEscritorio } from '../src/escritorio/escritorio.ts';
import { criarAcesso } from '../src/http/acesso.ts';
import { criarHttp } from '../src/http/http.ts';
import { criarNormalizador } from '../src/normalizador/normalizador.ts';

const host = `127.0.0.1:${PORTAS.servidor}`, T = Date.parse('2026-01-05T12:00:00Z'), ID = '11111111-2222-4333-8444-555555555555';
const registro = (status: string, em: number) => JSON.stringify({ sessionId: ID, cwd: '/Users/dev/exemplo', status, statusUpdatedAt: em });
const limpezas: (() => unknown)[] = [];
afterEach(async () => { vi.useRealTimers(); for (const f of limpezas.splice(0)) await f(); });

async function subir() {
  let codigo = '';
  const escritorio = criarEscritorio(), app = criarHttp({ acesso: criarAcesso({ dev: false, aoTrocarCodigo: (c) => { codigo = c; } }), escritorio, comandos: { executar: () => Promise.reject(new Error()), resultado: () => null }, web: null });
  limpezas.push(() => app.close());
  const cookie = String((await app.inject({ url: `/entrar?codigo=${codigo}`, headers: { host } })).headers['set-cookie']).split(';')[0]!;
  const conectar = async () => {
    const r = await app.inject({ url: '/api/eventos', headers: { host, cookie }, payloadAsStream: true }), corpo: Readable = r.stream();
    let texto = '';
    corpo.setEncoding('utf8').on('data', (t: string) => { texto += t; });
    return { r, corpo, texto: () => texto, blocos: () => texto.split('\n\n').filter(Boolean).map((b) => { const [tipo, dados] = b.split('\n'); return { tipo: tipo!.replace('event: ', ''), dados: dados ? (JSON.parse(dados.replace('data: ', '')) as unknown) : null }; }) };
  };
  return { app, escritorio, conectar, cookie };
}

it('sem cookie não há eventos', async () => {
  const { app } = await subir();
  assert.equal((await app.inject({ url: '/api/eventos', headers: { host } })).statusCode, 401);
});
it('manda o instantâneo com o que já aconteceu, depois só o que é novo', async () => {
  const { escritorio, conectar } = await subir(), n = criarNormalizador();
  escritorio.aplicar(n.registro(registro('idle', T), T));
  const a = await conectar();
  assert.match(String(a.r.headers['content-type']), /^text\/event-stream/); assert.equal(a.r.headers['cache-control'], 'no-store');
  await vi.waitFor(() => assert.equal(a.blocos().length, 1));
  const foto = a.blocos()[0]!; assert.equal(foto.tipo, 'instantaneo');
  const estado = foto.dados as EstadoEscritorio; assert.equal(estado.agentes[ID]?.estado, 'ocioso'); assert.deepEqual(estado.capacidades, []); assert.equal(estado.modo, 'ao_vivo');
  escritorio.aplicar(n.registro(registro('busy', T + 1000), T + 1000));
  await vi.waitFor(() => assert.equal(a.blocos().length, 2));
  const ev = a.blocos()[1]!; assert.equal(ev.tipo, 'evento'); assert.equal((ev.dados as EventoEscritorio).seq, estado.seq + 1);
  const b = await conectar(); await vi.waitFor(() => assert.equal(b.blocos().length, 1));
  assert.deepEqual(b.blocos()[0]!.dados, escritorio.estado());
});
it('quem fecha a aba deixa de ser ouvinte', async () => {
  // Soquete de verdade, em porta sorteada: inject() não simula queda de conexão.
  const { app, escritorio, cookie } = await subir(), { port } = new URL(await app.listen({ host: '127.0.0.1', port: 0 }));
  const aba = get({ host: '127.0.0.1', port, path: '/api/eventos', headers: { host, cookie } }, (r) => r.resume());
  aba.on('error', () => {});
  await vi.waitFor(() => assert.equal(escritorio.ouvintes(), 1)); aba.destroy(); await vi.waitFor(() => assert.equal(escritorio.ouvintes(), 0));
});
it('ping a cada 15 s', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const { conectar } = await subir(), a = await conectar();
  vi.advanceTimersByTime(30_000);
  await vi.waitFor(() => assert.equal(a.texto().match(/^: ping$/gm)?.length, 2));
});
it('aba parada que não lê é desligada, em vez de encher a memória', async () => {
  const { escritorio, conectar } = await subir(), n = criarNormalizador(), a = await conectar();
  a.corpo.pause(); escritorio.aplicar(n.registro(registro('idle', T), T));
  for (let i = 0; i < 20_000 && escritorio.ouvintes() > 0; i++) escritorio.aplicar(n.registro(registro(i % 2 ? 'idle' : 'busy', T + i), T + i));
  await vi.waitFor(() => assert.equal(escritorio.ouvintes(), 0));
});
it('desligar o servidor encerra as conexões abertas', async () => {
  const { app, conectar } = await subir(); await conectar();
  await app.close();
});
