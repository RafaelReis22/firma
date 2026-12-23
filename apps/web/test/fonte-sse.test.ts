import { VERSAO_CONTRATO, estadoInicial } from '@firma/contrato';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { criarFonteSse } from '../src/fontes/fonte-sse.ts';

class FluxoDeMentira extends EventTarget {
  readyState = 0;
  readonly url: string;
  constructor(url: string) { super(); this.url = url; }
  mandar(nome: string, dado: unknown) { this.dispatchEvent(new MessageEvent(nome, { data: typeof dado === 'string' ? dado : JSON.stringify(dado) })); }
  cair(readyState: number) { this.readyState = readyState; this.dispatchEvent(new Event('error')); }
  close() { this.readyState = 2; }
}

const evento = { v: VERSAO_CONTRATO, seq: 5, em: '2026-12-22T12:00:00.000Z', sessaoId: 's', agenteId: 's', tipo: 'agente.saiu', dados: { motivo: 'fechou' } };

function ligar() {
  const fluxos: FluxoDeMentira[] = [];
  const ouvinte = { aoInstantaneo: vi.fn(), aoEvento: vi.fn(), aoConexao: vi.fn() };
  const fonte = criarFonteSse({ abrirFluxo: (u) => { const f = new FluxoDeMentira(u); fluxos.push(f); return f as unknown as EventSource; } });
  return { fluxos, ouvinte, parar: fonte.iniciar(ouvinte) };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('só diz "conectado" depois do instantâneo, e repassa os eventos', () => {
  const { fluxos, ouvinte } = ligar();
  expect(fluxos[0]!.url).toBe('/api/eventos');
  expect(ouvinte.aoConexao.mock.calls).toEqual([['conectando']]);
  fluxos[0]!.mandar('instantaneo', estadoInicial('ao_vivo'));
  expect(ouvinte.aoInstantaneo).toHaveBeenCalledWith(estadoInicial('ao_vivo'));
  expect(ouvinte.aoConexao).toHaveBeenLastCalledWith('conectado');
  fluxos[0]!.mandar('evento', evento);
  expect(ouvinte.aoEvento).toHaveBeenCalledWith(evento);
});

test('evento quebrado ou reprovado pelo contrato é ignorado', () => {
  const { fluxos, ouvinte } = ligar();
  fluxos[0]!.mandar('evento', '{pela metade');
  fluxos[0]!.mandar('evento', { ...evento, agenteId: 'outra-sessao' });
  expect(ouvinte.aoEvento).not.toHaveBeenCalled();
});

test('instantâneo de outra versão do contrato não vira estado', () => {
  const { fluxos, ouvinte } = ligar();
  fluxos[0]!.mandar('instantaneo', { ...estadoInicial('ao_vivo'), v: 1 });
  expect(ouvinte.aoInstantaneo).not.toHaveBeenCalled();
  expect(ouvinte.aoConexao).toHaveBeenLastCalledWith('sem_conexao');
});

test('queda de rede fica com o navegador; recusa do servidor é tentada de novo', () => {
  const { fluxos, ouvinte } = ligar();
  fluxos[0]!.cair(0);
  expect(ouvinte.aoConexao).toHaveBeenLastCalledWith('sem_conexao');
  vi.advanceTimersByTime(10_000);
  expect(fluxos).toHaveLength(1);
  fluxos[0]!.cair(2);
  vi.advanceTimersByTime(3000);
  expect(fluxos).toHaveLength(2);
});

test('parar fecha o fluxo e não tenta de novo', () => {
  const { fluxos, parar } = ligar();
  fluxos[0]!.cair(2);
  parar();
  vi.advanceTimersByTime(10_000);
  expect(fluxos).toHaveLength(1);
});
