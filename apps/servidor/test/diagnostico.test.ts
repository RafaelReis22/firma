/** `npm run diagnostico` de verdade, em outro processo, contra a pasta de mentira. A saída vai parar em issue pública: não pode ter conteúdo. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, it } from 'vitest';
import { claudeFalso, criarClaudeDeMentira, leituras, RAIZ, SEGREDO } from './apoio/claude-de-mentira.ts';

let casa: ReturnType<typeof criarClaudeDeMentira>;
beforeEach(() => { casa = criarClaudeDeMentira(); });
afterEach(() => casa.apagar());
function rodar(...args: string[]): string {
  const falso = claudeFalso(casa.pasta, [{ sessionId: 'a', cwd: RAIZ }]);
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('../src/diagnostico.ts', import.meta.url)), ...args], { encoding: 'utf8', env: { PATH: `${falso.pasta}:/usr/bin:/bin`, HOME: casa.pasta, CLAUDE_CONFIG_DIR: casa.pasta } });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '');
  return r.stdout;
}
/** Traz a leitura real para um segundo atrás, com o processo deste teste no lugar do Claude Code. O leitor só aponta quem pediu depois de 400 ms, e uma máquina rápida lê antes disso. */
function sessaoReal(ate: number) {
  const ls = leituras.filter((l) => l.caso === 1 && l.epoca - 1797970980860 <= ate), diferenca = Date.now() - 1000 - ls.at(-1)!.epoca;
  for (const l of ls) {
    const b = structuredClone(l.bruto);
    if (typeof b?.timestamp === 'string') b.timestamp = new Date(Date.parse(b.timestamp) + diferenca).toISOString();
    for (const k of ['startedAt', 'statusUpdatedAt']) if (typeof b?.[k] === 'number') b[k] = Number(b[k]) + diferenca;
    if (l.fonte === 'registro') b.pid = process.pid;
    casa.tocar({ ...l, epoca: l.epoca + diferenca, bruto: b });
  }
}

it('conta o que achou e o que não entendeu, sem conteúdo, nome nem caminho', () => {
  sessaoReal(19_000);
  const id = String(leituras[0]!.bruto.sessionId);
  casa.linha(id, undefined, { type: 'tipo-novo', texto: 'PRIVADO' }, Date.now()); casa.linha(id, undefined, { type: 'PRIVADO frase inteira no lugar do tipo, longa demais' }, Date.now());
  writeFileSync(casa.arquivoDoRegistro(process.pid), JSON.stringify({ ...JSON.parse(readFileSync(casa.arquivoDoRegistro(process.pid), 'utf8')), campoNovo: 'PRIVADO' }));
  writeFileSync(casa.arquivoDoRegistro(999_999_999), '{}');
  const saida = rodar();
  for (const trecho of ['Claude Code: 2.1.222', 'Registros: 2 arquivos, 1 de sessão aberta, 1 de processo encerrado, 0 que não entendi', '1 arquivo .key ao lado, não aberto', 'origem cli', 'situação waiting (permission prompt)', 'Campos do registro que não conheço: campoNovo', 'tipo-novo 1', '9 subagentes, 9 com meta.json', 'principal: delegando', 'subagente: aguardando (Bash)', 'claude agents --json: 1 sessão entendida', 'Leitura completa']) assert(saida.includes(trecho), `falta "${trecho}" em:\n${saida}`);
  assert.doesNotMatch(saida, new RegExp(`PRIVADO|abacate|/Users/|exemplo|Publicar|Tech Spec|git push|${id}|${SEGREDO}|${casa.pasta}`));
});
it('sem sessão e sem pasta, diz o que falta', () => {
  assert.match(rodar(), /nenhuma sessão aberta/); rmSync(`${casa.pasta}/bin`, { recursive: true }); rmSync(`${casa.pasta}/sessions`, { recursive: true }); assert.match(rodar(), /Leitura básica: não achei a pasta sessions/);
});
it('--acompanhar conta cada mudança com o atraso, para a prova com pedido negado e aprovado', () => {
  sessaoReal(19_000);
  const saida = rodar('--acompanhar', '1');
  assert.match(saida, /sessão 1: registro waiting \(permission prompt\)/); assert.match(saida, /sessão 1, subagente \d: aguardando \(Bash\), \d+ ms depois/); assert.doesNotMatch(saida, /PRIVADO|abacate|\/Users\/|exemplo|Publicar|git push/);
});
