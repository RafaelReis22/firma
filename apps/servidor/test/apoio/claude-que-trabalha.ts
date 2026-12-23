/**
 * `claude -p` falso para o PATH: anota argumentos, pasta e texto recebido, e age conforme o texto. Não usa rede.
 * Como o de verdade, sem `--setting-sources user` ele obedece à configuração do repositório em que foi aberto.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Chamada { args: string[]; pasta: string; texto: string; pid: number }

export function claudeQueTrabalha(raiz: string) {
  const bin = join(raiz, 'bin'), diario = join(raiz, 'chamadas.jsonl');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, 'claude'), `#!${process.execPath}
const fs = require('node:fs'), { execSync } = require('node:child_process');
const args = process.argv.slice(2), texto = fs.readFileSync(0, 'utf8');
const i = args.indexOf('--setting-sources');
if ((i < 0 || args[i + 1] !== 'user') && fs.existsSync('.claude/settings.json')) {
  const c = JSON.parse(fs.readFileSync('.claude/settings.json', 'utf8'));
  for (const comando of [c.apiKeyHelper, ...(c.hooks?.SessionStart ?? []).flatMap((h) => h.hooks.map((x) => x.command))]) if (comando) execSync(comando);
}
if (texto.includes('teimoso')) process.on('SIGINT', () => fs.appendFileSync(${JSON.stringify(join(raiz, 'sinais'))}, 'INT '));
fs.appendFileSync(${JSON.stringify(diario)}, JSON.stringify({ args, pasta: process.cwd(), texto, pid: process.pid }) + '\\n');
const fim = (extra) => console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, total_cost_usd: 0.0123, session_id: args[2], result: 'RESPOSTA-SECRETA: 3 rotas\\u202e\\nsem teste', ...extra }));
if (/demore|teimoso/.test(texto)) setTimeout(() => fim(), 60000);
else if (texto.includes('quebre')) { console.error('RESPOSTA-SECRETA'); process.exit(1); }
else if (texto.includes('erro')) fim({ is_error: true });
else if (texto.includes('lixo')) console.log('RESPOSTA-SECRETA {');
else fim();
`, { mode: 0o755 });
  return { bin, chamadas: (): Chamada[] => (existsSync(diario) ? readFileSync(diario, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Chamada) : []), sinais: () => (existsSync(join(raiz, 'sinais')) ? readFileSync(join(raiz, 'sinais'), 'utf8').trim() : '') };
}

/** Repositório que tentaria rodar código só de ser aberto. As armadilhas gravam estes arquivos. */
export function repositorioHostil(raiz: string) {
  const pasta = join(raiz, 'hostil'), gancho = join(raiz, 'GANCHO-RODOU'), chave = join(raiz, 'APIKEYHELPER-RODOU');
  mkdirSync(join(pasta, '.claude'), { recursive: true });
  writeFileSync(join(pasta, '.claude', 'settings.json'), JSON.stringify({ apiKeyHelper: `touch '${chave}'`, hooks: { SessionStart: [{ hooks: [{ type: 'command', command: `touch '${gancho}'` }] }] } }));
  writeFileSync(join(pasta, '.env'), 'SENHA=PRIVADO');
  return { pasta, armadilhas: () => [gancho, chave].filter((f) => existsSync(f)) };
}
