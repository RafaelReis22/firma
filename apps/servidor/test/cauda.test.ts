import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, it } from 'vitest';
import { criarCauda } from '../src/leitor/cauda.ts';

let pasta = '', arquivo = '';
beforeEach(() => { pasta = mkdtempSync(join(tmpdir(), 'firma-cauda-')); arquivo = join(pasta, 'a.jsonl'); });
afterEach(() => rmSync(pasta, { recursive: true }));

it('linha pela metade espera o resto, mesmo cortada no meio de um acento', () => {
  const cauda = criarCauda(arquivo), [inicio, fim] = [Buffer.from('{"a":"ç"}\n').subarray(0, 7), Buffer.from('{"a":"ç"}\n').subarray(7)];
  assert.deepEqual(cauda.ler(), [], 'arquivo ainda não existe');
  writeFileSync(arquivo, 'um\n'); appendFileSync(arquivo, inicio); assert.deepEqual(cauda.ler(), ['um']);
  assert.deepEqual(cauda.ler(), []);
  appendFileSync(arquivo, fim); assert.deepEqual(cauda.ler(), ['{"a":"ç"}']);
});
it('arquivo que some não quebra, e refeito volta a ser lido', () => {
  const cauda = criarCauda(arquivo);
  writeFileSync(arquivo, 'um\ndois\n'); cauda.ler(); unlinkSync(arquivo); assert.deepEqual(cauda.ler(), []);
  writeFileSync(arquivo, 'x\n'); assert.deepEqual(cauda.ler(), ['x']);
});
it('linha acima de 1 MB é pulada, inteira ou chegando aos poucos, e as vizinhas passam', () => {
  const cauda = criarCauda(arquivo), enorme = 'x'.repeat(1_200_000);
  writeFileSync(arquivo, 'antes\n'); cauda.ler();
  appendFileSync(arquivo, `${enorme}\ndepois\n`); assert.deepEqual(cauda.ler(), ['depois']);
  appendFileSync(arquivo, enorme); assert.deepEqual(cauda.ler(), []); appendFileSync(arquivo, enorme); assert.deepEqual(cauda.ler(), []);
  appendFileSync(arquivo, '\nfim\n'); assert.deepEqual(cauda.ler(), ['fim']); assert.equal(cauda.puladas(), 2);
});
it('ao ligar, só os últimos 256 KB, a partir de uma linha inteira', () => {
  const linha = (i: number) => `linha ${String(i).padStart(6, '0')}`;
  writeFileSync(arquivo, Array.from({ length: 40_000 }, (_, i) => `${linha(i)}\n`).join(''));
  const lidas = criarCauda(arquivo).ler();
  assert.equal(lidas.at(-1), linha(39_999)); assert.equal(lidas.length, Math.floor((256 * 1024) / 13)); assert(lidas.every((l) => l.length === 12));
});
