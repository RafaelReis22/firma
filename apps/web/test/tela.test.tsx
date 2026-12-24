import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FRASE_LEITURA_BASICA, estadoInicial } from '@firma/contrato';
import type { PropsCena } from '@firma/contrato';
import { beforeEach, expect, test, vi } from 'vitest';
import { App } from '../src/App.tsx';
import { fonteDeTeste } from './apoio.ts';
import { midiasLigadas } from './setup.ts';

const naTela = vi.hoisted(() => ({ webgl: true, cena: null as unknown, quebrar: false, holograma: null as null | { op: { tela: unknown; aoEscolher: (e: object) => void }; vistas: { tipo: string }[]; fechou: boolean } }));
vi.mock('../src/estado/midia.ts', async (original) => ({ ...(await original<object>()), temWebgl: () => naTela.webgl }));
vi.mock('@firma/cena', () => ({
  Cena: (props: unknown) => {
    if (naTela.quebrar) throw new Error('sem placa de vídeo');
    naTela.cena = props;
    return <div data-testid="cena" />;
  },
  ouvirMesa: () => () => {},
}));
vi.mock('@firma/cena/central', () => ({
  Central: class {
    constructor(op: never, _dados: unknown, vista: { tipo: string }) { naTela.holograma = { op, vistas: [vista], fechou: false }; }
    atualizar() {}
    margens() {}
    mostrar(vista: { tipo: string }) { naTela.holograma!.vistas.push(vista); }
    fechar() { naTela.holograma!.fechou = true; }
  },
}));
const cena = () => naTela.cena as PropsCena;

beforeEach(() => Object.assign(naTela, { webgl: true, cena: null, quebrar: false, holograma: null }));

async function abrir(idioma: 'pt' | 'en' = 'pt', modo: 'ao_vivo' | 'demo' = 'ao_vivo') {
  const t = fonteDeTeste(estadoInicial(modo));
  const usuario = userEvent.setup();
  render(<App fonte={t.fonte} idioma={idioma} listaAberta={modo === 'ao_vivo'} />);
  await act(async () => {});
  return { ...t, usuario, mudar: (f: () => void) => act(async () => f()) };
}

test.each([
  ['pt', 'Ninguém na firma.', 'Abra o Claude Code neste Mac e ele aparece aqui.', 'Para ver também os agentes que trabalham na nuvem, rode "npm run nuvem" na pasta da Firma.'],
  ['en', 'Nobody is in.', 'Open Claude Code on this Mac and it shows up here.', 'To also see agents working in the cloud, run "npm run nuvem" in the Firma folder.'],
] satisfies ['pt' | 'en', ...string[]][])('tela vazia em %s avisa da nuvem', async (idioma, ...frases) => {
  const { mudar, entrou } = await abrir(idioma);
  for (const f of frases) expect(screen.getByText(f)).toBeTruthy();
  await mudar(() => entrou('a', 'Chefe'));
  expect(screen.queryByText(frases[0]!)).toBeNull();
});

test('clicar na lista abre o cartão com foco, chefe e batidas; Esc devolve o foco à linha', async () => {
  const { mudar, entrou, estado, usuario } = await abrir();
  await mudar(() => { entrou('a', 'Criar o carrinho'); entrou('a:1', 'Tela do carrinho', { cargo: 'react' }); estado('a:1', 'digitando', 'src/Carrinho.tsx'); });
  const linha = screen.getByRole('button', { name: /Tela do carrinho.*Escrevendo src\/Carrinho\.tsx.*Frontend/ });
  await usuario.click(linha);
  const cartao = within(screen.getByRole('complementary', { name: 'Cartão de ponto' }));
  expect(document.activeElement).toBe(cartao.getByRole('heading', { name: 'Tela do carrinho' }));
  expect(cartao.getByText(/Desenvolvedor React/)).toBeTruthy();
  expect(cartao.getByRole('button', { name: 'Criar o carrinho' })).toBeTruthy();
  expect(cartao.getAllByRole('row').map((r) => r.textContent)).toEqual([expect.stringContaining('O que fez'), expect.stringContaining('Escrevendo src/Carrinho.tsx'), expect.stringContaining('Chegando')]);
  expect(cartao.queryByRole('button', { name: /aprovar|permitir|negar/i })).toBeNull();
  expect(cena()).toMatchObject({ vista: 'mesa', selecionadoId: 'a:1', salaEmFoco: 1 });
  await usuario.keyboard('{Escape}');
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(document.activeElement).toBe(linha);
});

test('quem sai com o cartão aberto deixa as batidas e a hora da saída', async () => {
  const { mudar, entrou, estado, saiu, usuario } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); entrou('a:1', 'Rotas'); estado('a:1', 'digitando', 'server/rotas.ts'); });
  await usuario.click(screen.getByRole('button', { name: /Rotas/ }));
  await mudar(() => saiu('a:1'));
  const cartao = within(screen.getByRole('complementary'));
  expect(cartao.getByText('Entregou')).toBeTruthy();
  expect(cartao.getByText(/Saiu às/)).toBeTruthy();
  expect(cartao.getByRole('table').textContent).toContain('Escrevendo server/rotas.ts');
});

test('tecla L fecha e abre a lista; o filtro separa os projetos também na cena', async () => {
  const { mudar, entrou, usuario } = await abrir();
  await mudar(() => { entrou('a', 'Loja'); entrou('b', 'Blog', { projeto: 'blog' }); });
  await usuario.selectOptions(screen.getByRole('combobox', { name: 'Projeto' }), 'blog');
  expect(Object.keys(cena().estado.agentes)).toEqual(['b']);
  expect(screen.queryByRole('button', { name: /^Loja/ })).toBeNull();
  await usuario.click(document.body);
  await usuario.keyboard('l');
  expect(screen.queryByRole('navigation')).toBeNull();
  await usuario.keyboard('l');
  expect(screen.getByRole('navigation')).toBeTruthy();
});

test('sem WebGL, em 390 px ou com a cena quebrada, a lista assume a tela', async () => {
  naTela.webgl = false;
  const { mudar, entrou } = await abrir();
  await mudar(() => entrou('a', 'Chefe'));
  expect(screen.queryByTestId('cena')).toBeNull();
  expect(screen.getByRole('button', { name: /Chefe/ })).toBeTruthy();
});

test('cena que quebra some e a lista continua', async () => {
  naTela.quebrar = true;
  const calar = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { mudar, entrou } = await abrir();
  await mudar(() => entrou('a', 'Chefe'));
  expect(screen.getByRole('button', { name: /Chefe/ })).toBeTruthy();
  expect(document.body.dataset.tela).toBe('lista');
  calar.mockRestore();
});

test('no celular a cena nem é pedida', async () => {
  midiasLigadas.add('(max-width: 760px)').add('(max-width: 1199px)');
  const { mudar, entrou } = await abrir();
  await mudar(() => entrou('a', 'Chefe'));
  expect(screen.queryByTestId('cena')).toBeNull();
  expect(screen.getByRole('button', { name: /Chefe/ })).toBeTruthy();
});

test('sem conexão: diz há quanto tempo e que o estado é antigo', async () => {
  vi.useFakeTimers();
  const t = fonteDeTeste();
  render(<App fonte={t.fonte} idioma="pt" listaAberta />);
  await act(async () => { t.entrou('a', 'Chefe'); t.conexao('sem_conexao'); });
  await act(async () => { t.andar(12_000); vi.advanceTimersByTime(12_000); });
  expect(screen.getByText('Sem conexão há 12 s. Isto é o último estado recebido.')).toBeTruthy();
  expect(screen.queryByText('ao vivo')).toBeNull();
  vi.useRealTimers();
});

test('trocar o idioma muda textos e estados na hora', async () => {
  const { mudar, entrou, estado, usuario } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); estado('a', 'delegando'); });
  await usuario.click(screen.getByRole('button', { name: 'Switch to English' }));
  expect(screen.getByRole('button', { name: /Waiting for the team/ })).toBeTruthy();
  expect(document.documentElement.lang).toBe('en');
  expect(localStorage.getItem('firma.idioma')).toBe('en');
});

test('pedido acende a faixa e a aba; ao negar no terminal, os dois somem', async () => {
  const { mudar, entrou, estado, pediu } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); entrou('a:1', 'Migração de pedidos'); });
  expect(document.title).toBe('Firma');
  await mudar(() => pediu('a:1', 'npm run migrate'));
  expect(document.querySelector('.faixa__texto')!.textContent).toBe('Migração de pedidos: Quer rodar npm run migrate. Responda no Claude Code.');
  expect(document.querySelector('.so-leitor')!.textContent).toContain('Precisa de você: Migração de pedidos');
  expect(document.title).toBe('(1) Precisa de você · Firma');
  await mudar(() => estado('a:1', 'ocioso'));
  expect(document.querySelector('.faixa')).toBeNull();
  expect(document.querySelector('.so-leitor')!.textContent).toBe('');
  expect(document.title).toBe('Firma');
});

test('com três pedidos, cada N leva à pessoa seguinte e a faixa diz qual é', async () => {
  const { mudar, entrou, pediu, andar, usuario } = await abrir();
  await mudar(() => { for (const id of ['a', 'b', 'c']) { entrou(id, `Sessão ${id}`); pediu(id, 'git push'); andar(1000); } });
  const faixa = () => document.querySelector('.faixa')!.textContent;
  expect(faixa()).toContain('1 de 3');
  await usuario.keyboard('n');
  expect(faixa()).toMatch(/^Sessão a:.*1 de 3/);
  expect(cena()).toMatchObject({ vista: 'mesa', selecionadoId: 'a' });
  await usuario.keyboard('n');
  expect(faixa()).toMatch(/^Sessão b:.*2 de 3/);
  expect(cena().selecionadoId).toBe('b');
});

test('bloqueio de uso também chama, sem mandar responder no Claude Code', async () => {
  const { mudar, entrou, estado } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); estado('a', 'bloqueado', null, 'limite'); });
  expect(document.querySelector('.faixa__texto')!.textContent).toBe('Chefe: Parado: limite de uso atingido.');
  expect(document.title).toMatch(/^\(1\)/);
});

test('demo no computador: capa com o selo e lista fechada até pedirem', async () => {
  const { mudar, entrou, usuario } = await abrir('pt', 'demo');
  await mudar(() => entrou('a', 'Chefe'));
  expect(screen.getByRole('heading', { name: 'Veja seus agentes de código trabalhando' })).toBeTruthy();
  expect(screen.getByText('dados fictícios')).toBeTruthy();
  expect(screen.getByText('demonstração')).toBeTruthy();
  expect(screen.queryByRole('navigation')).toBeNull();
  await usuario.click(screen.getByRole('button', { name: /Ver a lista/ }));
  expect(screen.getByRole('navigation')).toBeTruthy();
});

test('demo no celular: lista viva e convite para o computador, em inglês', async () => {
  midiasLigadas.add('(max-width: 760px)').add('(max-width: 1199px)');
  const { mudar, entrou } = await abrir('en', 'demo');
  await mudar(() => entrou('a', 'Boss'));
  expect(screen.getByText('Open it on a computer to walk into the office.')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Boss: Arriving/ })).toBeTruthy();
  expect(screen.queryByTestId('cena')).toBeNull();
});

test('fita no fim: avisa que recomeça, sem pedir para abrir o Claude Code', async () => {
  await abrir('pt', 'demo');
  expect(screen.getByText('Fim do expediente. A demonstração já recomeça.')).toBeTruthy();
  expect(screen.queryByText('Ninguém na firma.')).toBeNull();
});

test('em tela apertada o cartão ocupa o lugar da lista, e L traz a lista de volta', async () => {
  midiasLigadas.add('(max-width: 1199px)');
  const { mudar, entrou, usuario } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); entrou('a:1', 'Tela'); });
  await usuario.click(screen.getByRole('button', { name: /^Tela/ }));
  expect(screen.queryByRole('navigation')).toBeNull();
  await usuario.keyboard('l');
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Tela/ }));
});

test('"Abrir…" pela tecla /: acha, leva a câmera e responde com o estado real; Esc limpa', async () => {
  const { mudar, entrou, pediu, usuario } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); entrou('a:1', 'Migração de pedidos'); pediu('a:1', 'npm run migrate'); });
  await usuario.keyboard('/');
  const campo = screen.getByRole('textbox', { name: /Abrir agente/ });
  expect(document.activeElement).toBe(campo);
  await usuario.keyboard('quem precisa de mim{Enter}');
  expect(cena()).toMatchObject({ selecionadoId: 'a:1', vista: 'mesa' });
  await usuario.click(campo);
  await usuario.clear(campo);
  await usuario.keyboard('nada disso existe{Enter}');
  expect(screen.getByText(/^Não achei\. Peça um agente/)).toBeTruthy();
  await usuario.keyboard('{Escape}');
  expect(screen.queryByText(/^Não achei/)).toBeNull();
});

test('Central: tecla C, pedido escrito, aviso sempre à vista e Esc devolve o foco', async () => {
  const { mudar, entrou, pediu, estado, usuario } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); entrou('a:1', 'Migração de pedidos'); entrou('a:2', 'Tela do carrinho'); estado('a:2', 'digitando', 'src/Carrinho.tsx'); });
  await usuario.keyboard('c');
  const central = screen.getByRole('region', { name: 'Central' });
  expect(document.activeElement).toBe(within(central).getByRole('textbox', { name: 'Pedido para a Central' }));
  await vi.waitFor(() => expect(naTela.holograma?.vistas[0]).toMatchObject({ tipo: 'repouso' }));
  expect(screen.queryByRole('textbox', { name: /Abrir agente/ })).toBeNull();
  expect(screen.getByRole('button', { name: /^Lista/ })).toBeTruthy();
  await mudar(() => pediu('a:1', 'npm run migrate'));
  expect(document.querySelector('.faixa')?.textContent).toMatch(/^Migração de pedidos: Quer rodar npm run migrate/);
  await usuario.keyboard('tela do carrinho{Enter}');
  expect(naTela.holograma!.vistas.at(-1)).toMatchObject({ tipo: 'agente', id: 'a:2', animacao: 'digitando' });
  expect(within(central).getByRole('status').textContent).toMatch(/^Tela do carrinho: Escrevendo src\/Carrinho\.tsx/);
  expect(within(central).queryByRole('button', { name: /aprovar|permitir|negar|parar|rodar/i })).toBeNull();
  await usuario.keyboard('nada disso{Enter}');
  expect(within(central).getByRole('status').textContent).toMatch(/^Não achei/);
  await usuario.keyboard('{Escape}');
  expect(screen.queryByRole('region', { name: 'Central' })).toBeNull();
  expect(naTela.holograma!.fechou).toBe(true);
  await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Central/ })));
});

test('Central: clicar no holograma abre a pessoa, e o botão leva até a mesa', async () => {
  const { mudar, entrou, estado, usuario } = await abrir('en');
  await mudar(() => { entrou('a', 'Boss'); entrou('a:1', 'Cart page'); estado('a:1', 'lendo', 'a.ts'); });
  await usuario.click(screen.getByRole('button', { name: /^Central/ }));
  await vi.waitFor(() => expect(naTela.holograma).not.toBeNull());
  await mudar(() => naTela.holograma!.op.aoEscolher({ tipo: 'ficha', n: 0 }));
  const pessoas = within(screen.getByRole('list', { name: 'Who is in this view' }));
  expect(pessoas.getAllByRole('button').map((b) => b.textContent)).toEqual(['Boss', 'Cart page']);
  await mudar(() => naTela.holograma!.op.aoEscolher({ tipo: 'agente', id: 'a:1' }));
  await usuario.click(screen.getByRole('button', { name: 'Go to the desk' }));
  expect(screen.queryByRole('region', { name: 'Central' })).toBeNull();
  expect(cena()).toMatchObject({ vista: 'mesa', selecionadoId: 'a:1' });
});

test('Central no celular: abre sozinha, sem a cena, com o topo e o aviso por cima', async () => {
  midiasLigadas.add('(max-width: 760px)'); midiasLigadas.add('(max-width: 1199px)');
  const { mudar, entrou, pediu, usuario } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); pediu('a', 'git push'); });
  await usuario.click(screen.getByRole('button', { name: /^Central/ }));
  await vi.waitFor(() => expect(naTela.holograma?.op.tela).toBeInstanceOf(HTMLCanvasElement));
  expect(screen.queryByTestId('cena')).toBeNull();
  expect(screen.getByRole('button', { name: /Chefe:.*Quer rodar git push/ })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Firma' })).toBeTruthy();
});

test('sem WebGL não há Central, nem pela tecla', async () => {
  naTela.webgl = false;
  const { mudar, entrou, usuario } = await abrir();
  await mudar(() => entrou('a', 'Chefe'));
  await usuario.keyboard('c');
  expect(screen.queryByRole('region', { name: 'Central' })).toBeNull();
  expect(screen.queryByRole('button', { name: /^Central/ })).toBeNull();
});

test('daily: selo sempre visível, colunas do contrato, passagem com quem falhou', async () => {
  const { mudar, entrou, estado, saiu, usuario } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); entrou('a:1', 'Tela'); entrou('a:2', 'Rotas'); entrou('a:3', 'Testes'); estado('a:3', 'lendo', 'a.ts'); saiu('a:1'); saiu('a:2', 'falhou'); });
  await usuario.click(screen.getByRole('button', { name: 'Daily' }));
  expect(screen.getByText('Montada a partir do histórico. Ninguém conversou.')).toBeTruthy();
  expect(screen.getByText('Chefe chamou 3 agentes')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Rotas\s*falhou$/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Tela: em / })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Rotas: em / })).toBeNull();
  expect(screen.getByText('Nada ainda')).toBeTruthy();
});

test('leitura básica fica avisada na tela enquanto durar', async () => {
  const { mudar, entrou, leitura } = await abrir();
  await mudar(() => { entrou('a', 'Chefe'); leitura('basica'); });
  expect(screen.getByText(FRASE_LEITURA_BASICA.pt)).toBeTruthy();
  await mudar(() => leitura('completa'));
  expect(screen.queryByText(FRASE_LEITURA_BASICA.pt)).toBeNull();
});
