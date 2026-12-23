// Sobe servidor e web juntos. Ctrl+C encerra os dois; se um cair, o outro também para.
// FIRMA_DEV faz o servidor aceitar também a página do Vite, na porta da web.
import { spawn } from 'node:child_process';

const partes = [
  ['servidor', ['run', 'dev', '-w', '@firma/servidor']],
  ['web', ['run', 'dev', '-w', '@firma/web']],
];
const processos = partes.map(([nome, args]) => {
  const p = spawn('npm', args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, FORCE_COLOR: '1', FIRMA_DEV: '1' } });
  for (const saida of [p.stdout, p.stderr]) {
    saida.setEncoding('utf8');
    saida.on('data', (t) => process.stdout.write(t.replace(/^(?=.)/gm, `[${nome}] `)));
  }
  p.on('exit', (codigo) => encerrar(codigo ?? 0));
  return p;
});
let encerrando = false;
function encerrar(codigo) {
  if (encerrando) return;
  encerrando = true;
  // O sinal vai para o grupo: o npm não o repassa, e servidor e Vite ficariam órfãos, segurando as portas.
  for (const p of processos) { try { process.kill(-p.pid, 'SIGTERM'); } catch { /* já tinha saído */ } }
  process.exitCode = codigo;
}
process.on('SIGINT', () => encerrar(0));
process.on('SIGTERM', () => encerrar(0));
