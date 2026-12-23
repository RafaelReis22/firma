/** Pasta ~/.claude de mentira, escrita na hora certa a partir da leitura real. Nenhum teste lê a pasta de verdade. */
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export interface Leitura { caso: number; epoca: number; fonte: 'registro' | 'linha' | 'meta' | 'fechou'; sessaoId: string; agentId?: string; bruto: Record<string, unknown> }
export const leituras = readFileSync(new URL('../../../../packages/contrato/fitas/leituras-reais.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Leitura);

export const RAIZ = '/Users/dev/projetos/exemplo';
export const SEGREDO = 'PRIVADO-chave-ao-lado';

export function criarClaudeDeMentira() {
  const pasta = mkdtempSync(join(tmpdir(), 'firma-claude-')), projeto = join(pasta, 'projects', '-Users-dev-projetos-exemplo');
  mkdirSync(join(pasta, 'sessions')); mkdirSync(projeto, { recursive: true });
  const vivos = new Set<number>(), pids = new Map<string, number>();
  const conversa = (sessaoId: string, agentId?: string) => (agentId ? join(projeto, sessaoId, 'subagents', `agent-${agentId}.jsonl`) : join(projeto, `${sessaoId}.jsonl`));
  const gravar = (arquivo: string, texto: string, em: number, juntar = false) => {
    mkdirSync(dirname(arquivo), { recursive: true });
    (juntar ? appendFileSync : writeFileSync)(arquivo, texto);
    utimesSync(arquivo, em / 1000, em / 1000);
  };
  const casa = {
    pasta, vivos, conversa,
    arquivoDoRegistro: (pid: number) => join(pasta, 'sessions', `${pid}.json`),
    registro(bruto: Record<string, unknown>, em: number) {
      const pid = Number(bruto.pid);
      vivos.add(pid); pids.set(String(bruto.sessionId), pid);
      gravar(casa.arquivoDoRegistro(pid), JSON.stringify(bruto), em);
      gravar(join(pasta, 'sessions', `${pid}.key`), SEGREDO, em);
    },
    linha: (sessaoId: string, agentId: string | undefined, bruto: object, em: number) => gravar(conversa(sessaoId, agentId), `${JSON.stringify(bruto)}\n`, em, true),
    meta: (sessaoId: string, agentId: string, bruto: object, em: number) => gravar(conversa(sessaoId, agentId).replace(/jsonl$/, 'meta.json'), JSON.stringify(bruto), em),
    fechar: (sessaoId: string) => unlinkSync(casa.arquivoDoRegistro(pids.get(sessaoId)!)),
    tocar(l: Leitura) {
      if (l.fonte === 'registro') casa.registro(l.bruto, l.epoca);
      else if (l.fonte === 'linha') casa.linha(l.sessaoId, l.agentId, l.bruto, l.epoca);
      else if (l.fonte === 'meta') casa.meta(l.sessaoId, l.agentId!, l.bruto, l.epoca);
      else casa.fechar(l.sessaoId);
    },
    apagar: () => rmSync(pasta, { recursive: true, force: true }),
  };
  return casa;
}

/** Um `claude` falso para pôr no PATH: responde à versão e à lista de sessões, e anota cada vez que perguntam a lista. */
export function claudeFalso(raiz: string, sessoes: object[]) {
  const pasta = join(raiz, 'bin'), lista = join(raiz, 'lista.json'), vezes = join(raiz, 'vezes');
  mkdirSync(pasta); writeFileSync(lista, JSON.stringify(sessoes)); writeFileSync(vezes, '');
  writeFileSync(join(pasta, 'claude'), `#!/bin/sh\nif [ "$1" = "--version" ]; then echo "2.1.222 (Claude Code)"; exit 0; fi\nif [ "$1 $2" = "agents --json" ]; then printf x >> '${vezes}'; exec cat '${lista}'; fi\nexit 9\n`, { mode: 0o755 });
  return { pasta, vezes: () => readFileSync(vezes, 'utf8').length, quebrar: () => rmSync(lista) };
}
