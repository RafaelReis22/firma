/** Processo morto e leitura básica: o que fazer quando o registro não está lá ou não se entende. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { afterEach, beforeEach, it, vi } from 'vitest';
import { processoVivo } from '../src/leitor/processo.ts';
import { criarRegistros, criarReserva } from '../src/leitor/registros.ts';
import { claudeFalso, criarClaudeDeMentira, RAIZ } from './apoio/claude-de-mentira.ts';

let casa: ReturnType<typeof criarClaudeDeMentira>, agora = 0;
beforeEach(() => { casa = criarClaudeDeMentira(); agora = 1_000_000; });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); casa.apagar(); });
const daReserva = [{ pid: null, sessaoId: 'r', iniciadaEm: null, situacao: null, situacaoEm: 0, texto: '{}', abertura: '{}' }];
const criar = () => criarRegistros({ pasta: casa.pasta, vivo: (pid) => casa.vivos.has(pid), agora: () => agora, reserva: () => daReserva });

it('processo: vivo, morto, sem permissão e registro de antes de o computador ligar', () => {
  const morto = spawnSync(process.execPath, ['-e', '']).pid;
  assert.equal(processoVivo(process.pid, Date.now()), true); assert.equal(processoVivo(process.pid, null), true); assert.equal(processoVivo(morto, null), false);
  assert.equal(processoVivo(process.pid, 1000), false, 'pid reaproveitado depois de reiniciar');
  vi.spyOn(process, 'kill').mockImplementation(() => { throw Object.assign(new Error(), { code: 'EPERM' }); }); assert.equal(processoVivo(1, null), true);
});
it('pasta sessions/ ausente: vira leitura básica depois de 2 s, e volta sozinha', () => {
  const r = criar(); rmSync(`${casa.pasta}/sessions`, { recursive: true });
  assert.deepEqual(r.ler(), []); assert.equal(r.basica(), false);
  agora += 2100; assert.equal(r.ler()[0]?.sessaoId, 'r'); assert.equal(r.basica(), true);
  casa.apagar(); casa = criarClaudeDeMentira(); const nova = criar(); assert.deepEqual(nova.ler(), []); agora += 9000; nova.ler(); assert.equal(nova.basica(), false, 'nenhuma sessão aberta não é defeito');
});
it('formato desconhecido em todos os registros vivos: leitura básica; um entendido basta para não ser', () => {
  casa.vivos.add(5).add(6); writeFileSync(casa.arquivoDoRegistro(5), '{"id":"x","dir":"/y"}'); const r = criar(); r.ler(); agora += 2100; assert.equal(r.ler()[0]?.sessaoId, 'r');
  casa.registro({ pid: 6, sessionId: 'certa', cwd: RAIZ }, agora); assert.deepEqual(r.ler().map((x) => x.sessaoId), ['certa']); assert.equal(r.basica(), false);
});
it('comando oficial: pergunta a cada 5 s, sem travar, e guarda a última resposta boa', async () => {
  const falso = claudeFalso(casa.pasta, [{ pid: process.pid, sessionId: 'pelo-comando', cwd: RAIZ, status: 'busy' }, { lixo: true }]); vi.stubEnv('PATH', `${falso.pasta}:${process.env.PATH}`);
  const reserva = criarReserva(() => agora); assert.deepEqual(reserva(), []);
  await vi.waitFor(() => assert.deepEqual(reserva().map((x) => [x.sessaoId, x.situacao]), [['pelo-comando', 'busy']]), 5000);
  assert.equal(falso.vezes(), 1); agora += 5000; falso.quebrar(); reserva(); await vi.waitFor(() => assert.equal(falso.vezes(), 2), 5000); assert.equal(reserva().length, 1);
});
