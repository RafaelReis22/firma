/** `npm run nuvem`: cria as chaves deste computador, confere o ponto de encontro e monta o plugin para a sua conta do Claude. */
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarChaves, criarToken, resumo } from '@firma/servidor/cofre';
import { empacotar } from './pacote.ts';

interface Guardado { endereco: string | null; envio: string; leitura: string; publica: string; privada: string }
const pasta = join(homedir(), '.firma'), arquivo = join(pasta, 'nuvem.json'), plugin = join(pasta, 'firma-nuvem.zip');
const guardar = (g: Guardado): void => { mkdirSync(pasta, { recursive: true, mode: 0o700 }); writeFileSync(arquivo, `${JSON.stringify(g, null, 2)}\n`, { mode: 0o600 }); chmodSync(arquivo, 0o600); };

let g: Guardado;
try { g = JSON.parse(readFileSync(arquivo, 'utf8')) as Guardado; } catch {
  const { publica, privada } = criarChaves();
  g = { endereco: null, envio: criarToken(), leitura: criarToken(), publica, privada }; guardar(g);
}
const dado = process.argv[2]?.replace(/\/+$/, '');
if (dado !== undefined && !/^https:\/\/[\w.-]+$/.test(dado)) { console.error('O endereço precisa ser como https://firma-nuvem.vercel.app'); process.exit(1); }
if (dado !== undefined) { g.endereco = dado; guardar(g); }
// Só os resumos vão para o serviço. Fora do git, porque são deste computador.
writeFileSync(fileURLToPath(new URL('../ponto/quem.js', import.meta.url)), `export default ${JSON.stringify({ envio: resumo(g.envio), leitura: resumo(g.leitura) })};\n`);

if (g.endereco === null) {
  console.log(`Chaves criadas em ~/.firma/nuvem.json. Esse arquivo é só seu: não mande para ninguém.

Falta o ponto de encontro, um serviço seu e gratuito na Vercel. Ele só vê pacotes fechados.
1. Rode: cd apps/nuvem/ponto && npx vercel --prod
2. Volte para esta pasta e rode: npm run nuvem -- https://o-endereco-que-apareceu.vercel.app`);
  process.exit(0);
}

let codigo = 0;
try { codigo = (await fetch(`${g.endereco}/api/mural?tenho=`, { headers: { authorization: `Bearer ${g.leitura}` }, signal: AbortSignal.timeout(10_000) })).status; } catch { /* a frase abaixo explica */ }
if (codigo !== 200) {
  console.error(codigo === 401 ? `O ponto de encontro responde, mas não reconhece este computador. Publique de novo: cd apps/nuvem/ponto && npx vercel --prod` : `Não consegui falar com ${g.endereco}. Confira o endereço e a internet.`);
  process.exit(1);
}
writeFileSync(plugin, await empacotar({ endereco: g.endereco, envio: g.envio, publica: g.publica }), { mode: 0o600 }); chmodSync(plugin, 0o600);
console.log(`Ponto de encontro conferido. O plugin está em ~/.firma/firma-nuvem.zip

Faltam dois passos, que só você pode fazer em claude.ai:
1. Libere o endereço ${new URL(g.endereco).host} nas configurações, em domínios permitidos (Settings > Capabilities).
2. Em claude.ai/customize/plugins, escolha Add > Upload plugin e envie ~/.firma/firma-nuvem.zip.
Depois feche e abra a Firma, e comece uma conversa nova.`);
