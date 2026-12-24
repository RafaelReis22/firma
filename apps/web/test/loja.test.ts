import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { criarLoja } from '../src/estado/loja.ts';
import { vistaDe } from '../src/estado/vista.ts';
import { fonteDeTeste } from './apoio.ts';

function montar() {
  const t = fonteDeTeste();
  const loja = criarLoja(t.fonte, { idioma: 'pt', listaAberta: true });
  loja.ligar();
  const passar = (ms: number) => { t.andar(ms); vi.advanceTimersByTime(ms); };
  const vista = () => vistaDe(loja.getState().estado!, loja.getState());
  return { ...t, loja, passar, vista };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('sem conexão, o relógio das durações para e só o aviso conta', () => {
  const { loja, passar, conexao } = montar();
  const antes = loja.getState().agora;
  conexao('sem_conexao');
  passar(12_000);
  expect(loja.getState()).toMatchObject({ agora: antes, semConexaoHa: '12' });
  conexao('conectado');
  expect(loja.getState()).toMatchObject({ agora: antes + 12_000, semConexaoHa: null });
});

test('tecla N percorre a fila, começando por quem espera há mais tempo', () => {
  const { loja, entrou, pediu, passar } = montar();
  for (const id of ['a', 'b', 'c']) entrou(id, id);
  pediu('b', 'git push'); passar(1000); pediu('a', 'npm test'); passar(1000); pediu('c', 'npm run x');
  const ordem = [0, 1, 2, 3].map(() => { loja.getState().irAoProximo(); return loja.getState().selecionadoId; });
  expect(ordem).toEqual(['b', 'a', 'c', 'b']);
});

test('Central: ir até alguém ou a uma sala fecha; pedir o robô de novo monta e desmonta', () => {
  const { loja, entrou } = montar();
  entrou('a', 'Chefe');
  const s = () => loja.getState();
  s().abrirCentral();
  expect(s().central).toEqual({ tipo: 'repouso' });
  s().selecionar('a');
  expect(s()).toMatchObject({ central: null, selecionadoId: 'a' });
  s().abrirCentral({ tipo: 'malote' }); s().abrirCentral({ tipo: 'malote' });
  expect(s().central).toEqual({ tipo: 'malote', montado: true });
  s().abrirCentral({ tipo: 'malote' });
  expect(s().central).toEqual({ tipo: 'malote', montado: false });
  expect(s().selecionadoId).toBe('a');
  s().entrarNaSala(0);
  expect(s().central).toBeNull();
});

test('uma sala ocupada: entra nela; duas: mostra o andar; escolha do usuário vence', () => {
  const { loja, entrou, saiu, vista } = montar();
  entrou('a', 'Chefe');
  expect(vista()).toEqual({ vista: 'sala', salaEmFoco: 0 });
  entrou('a:1', 'Tela');
  expect(vista()).toEqual({ vista: 'andar', salaEmFoco: null });
  loja.getState().entrarNaSala(1);
  expect(vista()).toEqual({ vista: 'sala', salaEmFoco: 1 });
  loja.getState().selecionar('a:1');
  expect(vista()).toEqual({ vista: 'mesa', salaEmFoco: 1 });
  saiu('a:1');
  expect(vista()).toEqual({ vista: 'andar', salaEmFoco: null });
});

test('ir até alguém escondido pelo filtro de projeto desfaz o filtro', () => {
  const { loja, entrou } = montar();
  entrou('a', 'Loja'); entrou('b', 'Blog', { projeto: 'blog' });
  loja.getState().filtrarProjeto('blog');
  loja.getState().selecionar('b');
  expect(loja.getState().projeto).toBe('blog');
  loja.getState().selecionar('a');
  expect(loja.getState().projeto).toBeNull();
});
