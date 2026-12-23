import { Bone, Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import ficha from '../assets/andar.json' with { type: 'json' };
import { Corpo } from '../src/motor/gestos.ts';
import { centroDaSala, colunasNovas, lugares, sorteDe } from '../src/motor/plano.ts';
import { mao, trilha } from '../src/motor/caminho.ts';
import { Visual } from '../src/motor/visual.ts';

describe('planta', () => {
  it('nenhuma sala cai em cima de outra', () => {
    const c = Array.from({ length: 12 }, (_, i) => centroDaSala(i).join());
    expect(new Set([...c, '4.56,4.66', '13.68,4.66']).size).toBe(14);
  });
  it('o prédio só cresce quando as quatro salas não bastam', () => {
    expect([[], [0], [1, 4], [5], [6], [8], [11]].map(colunasNovas)).toEqual([0, 0, 0, 1, 1, 2, 4]);
  });
  it('agente sem mesa não ocupa lugar', () => {
    const a = (id: string, sala: number | null, mesa: number | null) => ({ id, sala, mesa }) as never;
    expect([...lugares([a('x', 1, 2), a('y', null, null)]).keys()]).toEqual(['1-2']);
  });
  it('o mesmo id tem sempre o mesmo corpo', () => expect(sorteDe('s:abc')).toBe(sorteDe('s:abc')));
});

describe('caminho', () => {
  it('começa e termina nos pontos pedidos, sem saltos', () => {
    const t = trilha([[0, 0], [4, 0], [4, 5]]);
    expect(t.s[0]).toEqual([0, 0]);
    expect(t.s.at(-1)).toEqual([4, 5]);
    expect(t.total).toBeGreaterThan(8);
    expect(t.total).toBeLessThan(9);
  });
  it('um ponto só não quebra', () => expect(trilha([[1, 1]]).total).toBeGreaterThan(0));
  it('quem vai e quem volta usam faixas diferentes', () => {
    const ida = mao([[0, 0, true], [5, 0, true]]), volta = mao([[5, 0, true], [0, 0, true]]);
    expect(ida[0]![1]).toBe(-volta[0]![1]);
  });
});

describe('visual', () => {
  it('segura pelo tempo mínimo, menos quando precisa de você', () => {
    const v = new Visual('digitando', 0);
    expect(v.seguir('lendo', 500)).toBe(false);
    expect(v.seguir('aguardando', 600)).toBe(true);
    expect(v.seguir('lendo', 601)).toBe(true);
  });
});

describe('gestos', () => {
  const montar = () => {
    const osso = (nome: string, pai: Group | Bone, x: number, y: number, z = 0) => { const b = new Bone(); b.name = nome; b.position.set(x, y, z); pai.add(b); return b; };
    const g = new Group(), corpo = new Group(); g.add(corpo); const costas = osso('spine_03', osso('spine_02', osso('spine_01', corpo, 0, 0.6), 0, 0.2), 0, 0.2); osso('head', osso('neck_01', costas, 0, 0.2), 0, 0.1);
    for (const [l, s] of [['l', 1], ['r', -1]] as const) osso(`hand_${l}`, osso(`lowerarm_${l}`, osso(`upperarm_${l}`, costas, s * 0.18, 0.15), 0, -0.27), 0, -0.25);
    return new Corpo(corpo);
  };
  it('a mão chega ao ponto pedido e volta ao repouso', () => {
    const k = montar(), alvo = new Vector3(-0.2, 1.0, 0.4); k.comecar(0); k.alcancar('r', alvo, k.dir(0, -1, 0.3), 1);
    expect(k.o.hand_r.getWorldPosition(new Vector3()).distanceTo(alvo)).toBeLessThan(0.01);
    k.desfazer(); expect(k.o.upperarm_r.quaternion.w).toBeCloseTo(1);
  });
  it('fora de alcance, o braço estica sem quebrar', () => {
    const k = montar(); k.comecar(0); k.alcancar('r', new Vector3(0, 1, 5), k.dir(0, -1, 0), 1);
    expect(k.o.hand_r.getWorldPosition(new Vector3()).distanceTo(k.o.upperarm_r.getWorldPosition(new Vector3()))).toBeCloseTo(0.52, 1);
  });
});

describe('arquivos do andar', () => {
  it('toda mesa tem cadeira e caneca soltas', () => {
    for (const m of [ficha.equipe, ficha.direcao]) expect(Object.keys(m.xicaras)).toHaveLength(m.postos.length);
  });
  it('todo lugar de descanso tem caminho até ele', () => { for (const l of ficha.lugares) expect(l.rota.length).toBeGreaterThan(0); });
});
