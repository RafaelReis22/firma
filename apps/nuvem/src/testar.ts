/** Roda dentro da sessão da nuvem quando o usuário pede /firma-nuvem:testar. Diz em uma frase o que falta. */
import { readFileSync } from 'node:fs';
import { arquivos, lerConfig, pastaDoCaderno } from './caderno.ts';

const { endereco } = lerConfig(), host = new URL(endereco).host;
/** O Node só respeita a saída para a rede da nuvem se esta variável existir antes de ele começar. */
if (process.env.HTTPS_PROXY && process.env.NODE_USE_ENV_PROXY !== '1') {
  const { spawnSync } = await import('node:child_process');
  process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } }).status ?? 0);
}
let achou = false;
try { achou = ((await (await fetch(`${endereco}/api/mural?oi`, { signal: AbortSignal.timeout(10_000) })).json()) as { firma?: boolean }).firma === true; } catch { /* a frase abaixo explica */ }
if (!achou) console.log(`Esta sessão não consegue falar com ${host}. Peça ao usuário para liberar esse endereço em claude.ai, nas configurações, na parte de domínios permitidos (Settings > Capabilities; no Claude Code, no ambiente da nuvem) e abrir uma conversa nova.`);
else {
  let codigo = 0;
  try { codigo = (JSON.parse(readFileSync(arquivos(pastaDoCaderno(), 'x').situacao, 'utf8')) as { codigo: number }).codigo; } catch { /* ainda não entregou */ }
  console.log(codigo === 200 ? 'Tudo certo: esta sessão já está avisando a Firma.' : codigo === 401 ? 'O endereço responde, mas não reconhece este plugin. Rode "npm run nuvem" de novo no computador e troque o plugin na conta.' : 'O endereço responde. O primeiro aviso ainda não saiu: espere alguns segundos e teste de novo.');
}
