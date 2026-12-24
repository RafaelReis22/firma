import { ESTADOS, VERSAO_CONTRATO, contar, daily, frase } from '@firma/contrato';
import type { EventoEscritorio } from '@firma/contrato';
import { expect, test } from 'vitest';
import { fichaDe, linhasDoCartao } from '../src/estado/ficha.ts';
import { agrupar } from '../src/estado/grupos.ts';
import { aplicar } from './apoio.ts';

const T = (s: number) => new Date(Date.parse('2026-12-22T12:00:00.000Z') + s * 1000).toISOString();
let seq = 0;
const ev = (s: number, agenteId: string, tipo: EventoEscritorio['tipo'], dados: object) => ({ v: VERSAO_CONTRATO, seq: ++seq, em: T(s), sessaoId: 'c', agenteId, tipo, dados }) as EventoEscritorio;
const entrou = (s: number, id: string) => ev(s, id, 'agente.entrou', { papel: id === 'c' ? 'principal' : 'subagente', origem: 'observado', paiId: id === 'c' ? null : 'c', tipoAgente: 'x', projeto: 'loja', titulo: id, departamento: id === 'c' ? 'direcao' : 'backend', cargo: null });
const estado = (s: number, id: string, e: string, alvo: string | null = null, detalhe: string | null = null) => ev(s, id, 'agente.estado', { estado: e, ferramenta: null, alvo, detalhe });

test('cartão: o que faz agora no alto, depois as batidas com quanto cada uma durou', () => {
  const e = aplicar([entrou(0, 'c'), entrou(1, 'c:1'), estado(2, 'c:1', 'lendo', 'src/a.ts'), estado(5, 'c:1', 'pensando'), estado(9, 'c:1', 'digitando', 'src/b.ts')]);
  const linhas = linhasDoCartao(fichaDe(e, 'c:1')!, 'pt', Date.parse(T(29)));
  expect(linhas.map((l) => [l.texto, l.tempo, l.agora])).toEqual([['Escrevendo src/b.ts', '20 s', true], ['Lendo src/a.ts', '7 s', false], ['Chegando', '1 s', false]]);
});

test('comando que demorou continua na mesma linha, contado desde o começo', () => {
  const e = aplicar([entrou(0, 'c'), estado(10, 'c', 'testando', 'npm test'), estado(20, 'c', 'esperando', 'npm test')]);
  const [agora, antes] = linhasDoCartao(fichaDe(e, 'c')!, 'pt', Date.parse(T(25)));
  expect(agora).toMatchObject({ em: T(10), texto: 'Esperando npm test', tempo: '15 s' });
  expect(antes!.texto).toBe('Chegando');
});

test('linha antiga guarda por que parou, mas pedido já respondido não parece aberto', () => {
  const e = aplicar([entrou(0, 'c'), estado(1, 'c', 'bloqueado', null, 'limite'), estado(5, 'c', 'aguardando'), estado(7, 'c', 'lendo', 'a.ts')]);
  expect(linhasDoCartao(fichaDe(e, 'c')!, 'pt', Date.parse(T(8))).map((l) => l.texto)).toEqual(['Lendo a.ts', 'Precisa de você', 'Parado: limite de uso atingido', 'Chegando']);
});

test('quem saiu mantém as batidas, com a última contada até a saída', () => {
  const e = aplicar([entrou(0, 'c'), entrou(1, 'c:1'), estado(2, 'c:1', 'digitando', 'src/b.ts'), ev(8, 'c:1', 'agente.saiu', { motivo: 'terminou' })]);
  const ficha = fichaDe(e, 'c:1')!;
  expect(ficha).toMatchObject({ presente: null, saiuEm: T(8), motivo: 'terminou', projeto: 'loja' });
  expect(linhasDoCartao(ficha, 'pt', 0)[0]).toMatchObject({ texto: 'Escrevendo src/b.ts', tempo: '6 s', agora: false });
  expect(fichaDe(e, 'ninguem')).toBeNull();
});

test('grupos: chefe com equipe nunca é "disponível", sem notícia também não, e falha não é entrega', () => {
  const e = aplicar([
    entrou(0, 'c'), entrou(1, 'c:1'), entrou(1, 'c:2'), entrou(1, 'c:3'), entrou(1, 'c:4'), entrou(1, 'c:5'),
    estado(2, 'c', 'delegando'), estado(2, 'c:1', 'sem_sinal'), estado(2, 'c:2', 'ocioso'), estado(3, 'c:3', 'bloqueado', null, 'login'),
    ev(4, 'c:4', 'agente.saiu', { motivo: 'terminou' }), ev(5, 'c:5', 'agente.saiu', { motivo: 'falhou' }),
  ]);
  const ids = Object.fromEntries(Object.entries(agrupar(e)).map(([g, itens]) => [g, (itens as { id: string }[]).map((i) => i.id)]));
  expect(ids).toEqual({ precisa: ['c:3'], trabalhando: ['c'], parou: [], disponiveis: ['c:2'], semNoticia: ['c:1'], entregues: ['c:4'], semEntrega: ['c:5'] });
  expect(frase(e.agentes.c!, 'pt')).toBe('Esperando a equipe');
});

test('topo, lista e quadro dizem o mesmo número, seja qual for a situação', () => {
  const faz = (id: string, situacao: string, ferramenta: string | null) => ev(1, id, 'agente.estado', { estado: situacao, ferramenta, alvo: null, detalhe: null });
  const e = aplicar([...ESTADOS.flatMap((x, i) => [entrou(0, `a${i}`), faz(`a${i}`, x, x === 'erro' ? 'Bash' : null)]), entrou(0, 'falhou'), faz('falhou', 'erro', null)]);
  const lista = agrupar(e), quadro = daily(e), ids = (l: { id: string }[]) => l.map((a) => a.id).sort();
  expect(contar(e).trabalhando).toBe(lista.trabalhando.length);
  expect(ids(quadro.andando)).toEqual(ids(lista.trabalhando));
  expect(ids(quadro.travados)).toEqual(ids([...lista.precisa, ...lista.parou]));
  // Uma ferramenta que falhou não para ninguém; a tarefa inteira, sim.
  expect(ids(lista.trabalhando)).toContain(`a${ESTADOS.indexOf('erro')}`);
  expect(ids(lista.parou)).toEqual(['falhou']);
});
