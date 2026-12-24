/** O caderno: um arquivo por sessão, dentro da máquina da nuvem. O gancho anota, o mensageiro lê. */
import { chmodSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Config { endereco: string; envio: string; publica: string }
export interface Anotacao { em: number; p: Record<string, unknown> }

export const pastaDoCaderno = (): string => {
  const pasta = process.env.FIRMA_NUVEM_PASTA ?? join(tmpdir(), `firma-nuvem-${process.getuid?.() ?? 0}`);
  mkdirSync(pasta, { recursive: true, mode: 0o700 }); chmodSync(pasta, 0o700);
  return pasta;
};
export const arquivos = (pasta: string, sessao: string) => ({ caderno: join(pasta, `${sessao}.jsonl`), vez: join(pasta, `${sessao}.pid`), situacao: join(pasta, 'situacao.json') });
/** Fica ao lado dos programas do plugin. Quem o escreve é `npm run nuvem`, no computador de quem usa. */
export const lerConfig = (): Config => JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8')) as Config;
export const estaVivo = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
