import { PROLOGO_MS, contar, estadoInicial, reduzir } from '@firma/contrato';
import exemplo from '@firma/contrato/fitas/fita-exemplo.jsonl?raw';
import { expect, test } from 'vitest';
import en from '../fitas/demo.en.jsonl?raw';
import { gerar } from '../fitas/gerar-fitas.ts';
import pt from '../fitas/demo.pt.jsonl?raw';
import { lerFita } from '../src/fontes/ler-fita.ts';

test('as fitas do demo estão em dia com a de exemplo', () => {
  expect(pt).toBe(gerar(exemplo, 'pt'));
  expect(en).toBe(gerar(exemplo, 'en'));
});

test('nos dois idiomas cada agente senta na mesma sala', () => {
  const lugares = (texto: string) => lerFita(texto).flatMap((e) => (e.tipo === 'agente.entrou' ? [[e.agenteId, e.dados.departamento]] : []));
  expect(lugares(en)).toEqual(lugares(pt));
});

test('nove agentes na abertura e doze no pico, todos com mesa', () => {
  const eventos = lerFita(en);
  let estado = estadoInicial('demo');
  let pico = 0;
  let abertura = 0;
  for (const e of eventos) {
    estado = reduzir(estado, e);
    if (Date.parse(e.em) - Date.parse(eventos[0]!.em) <= PROLOGO_MS) abertura = contar(estado).total;
    pico = Math.max(pico, contar(estado).total);
    expect(contar(estado).semMesa).toBe(0);
  }
  expect([abertura, pico, contar(estado).total]).toEqual([9, 12, 0]);
});
