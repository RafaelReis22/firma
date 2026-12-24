/**
 * Tudo o que se supõe sobre a pasta do Claude Code no disco, que não é interface prometida, está neste arquivo.
 * Medido na 2.1.222 e na 2.1.356 em Linux, e na 2.1.355 e na 2.1.358 num Mac; `npm run diagnostico` confere em outra máquina. Mudou o disco? O conserto começa aqui.
 * O significado de cada linha da conversa fica em sinaisDaLinha(), do normalizador.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { sinaisDaLinha } from '../normalizador/normalizador.ts';

type Objeto = Record<string, unknown>;
const ID = /^[\w-]{1,64}$/;

/** CLAUDE_CONFIG_DIR é do próprio Claude Code: quem mudou a pasta dele usa a mesma variável. */
export const pastaDoClaude = (): string => process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');

export function lerObjeto(texto: string | null): Objeto | null {
  try { const v: unknown = JSON.parse(texto ?? ''); return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Objeto) : null; } catch { return null; }
}
/** null = não dá para ler agora. Arquivo do Claude Code some e muda a qualquer hora: isso é normal, não erro. */
export function lerArquivo(caminho: string): string | null { try { return readFileSync(caminho, 'utf8'); } catch { return null; } }
function nomes(pasta: string): string[] | null { try { return readdirSync(pasta); } catch { return null; } }
export function mexidoEm(caminho: string): number | null { try { return statSync(caminho).mtimeMs; } catch { return null; } }

// ---------------------------------------------------------------- sessions/<pid>.json

export interface Registro {
  pid: number | null;
  sessaoId: string;
  iniciadaEm: number | null;
  situacao: string | null;
  situacaoEm: number;
  /** Só os campos que o normalizador lê, com os nomes que ele espera. */
  texto: string;
  /** O mesmo sem a situação: abre a sessão antes de contar o que já aconteceu nela. */
  abertura: string;
}

/** Só <pid>.json. Os .key ao lado são segredo do Claude Code e nunca são abertos. null = a pasta não existe. */
export function listarRegistros(pasta: string): { pid: number; caminho: string }[] | null {
  return nomes(join(pasta, 'sessions'))?.flatMap((n) => { const pid = Number(/^(\d{1,10})\.json$/.exec(n)?.[1]); return pid > 0 ? [{ pid, caminho: join(pasta, 'sessions', n) }] : []; }) ?? null;
}

export function lerRegistro(r: Objeto | null, pid: number | null): Registro | null {
  if (typeof r?.sessionId !== 'string' || !ID.test(r.sessionId) || typeof r.cwd !== 'string') return null;
  const { sessionId, cwd, status, statusUpdatedAt, waitingFor } = r, numero = (v: unknown) => (typeof v === 'number' && v > 0 && v < 1e14 ? v : null);
  return {
    pid: pid ?? numero(r.pid), sessaoId: sessionId, iniciadaEm: numero(r.startedAt), situacao: typeof status === 'string' ? status : null, situacaoEm: numero(statusUpdatedAt) ?? 0,
    texto: JSON.stringify({ sessionId, cwd, status, statusUpdatedAt: numero(statusUpdatedAt) ?? undefined, waitingFor }), abertura: JSON.stringify({ sessionId, cwd }),
  };
}

/** Saída de `claude agents --json`: uma lista, ou um objeto com a lista dentro [S]. null = não se entende. */
export function lerListaDoComando(saida: string): Registro[] | null {
  const lido = lerObjeto(`{"v":${saida}}`)?.v, lista = Array.isArray(lido) ? lido : Object.values(lido ?? {}).find(Array.isArray);
  return lista?.flatMap((r: unknown) => lerRegistro(lerObjeto(JSON.stringify(r)), null) ?? []) ?? null;
}

// ---------------------------------------------------------------- projects/<pasta>/<sessionId>.jsonl e <sessionId>/subagents/

/** Procura pelo nome, não pela pasta: a regra que transforma caminho em nome de pasta não é prometida. */
export function acharConversa(pasta: string, sessaoId: string): string | null {
  const raiz = join(pasta, 'projects'), achadas = (nomes(raiz) ?? []).map((p) => join(raiz, p, `${sessaoId}.jsonl`)).flatMap((caminho) => { const em = mexidoEm(caminho); return em === null ? [] : [{ caminho, em }]; });
  return achadas.sort((a, b) => b.em - a.em)[0]?.caminho ?? null;
}

export interface ArquivosDoSubagente { agentId: string; conversa: string; meta: string | null }

/** Os agentes que o Claude Code cria para si (como o que resume a conversa) têm nome no id e não têm meta.json [S]: ficam de fora. */
export function listarSubagentes(conversa: string): ArquivosDoSubagente[] {
  const pasta = join(conversa.replace(/\.jsonl$/, ''), 'subagents'), todos = new Set(nomes(pasta));
  return [...todos].flatMap((n) => {
    const agentId = /^agent-([\w-]{1,64})\.jsonl$/.exec(n)?.[1], meta = `agent-${agentId}.meta.json`;
    return agentId && (todos.has(meta) || /^[0-9a-f]+$/.test(agentId)) ? [{ agentId, conversa: join(pasta, n), meta: todos.has(meta) ? join(pasta, meta) : null }] : [];
  });
}

export function lerMeta(texto: string | null): { texto: string; chamada: string | null } | null {
  const m = lerObjeto(texto);
  if (!m) return null;
  const { agentType, description, toolUseId } = m;
  return { texto: JSON.stringify({ agentType, description, toolUseId }), chamada: typeof toolUseId === 'string' ? toolUseId : null };
}

export interface Linha {
  texto: string;
  hora: number | null;
  /** Ids das chamadas que criam subagente. */
  chamou: string[];
  /** Subagentes deixados trabalhando em segundo plano. */
  lancou: string[];
  /** Tarefas de que chegou o aviso de fim. */
  encerrou: string[];
  /** Resposta final. */
  final: boolean;
  /** Pedido ou ferramenta: alguém começou a trabalhar. */
  trabalha: boolean;
}

export function lerLinha(texto: string): Linha {
  const d = lerObjeto(texto) ?? {}, sinais = sinaisDaLinha(d);
  return {
    texto, hora: Date.parse(String(d.timestamp)) || null,
    chamou: sinais.flatMap((s) => (s.s === 'ferramenta' && (s.nome === 'Agent' || s.nome === 'Task') ? [s.id] : [])),
    lancou: sinais.flatMap((s) => (s.s === 'resultado' && s.assincrono && s.agente ? [s.agente] : [])),
    encerrou: sinais.flatMap((s) => (s.s === 'terminou' ? [s.tarefa] : [])),
    final: sinais.some((s) => s.s === 'texto_final'), trabalha: sinais.some((s) => s.s === 'pedido' || s.s === 'ferramenta'),
  };
}

/** A mesma linha, sem dizer que lançou um subagente: o resultado da ferramenta continua valendo. */
export const semLancamento = (l: Linha): Linha => ({ ...l, texto: JSON.stringify({ ...lerObjeto(l.texto), toolUseResult: null }), lancou: [] });

// ---------------------------------------------------------------- para o diagnóstico: o que há no disco que este arquivo não conhece

const CAMPOS = new Set(['pid', 'sessionId', 'cwd', 'startedAt', 'procStart', 'version', 'peerProtocol', 'kind', 'entrypoint', 'name', 'nameSource', 'status', 'updatedAt', 'statusUpdatedAt', 'waitingFor',
  // Da 2.1.355 em diante. Conhecidos e nunca usados.
  'peerFeatures', 'pidDomain', 'asksForConvertedSkills', 'messagingSocketPath', 'nameSince']);
const TIPOS = new Set(['user', 'assistant', 'system', 'attachment', 'ai-title', 'custom-title', 'last-prompt', 'permission-mode', 'queue-operation', 'api-request-route']);
/** Valor de lista fechada pode ser mostrado; frase, caminho e número longo, não. */
const rotulo = (v: unknown): string => (typeof v === 'string' && /^[a-z][\w.-]{0,30}( [a-z]+){0,3}$/i.test(v) && v.length <= 32 ? v : v === undefined ? 'ausente' : 'fora do formato');

export function conferirRegistro(texto: string | null) {
  const r = lerObjeto(texto) ?? {};
  return { versao: /^\d+\.\d+\.\d+/.exec(String(r.version))?.[0] ?? 'ausente', origem: rotulo(r.entrypoint), tipo: rotulo(r.kind), situacao: rotulo(r.status), espera: r.waitingFor === undefined ? null : rotulo(r.waitingFor), estranhos: Object.keys(r).filter((k) => !CAMPOS.has(k)).map(rotulo) };
}
export function conferirLinha(texto: string): { tipo: string; conhecida: boolean } {
  const tipo = lerObjeto(texto)?.type;
  return { tipo: rotulo(tipo), conhecida: TIPOS.has(String(tipo)) };
}
/** Quantos .key há ao lado. Só o nome é visto. */
export const contarChaves = (pasta: string): number => (nomes(join(pasta, 'sessions')) ?? []).filter((n) => n.endsWith('.key')).length;
