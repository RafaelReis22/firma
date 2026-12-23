import type { PassThrough } from 'node:stream';
import fastifyStatic from '@fastify/static';
import { lerComando, VERSAO_CONTRATO } from '@firma/contrato';
import type { CodigoErro, RespostaComando } from '@firma/contrato';
import Fastify from 'fastify';
import type { FastifyReply } from 'fastify';
import type { Tarefas } from '../comandos/tarefas.ts';
import type { Escritorio } from '../escritorio/escritorio.ts';
import type { Acesso } from './acesso.ts';
import { transmitir } from './eventos.ts';

const STATUS: Record<CodigoErro, number> = { comando_invalido: 400, nao_autorizado: 401, origem_recusada: 403, nao_encontrado: 404, conflito: 409, limite: 429, falha_interna: 500, nao_disponivel: 501 };

const CABECALHOS = {
  // blob: e wasm são da cena 3D: textura e malha comprimida dentro do .glb. Nada vem de outro endereço.
  'content-security-policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
};

export function criarHttp(opcoes: { acesso: Acesso; escritorio: Escritorio; comandos: Pick<Tarefas, 'executar' | 'resultado'>; /** Pasta da web pronta; null = não há build. */ web: string | null }) {
  const { acesso } = opcoes;
  // Sem logger: o do Fastify escreveria endereço com código de acesso e, num erro, corpo de pedido.
  const app = Fastify({ logger: false, bodyLimit: 16 * 1024 });
  app.removeContentTypeParser('text/plain');

  const recusar = (reply: FastifyReply, codigo: CodigoErro, mensagem: string, comandoId: string | null = null) =>
    reply.code(STATUS[codigo]).send({ aceito: false, comandoId, erro: { codigo, mensagem } } satisfies RespostaComando);

  app.addHook('onRequest', async (pedido, reply) => {
    reply.headers(CABECALHOS);
    if (!acesso.origemAceita(pedido.method, pedido.headers)) return recusar(reply, 'origem_recusada', 'pedido de outro endereço');
  });
  const exigirCookie = async (pedido: { headers: Parameters<Acesso['autorizado']>[0] }, reply: FastifyReply) => {
    reply.header('cache-control', 'no-store');
    if (!acesso.autorizado(pedido.headers)) return recusar(reply, 'nao_autorizado', 'abra o endereço com o código que está no terminal');
  };

  app.setNotFoundHandler((_, reply) => recusar(reply, 'nao_encontrado', 'não existe'));
  // Mensagem fixa: a original pode citar um pedaço do que chegou.
  app.setErrorHandler((erro: { statusCode?: number }, _, reply) => ((erro.statusCode ?? 500) < 500 ? recusar(reply, 'comando_invalido', 'pedido inválido: envie JSON de até 16 KB') : recusar(reply, 'falha_interna', 'algo falhou no servidor')));

  app.get('/api/saude', (_, reply) => reply.header('cache-control', 'no-store').send({ ok: true, versao: VERSAO_CONTRATO }));

  app.get<{ Querystring: { codigo?: unknown } }>('/entrar', (pedido, reply) => {
    reply.header('cache-control', 'no-store');
    if (acesso.autorizado(pedido.headers)) return reply.redirect('/', 303);
    const cookie = acesso.trocarPorCookie(pedido.query.codigo);
    if (cookie === null) return reply.code(401).type('text/plain; charset=utf-8').send('Código inválido ou já usado. O código novo está no terminal.');
    return reply.header('set-cookie', cookie).redirect('/', 303);
  });

  const abertas = new Set<PassThrough>();
  app.get('/api/eventos', { onRequest: exigirCookie }, (_, reply) => {
    const saida = transmitir(opcoes.escritorio);
    abertas.add(saida);
    saida.on('close', () => abertas.delete(saida));
    return reply.type('text/event-stream; charset=utf-8').send(saida);
  });
  // Sem isto, close() esperaria para sempre por quem está com a aba aberta.
  app.addHook('preClose', async () => { for (const saida of abertas) saida.destroy(); });

  app.post('/api/comandos', { onRequest: exigirCookie }, async (pedido, reply) => {
    const lido = lerComando(pedido.body);
    if (!lido.ok) return recusar(reply, 'comando_invalido', lido.mensagem);
    const resposta = await opcoes.comandos.executar(lido.comando);
    return reply.code(resposta.aceito ? 200 : STATUS[resposta.erro.codigo]).send(resposta);
  });

  app.get<{ Params: { agenteId: string } }>('/api/tarefas/:agenteId', { onRequest: exigirCookie }, (pedido, reply) => {
    const resultado = opcoes.comandos.resultado(pedido.params.agenteId);
    return resultado ? reply.send(resultado) : recusar(reply, 'nao_encontrado', 'não há tarefa do escritório com este agente');
  });

  if (opcoes.web !== null) app.register(fastifyStatic, { root: opcoes.web, dotfiles: 'ignore' });
  return app;
}
