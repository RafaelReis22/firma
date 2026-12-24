/**
 * Roda a cada passo do agente, na nuvem. Anota uma linha e sai: não decide, não responde e não atrasa.
 * Nunca escreve na saída e sempre termina bem, para não mudar nada no trabalho dele.
 */
import { spawn } from 'node:child_process';
import { appendFileSync, readFileSync, statSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { arquivos, estaVivo, pastaDoCaderno } from './caderno.ts';

type Objeto = Record<string, unknown>;
const obj = (v: unknown): Objeto => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Objeto) : {});
const so = (o: Objeto, campos: string[]): Objeto => Object.fromEntries(campos.filter((c) => o[c] !== undefined).map((c) => [c, typeof o[c] === 'string' ? (o[c] as string).slice(0, 4000) : o[c]]));
const MAX_CADERNO = 8_000_000;

/** Só o que o tradutor usa. Pedido, resposta e conteúdo de arquivo não entram nem no caderno. */
export function enxugar(p: Objeto): Objeto {
  const limpo = so(p, ['hook_event_name', 'session_id', 'cwd', 'agent_id', 'agent_type', 'tool_name', 'tool_use_id', 'is_interrupt', 'permission_mode']);
  // Só o código de quando a API recusa ('rate_limit'). O erro de uma ferramenta é texto livre e pode citar um arquivo.
  if (p.hook_event_name === 'StopFailure' && /^[a-z_]{1,40}$/.test(String(p.error))) limpo.error = p.error;
  if (p.tool_input !== undefined) limpo.tool_input = so(obj(p.tool_input), ['file_path', 'notebook_path', 'command', 'description', 'subagent_type', 'run_in_background']);
  if (p.tool_response !== undefined) limpo.tool_response = so(obj(p.tool_response), ['agentId', 'isAsync', 'status', 'backgroundTaskId']);
  if (typeof p.prompt === 'string' && p.prompt.startsWith('<task-notification>')) limpo.prompt = p.prompt.slice(0, 400);
  if (Array.isArray(p.background_tasks)) limpo.background_tasks = p.background_tasks.slice(0, 30).map((t) => so(obj(t), ['id', 'description']));
  return limpo;
}

/** Plugin da conta também chega ao terminal do computador. Lá a Firma já lê o disco: avisar daria gente em dobro. */
const naNuvem = process.env.CLAUDE_CODE_REMOTE === 'true' || process.env.FIRMA_NUVEM_TESTE === '1';

function anotar(): void {
  const p = enxugar(JSON.parse(readFileSync(0, 'utf8')) as Objeto), sessao = String(p.session_id);
  if (!/^[\w-]{1,64}$/.test(sessao)) return;
  const { caderno, vez } = arquivos(pastaDoCaderno(), sessao);
  let tamanho = 0;
  try { tamanho = statSync(caderno).size; } catch { /* primeira anotação */ }
  // A hora é a da partida: dois ganchos quase juntos podem escrever fora de ordem.
  if (tamanho < MAX_CADERNO) appendFileSync(caderno, `${JSON.stringify({ em: Math.round(performance.timeOrigin), p })}\n`, { mode: 0o600 });
  let pid = 0;
  try { pid = Number(readFileSync(vez, 'utf8')); } catch { /* ninguém na vez */ }
  if (pid > 0 && estaVivo(pid)) return;
  spawn(process.execPath, [fileURLToPath(new URL('./mensageiro.mjs', import.meta.url)), sessao], { detached: true, stdio: 'ignore', cwd: '/', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } }).unref();
}

if (naNuvem && import.meta.url.endsWith('/gancho.mjs')) try { anotar(); } catch { /* avisar é cortesia: o agente vem primeiro */ }
