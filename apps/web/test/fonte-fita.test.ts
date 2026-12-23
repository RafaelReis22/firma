import { contar, reduzir } from '@firma/contrato';
import type { EstadoEscritorio } from '@firma/contrato';
import exemplo from '@firma/contrato/fitas/fita-exemplo.jsonl?raw';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { criarFonteFita } from '../src/fontes/fonte-fita.ts';
import { lerFita } from '../src/fontes/ler-fita.ts';

const fita = lerFita(exemplo);

function tocar() {
  const visto = { estado: null as EstadoEscritorio | null, instantaneos: 0 };
  const fonte = criarFonteFita(fita);
  const parar = fonte.iniciar({
    aoInstantaneo: (e) => { visto.estado = e; visto.instantaneos++; },
    aoEvento: (ev) => { visto.estado = reduzir(visto.estado!, ev); },
    aoConexao: () => {},
  });
  return { visto, fonte, parar };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('abre com a sala cheia e aos 2,5 s alguém levanta a mão', () => {
  const { visto } = tocar();
  expect(contar(visto.estado!)).toMatchObject({ total: 9, precisam: 0 });
  vi.advanceTimersByTime(2400);
  expect(contar(visto.estado!).precisam).toBe(0);
  vi.advanceTimersByTime(200);
  expect(contar(visto.estado!).precisam).toBe(1);
});

test('o relógio é o da fita, não o do computador', () => {
  const { fonte } = tocar();
  expect(new Date(fonte.agora()).toISOString()).toBe('2026-01-05T12:00:10.000Z');
  vi.advanceTimersByTime(5000);
  expect(new Date(fonte.agora()).toISOString()).toBe('2026-01-05T12:00:15.000Z');
});

test('no fim fica vazia por uma pausa e recomeça do prólogo', () => {
  const { visto } = tocar();
  vi.advanceTimersByTime(70_500);
  expect(contar(visto.estado!).total).toBe(0);
  vi.advanceTimersByTime(4000);
  expect(visto.instantaneos).toBe(2);
  expect(contar(visto.estado!).total).toBe(9);
});

test('trocar de idioma mantém a posição', () => {
  const { visto, fonte } = tocar();
  vi.advanceTimersByTime(3000);
  const antes = fonte.agora();
  fonte.trocarFita(fita.map((e) => (e.tipo === 'agente.entrou' ? { ...e, dados: { ...e.dados, titulo: 'Other title' } } : e)));
  expect(fonte.agora()).toBe(antes);
  expect(contar(visto.estado!)).toMatchObject({ total: 9, precisam: 1 });
  expect(Object.values(visto.estado!.agentes).every((a) => a.titulo === 'Other title')).toBe(true);
});

test('parar silencia a fita', () => {
  const { visto, parar } = tocar();
  parar();
  vi.advanceTimersByTime(60_000);
  expect(contar(visto.estado!)).toMatchObject({ total: 9, precisam: 0 });
});
