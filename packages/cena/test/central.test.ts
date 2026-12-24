import { estadoInicial, reduzir } from '@firma/contrato';
import type { EstadoEscritorio, EventoEscritorio } from '@firma/contrato';
import { describe, expect, it } from 'vitest';
import { MESA, arestas, salasDeLuz, times, ultimaHora } from '../src/central/planta.ts';

const INICIO = Date.parse('2026-12-22T12:00:00.000Z');
function montar(passos: [id: string, segundos: number, tipo: EventoEscritorio['tipo'], dados: object][]): EstadoEscritorio {
  return passos.reduce((e, [id, s, tipo, dados], i) => reduzir(e, { v: 3, seq: i + 1, em: new Date(INICIO + s * 1000).toISOString(), sessaoId: id.split(':')[0]!, agenteId: id, tipo, dados } as EventoEscritorio), estadoInicial('demo'));
}
const entra = (id: string, departamento = 'frontend') => ({ papel: id.includes(':') ? 'subagente' : 'principal', origem: 'observado', paiId: id.includes(':') ? id.split(':')[0] : null, tipoAgente: 'x', projeto: 'loja', titulo: id, departamento, cargo: null });
const faz = (estado: string) => ({ estado, ferramenta: null, alvo: 'a.ts', detalhe: null });

describe('prédio em linhas', () => {
  it('uma caixa tem doze arestas, e as pequenas ficam de fora quando se pede', () => {
    expect(arestas([[0, 0, 0, 2, 1, 0.1]])).toHaveLength(12);
    expect(arestas([[0, 0, 0, 2, 1, 0.1]], 0.5)).toHaveLength(8);
  });
  it('o giro não muda o tamanho de nenhuma aresta', () => {
    const lados = (giro: number) => arestas([[1, 2, 0, 2, 1, 0.5, giro]]).map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]).toFixed(6)).sort();
    expect(lados(37)).toEqual(lados(0));
  });
  it('sala nova só aparece quando alguém precisa dela, com as seis mesas', () => {
    expect(salasDeLuz([0, 2]).filter((s) => s.numero !== null).map((s) => s.numero)).toEqual([0, 1, 2, 3, 4]);
    const comAnexo = salasDeLuz([5]);
    expect(comAnexo.find((s) => s.numero === 5)?.postos).toHaveLength(6);
    expect(comAnexo.find((s) => s.numero === 5)?.postos[0]?.caixas).toHaveLength(MESA.length);
    expect(new Set(comAnexo.map((s) => s.centro.join())).size).toBe(comAnexo.length);
  });
});

describe('anéis', () => {
  const estado = montar([['a', 0, 'agente.entrou', entra('a', 'direcao')], ['a:1', 60, 'agente.entrou', entra('a:1')], ['a:2', 60, 'agente.entrou', entra('a:2')], ['a:1', 120, 'agente.estado', faz('lendo')], ['a:2', 180, 'agente.pediu', { pedidoId: 'p', motivo: 'permissao', ferramenta: 'Bash', alvo: 'git push', respondivel: false }], ['a:1', 600, 'agente.saiu', { motivo: 'terminou' }]]);
  it('a última hora só tem o que aconteceu, na hora em que aconteceu', () => {
    expect(ultimaHora(estado, INICIO + 660_000).map((m) => [Math.round(m.ha), m.tipo])).toEqual([[1, 'saiu'], [8, 'chamou'], [9, 'batida'], [10, 'batida'], [11, 'batida']]);
    expect(ultimaHora(estado, INICIO + 3 * 3600_000)).toEqual([]);
  });
  it('um time com alguém à sua espera fica da cor de quem chama', () => {
    expect(times(Object.values(estado.agentes))).toEqual([{ departamento: 'direcao', total: 1, acesos: 0, tom: 'quieta' }, { departamento: 'frontend', total: 1, acesos: 0, tom: 'chama' }]);
  });
});
