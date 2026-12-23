import { readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { limparTexto } from '../normalizador/normalizador.ts';

export interface Projeto { id: string; nome: string; /** Nunca sai do servidor. */ caminho: string }

export const ARQUIVO_DE_PROJETOS = join(homedir(), '.firma', 'projetos.json');

function pastaReal(caminho: string): string | null {
  // Resolvida: o Claude Code escreve o caminho real na conversa, e é com ele que o alvo vira relativo.
  try { const real = realpathSync(caminho.replace(/^~(?=\/)/, homedir())); return statSync(real).isDirectory() ? real : null; } catch { return null; }
}

/** Lista editada à mão pelo usuário. Tarefa só roda no que está nela (BASE §10). */
export function lerProjetos(arquivo: string): { projetos: Projeto[]; recusados: number } {
  let texto: string, lista: unknown;
  try { texto = readFileSync(arquivo, 'utf8'); } catch { return { projetos: [], recusados: 0 }; }
  try { lista = JSON.parse(texto); } catch { lista = null; }
  if (!Array.isArray(lista)) return { projetos: [], recusados: 1 };
  const projetos: Projeto[] = [];
  for (const item of lista) {
    const { id, nome, caminho } = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !/^[\w-]{1,80}$/.test(id) || projetos.some((p) => p.id === id)) continue;
    if (typeof nome !== 'string' || nome.trim() === '' || limparTexto(nome) !== nome.trim() || typeof caminho !== 'string' || !(isAbsolute(caminho) || caminho.startsWith('~/'))) continue;
    const real = pastaReal(caminho);
    if (real !== null) projetos.push({ id, nome: nome.trim(), caminho: real });
  }
  return { projetos, recusados: lista.length - projetos.length };
}
