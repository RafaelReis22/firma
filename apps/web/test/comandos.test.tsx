import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { estadoInicial } from '@firma/contrato';
import type { Comando, RespostaComando, ResultadoTarefa, TipoComando } from '@firma/contrato';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from '../src/App.tsx';
import { problemaDoTexto } from '../src/comandos/validar.ts';
import { fonteDeTeste } from './apoio.ts';

vi.mock('../src/estado/midia.ts', async (original) => ({ ...(await original<object>()), temWebgl: () => false }));

const servidor = { comandos: [] as Comando[], responder: (c: Comando): RespostaComando | null => ({ aceito: true, comandoId: c.comandoId, agenteId: 't1' }), resultado: null as ResultadoTarefa | null };
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

beforeEach(() => {
  servidor.comandos = [];
  servidor.responder = (c) => ({ aceito: true, comandoId: c.comandoId, agenteId: 't1' });
  servidor.resultado = null;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith('/api/tarefas/')) return servidor.resultado ? json(servidor.resultado) : json({}, 404);
    const comando = JSON.parse(String(init?.body)) as Comando;
    servidor.comandos.push(comando);
    const resposta = servidor.responder(comando);
    if (!resposta) throw new TypeError('rede');
    return json(resposta);
  }));
});
afterEach(() => void vi.unstubAllGlobals());

async function abrir(capacidades: TipoComando[] = ['tarefa.criar', 'agente.parar']) {
  const t = fonteDeTeste(estadoInicial('ao_vivo', capacidades, [{ id: 'loja', nome: 'Loja online' }, { id: 'blog', nome: 'Blog' }]));
  const usuario = userEvent.setup();
  render(<App fonte={t.fonte} idioma="pt" listaAberta />);
  await act(async () => {});
  return { ...t, usuario, mudar: (f: () => void) => act(async () => f()) };
}

async function ateConferir(usuario: ReturnType<typeof userEvent.setup>, texto: string) {
  await usuario.click(await screen.findByRole('button', { name: 'Dar tarefa' }));
  await usuario.selectOptions(screen.getByRole('combobox', { name: 'Projeto' }), 'blog');
  await usuario.type(screen.getByRole('textbox', { name: 'Tarefa' }), texto);
  await usuario.click(screen.getByRole('button', { name: 'Conferir' }));
}
const confirmar = (usuario: ReturnType<typeof userEvent.setup>) => usuario.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Dar tarefa' }));

test('sem a capacidade, a tela não oferece tarefa', async () => {
  await abrir([]);
  expect(screen.queryByRole('button', { name: 'Dar tarefa' })).toBeNull();
});

test('nada é enviado antes do sim, e a conferência mostra projeto, texto, leitura e teto', async () => {
  const { usuario, mudar, entrou } = await abrir();
  await ateConferir(usuario, 'Liste os testes');
  const caixa = within(screen.getByRole('dialog'));
  for (const fato of ['Blog', 'Liste os testes', 'Somente leitura']) expect(caixa.getByText(fato)).toBeTruthy();
  expect(caixa.getByText(/US\$\s0,50/)).toBeTruthy();
  expect(servidor.comandos).toEqual([]);
  await confirmar(usuario);
  expect(servidor.comandos).toEqual([expect.objectContaining({ tipo: 'tarefa.criar', projetoId: 'blog', texto: 'Liste os testes', confirmado: true })]);
  expect(screen.queryByRole('dialog')).toBeNull();
  await mudar(() => entrou('t1', 'Liste os testes', { origem: 'lancado' }));
  expect(screen.getByRole('complementary', { name: 'Cartão de ponto' })).toBeTruthy();
});

test('texto que o contrato recusa nem chega à conferência', () => {
  expect([' ', 'x'.repeat(2001), '/deploy', 'leia @/etc/passwd', 'leia @../fora', 'leia @src/../../fora', 'leia @.env', 'leia @src/App.tsx'].map(problemaDoTexto)).toEqual(['vazio', 'longo', 'barra', 'arquivo', 'arquivo', 'arquivo', 'protegido', null]);
});

test('duas tarefas rodando: diz o que fazer, e a nova tentativa é outro pedido', async () => {
  const { usuario } = await abrir();
  servidor.responder = (c) => ({ aceito: false, comandoId: c.comandoId, erro: { codigo: 'limite', mensagem: 'já há 2 tarefas rodando' } });
  await ateConferir(usuario, 'Outra');
  await confirmar(usuario);
  expect(screen.getByRole('alert').textContent).toBe('Já há duas tarefas rodando. Espere uma terminar ou pare uma delas.');
  await confirmar(usuario);
  expect(new Set(servidor.comandos.map((c) => c.comandoId)).size).toBe(2);
});

test('sem resposta do servidor, repetir usa o mesmo pedido para não rodar duas vezes', async () => {
  const { usuario } = await abrir();
  servidor.responder = () => null;
  await ateConferir(usuario, 'Outra');
  await confirmar(usuario);
  expect(screen.getByRole('alert').textContent).toMatch(/^A Firma não respondeu/);
  await confirmar(usuario);
  expect(new Set(servidor.comandos.map((c) => c.comandoId)).size).toBe(1);
});

test('resposta pronta aparece como texto puro e só sai da sala depois de confirmar', async () => {
  const { usuario, mudar, entrou, estado } = await abrir();
  servidor.resultado = { agenteId: 't1', situacao: 'terminou', texto: '3 rotas:\n<b>GET</b> /a', custoUsd: 0.01 };
  await mudar(() => { entrou('t1', 'Liste as rotas', { origem: 'lancado' }); estado('t1', 'ocioso', null, 'resposta_pronta'); });
  await usuario.click(screen.getByRole('button', { name: /^Liste as rotas: Resposta pronta/ }));
  const resposta = await screen.findByRole('region', { name: 'Resposta' });
  expect(resposta.querySelector('.lancada__texto')!.textContent).toBe('3 rotas:\n<b>GET</b> /a');
  expect(resposta.querySelector('b')).toBeNull();
  await usuario.click(screen.getByRole('button', { name: 'Descartar resposta' }));
  expect(servidor.comandos).toEqual([]);
  await usuario.click(screen.getByRole('button', { name: 'Descartar' }));
  expect(servidor.comandos).toEqual([expect.objectContaining({ tipo: 'agente.parar', agenteId: 't1', confirmado: true })]);
});

test('tarefa que falhou diz que falhou, sem resposta', async () => {
  const { usuario, mudar, entrou, estado } = await abrir();
  servidor.resultado = { agenteId: 't1', situacao: 'falhou', texto: null, custoUsd: null };
  await mudar(() => { entrou('t1', 'Liste as rotas', { origem: 'lancado' }); estado('t1', 'erro'); });
  await usuario.click(screen.getByRole('button', { name: /^Liste as rotas/ }));
  expect(await screen.findByText('A tarefa falhou e não deixou resposta.')).toBeTruthy();
});

test('parar pede confirmação e espera o agente sair; sessão observada não tem parar', async () => {
  const { usuario, mudar, entrou, estado, saiu } = await abrir();
  await mudar(() => { entrou('t1', 'Tarefa longa', { origem: 'lancado' }); estado('t1', 'lendo', 'a.ts'); entrou('s', 'Sessão minha'); });
  await usuario.click(screen.getByRole('button', { name: /^Tarefa longa/ }));
  await usuario.click(await screen.findByRole('button', { name: 'Parar tarefa' }));
  await usuario.click(screen.getByRole('button', { name: 'Deixar rodando' }));
  expect(servidor.comandos).toEqual([]);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Parar tarefa' }));
  await usuario.keyboard('{Enter}');
  await usuario.click(screen.getByRole('button', { name: 'Parar' }));
  expect(servidor.comandos).toHaveLength(1);
  expect(screen.getByText('Parando…')).toBeTruthy();
  await mudar(() => saiu('t1', 'parado'));
  await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull());
  await usuario.click(screen.getByRole('button', { name: /^Sessão minha/ }));
  expect(screen.queryByRole('button', { name: 'Parar tarefa' })).toBeNull();
});

test('com a caixa aberta, Esc e as teclas soltas não mexem no cartão por baixo', async () => {
  const { usuario, mudar, entrou } = await abrir();
  await mudar(() => entrou('s', 'Sessão minha'));
  await usuario.click(screen.getByRole('button', { name: /^Sessão minha/ }));
  await usuario.click(await screen.findByRole('button', { name: 'Dar tarefa' }));
  act(() => (document.activeElement as HTMLElement).blur());
  await usuario.keyboard('{Escape}');
  expect(screen.getByRole('complementary', { name: 'Cartão de ponto' })).toBeTruthy();
});
