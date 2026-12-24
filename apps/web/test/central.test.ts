import type { EstadoEscritorio } from '@firma/contrato';
import exemplo from '@firma/contrato/fitas/fita-exemplo.jsonl?raw';
import { expect, test } from 'vitest';
import { interpretar } from '../src/estado/abrir.ts';
import { PRONTOS, falaDaCentral, pessoasDaVista, vistaDaCentral } from '../src/estado/central.ts';
import { lerFita } from '../src/fontes/ler-fita.ts';
import { aplicar } from './apoio.ts';

const fita = lerFita(exemplo);
const ate = (s: number): EstadoEscritorio => aplicar(fita.filter((e) => Date.parse(e.em) - Date.parse(fita[0]!.em) <= s * 1000), 'demo');
const cheio = ate(21.6), depois = ate(41.5);
const vista = (texto: string, estado = cheio) => {
  const lido = interpretar(texto, estado);
  if (lido.tipo !== 'achou') throw new Error(`não achou "${texto}"`);
  return vistaDaCentral(lido.achado, estado, 'pt');
};

test.each([
  ['migração', { tipo: 'agente', id: 'demo-pedidos:b1', animacao: 'mao_levantada' }],
  ['mostra o prédio', { tipo: 'predio', sala: null }],
  ['sala frontend', { tipo: 'predio', sala: 2 }],
  ['o que falta', { tipo: 'quadro' }],
  ['daily', { tipo: 'quadro' }],
  ['quem precisa de mim?', { tipo: 'lista', tom: 'chama' }],
  ['quem está trabalhando', { tipo: 'lista', tom: 'acesa' }],
  ['reunião', { tipo: 'lista' }],
  ['como funciona', { tipo: 'arquitetura' }],
  ['robô', { tipo: 'malote', montado: false }],
  ['arquivo Pagamento.tsx', { tipo: 'agente', id: 'demo-loja:a2' }],
] as [string, object][])('"%s" abre a vista certa', (texto, esperado) => {
  expect(vista(texto)).toMatchObject(esperado);
});

test('quem precisa de você vem com o pedido por extenso, e só ele', () => {
  const v = vista('quem precisa de mim');
  expect(v.tipo === 'lista' && v.lista.linhas).toEqual([{ id: 'demo-pedidos:b1', nome: 'Migração da tabela de pedidos', texto: 'Quer rodar npm run migrate. Responda no Claude Code.', hora: null, tom: 'chama' }]);
  expect(pessoasDaVista(v, cheio, 'pt')).toEqual([{ id: 'demo-pedidos:b1', nome: 'Migração da tabela de pedidos' }]);
});

test('quem já saiu aparece de pé, sem mesa, com a hora da saída', () => {
  const [saida] = depois.saidas;
  expect(vistaDaCentral({ tipo: 'saida', id: saida!.id }, depois, 'en')).toMatchObject({ tipo: 'agente', sala: null, animacao: null, linha: { tom: 'saiu' }, estado: expect.stringMatching(/^Left at /) });
});

test('agente que sumiu de vez não quebra a vista: volta ao repouso', () => {
  expect(vistaDaCentral({ tipo: 'agente', id: 'ninguem' }, cheio, 'pt')).toMatchObject({ tipo: 'repouso' });
});

test('repouso: um cartão por pedido pronto; com a lista aberta, não repete quem está nas mesas', () => {
  const v = vistaDaCentral({ tipo: 'repouso' }, depois, 'pt');
  expect(v).toMatchObject({ tipo: 'repouso', mesas: { titulo: 'Nas mesas agora' } });
  expect(v.tipo === 'repouso' && v.fichas).toHaveLength(PRONTOS.length);
  expect(vistaDaCentral({ tipo: 'repouso' }, depois, 'pt', true)).toMatchObject({ mesas: null });
});

test('a fala diz só o que o estado diz, nos dois idiomas', () => {
  expect(falaDaCentral({ tipo: 'rodando' }, cheio, 'pt', 0)).toMatch(/^\d+ trabalhando agora\.$/);
  expect(falaDaCentral({ tipo: 'repouso' }, cheio, 'en', 0)).toMatch(/^Central is open\. \d+ agents, \d+ working\.$/);
  expect(falaDaCentral({ tipo: 'malote', montado: true }, cheio, 'pt', 0)).toBe('Malote montado, pronto para rodar.');
});
