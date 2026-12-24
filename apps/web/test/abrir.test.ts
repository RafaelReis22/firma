import type { EstadoEscritorio } from '@firma/contrato';
import exemplo from '@firma/contrato/fitas/fita-exemplo.jsonl?raw';
import { expect, test } from 'vitest';
import { interpretar, nomeDoAchado, responder } from '../src/estado/abrir.ts';
import { lerFita } from '../src/fontes/ler-fita.ts';
import { aplicar } from './apoio.ts';

const fita = lerFita(exemplo);
const ate = (s: number): EstadoEscritorio => aplicar(fita.filter((e) => Date.parse(e.em) - Date.parse(fita[0]!.em) <= s * 1000), 'demo');
const agora = (s: number) => Date.parse(fita[0]!.em) + s * 1000;
const cheio = ate(21.6);

test.each([
  ['quem precisa de mim?', { tipo: 'precisa' }],
  ['Who needs me', { tipo: 'precisa' }],
  ['o que falta', { tipo: 'falta' }],
  ['daily', { tipo: 'daily' }],
  ['abrir tarefas', { tipo: 'tarefas' }],
  ['sala de reunião', { tipo: 'passagens' }],
  ['migração', { tipo: 'agente', id: 'demo-pedidos:b1' }],
  ['Testes do carrinho', { tipo: 'agente', id: 'demo-loja:a5' }],
  ['frontend', { tipo: 'sala', sala: 2 }],
  ['sala de segurança dos dados', { tipo: 'sala', sala: 5 }],
  ['sala do chefe', { tipo: 'sala', sala: 0 }],
  ['projeto loja-online', { tipo: 'projeto', projeto: 'loja-online' }],
  ['cadê o robozinho?', { tipo: 'malote' }],
  ['abrir o MALOTE', { tipo: 'malote' }],
  ['mostra o prédio aí', { tipo: 'predio' }],
  ['the floor plan', { tipo: 'predio' }],
  ['quem tá trabalhando', { tipo: 'rodando' }],
  ["what's running?", { tipo: 'rodando' }],
  ['como funciona isso', { tipo: 'arquitetura' }],
  ['arquitetura', { tipo: 'arquitetura' }],
  ['migracao tabela', { tipo: 'agente', id: 'demo-pedidos:b1' }],
] as [string, object][])('%s', (texto, achado) => {
  expect(interpretar(texto, cheio)).toMatchObject({ tipo: 'achou', achado });
});

test('uma sala de Arquitetura aberta vence a explicação da Firma', () => {
  const chefe = Object.values(cheio.agentes)[0]!;
  const comSala = { ...cheio, agentes: { ...cheio.agentes, x: { ...chefe, id: 'x', titulo: 'Desenhar o domínio', departamento: 'arquitetura' as const, departamentoDaSala: 'arquitetura' as const, sala: 9, mesa: 0 } } };
  expect(interpretar('arquitetura', comSala)).toEqual({ tipo: 'achou', achado: { tipo: 'sala', sala: 9 } });
  expect(interpretar('arquitetura da firma', comSala)).toMatchObject({ tipo: 'achou', achado: { tipo: 'arquitetura' } });
});

test('empate mostra as opções e não abre nada', () => {
  const lido = interpretar('carrinho', ate(10));
  expect(lido.tipo).toBe('opcoes');
  const nomes = lido.tipo === 'opcoes' ? lido.opcoes.map((o) => nomeDoAchado(o, ate(10), 'pt')) : [];
  expect(nomes).toEqual(expect.arrayContaining(['Criar o carrinho de compras', 'Componentes do carrinho', 'Testes do carrinho']));
});

test('texto que ninguém reconhece não vira palpite', () => {
  expect(interpretar('previsão do tempo', cheio)).toEqual({ tipo: 'nada' });
  expect(interpretar('  ', cheio)).toEqual({ tipo: 'nada' });
});

test('arquivo entregue: caminho e quem mexeu', () => {
  const lido = interpretar('arquivo Pagamento.tsx', cheio);
  expect(lido).toMatchObject({ tipo: 'achou', achado: { tipo: 'arquivo', caminho: 'src/pages/Pagamento.tsx', ids: ['demo-loja:a2'] } });
  if (lido.tipo === 'achou') expect(responder(lido.achado, cheio, 'pt', agora(21.6))).toBe('src/pages/Pagamento.tsx: escrito por Página de pagamento.');
});

test('a resposta é o estado de agora', () => {
  const agente = { tipo: 'agente', id: 'demo-pedidos:b1' } as const;
  expect(responder(agente, cheio, 'pt', agora(21.5))).toBe('Migração da tabela de pedidos: Quer rodar npm run migrate, 9 s.');
  expect(responder(agente, ate(23), 'en', agora(25))).toBe('Migração da tabela de pedidos: Running npm run migrate, 2 s.');
  expect(responder({ tipo: 'precisa' }, ate(30), 'pt', 0)).toBe('Ninguém precisa de você agora.');
  expect(responder({ tipo: 'sala', sala: 2 }, cheio, 'pt', 0)).toBe('Frontend: 2 agentes, 2 trabalhando.');
});

test('arquivo de quem já entregou continua achável, e a sala tem o nome de quem é dona dela', () => {
  const depois = ate(41.5);
  const lido = interpretar('arquivo pedidos.ts', depois);
  expect(lido).toMatchObject({ tipo: 'achou', achado: { tipo: 'arquivo', ids: ['demo-loja:a3'] } });
  const emprestada = { ...cheio, agentes: { ...cheio.agentes, 'demo-pedidos:b1': { ...cheio.agentes['demo-pedidos:b1']!, departamentoDaSala: 'infra' as const } } };
  expect(responder({ tipo: 'sala', sala: 5 }, emprestada, 'pt', 0)).toMatch(/^Infraestrutura: 1 agente/);
});
