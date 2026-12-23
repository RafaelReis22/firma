import { uptime } from 'node:os';

/** Registro de processo morto é lixo de uma queda. EPERM quer dizer que ele existe, só não é nosso. */
export function processoVivo(pid: number, iniciadaEm: number | null): boolean {
  // De antes de o computador ligar: o número foi reaproveitado por outro programa. Um minuto de folga para acerto de relógio.
  if (iniciadaEm !== null && iniciadaEm < Date.now() - uptime() * 1000 - 60_000) return false;
  try { process.kill(pid, 0); return true; } catch (erro) { return (erro as NodeJS.ErrnoException).code === 'EPERM'; }
}
