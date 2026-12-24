/** Junta os programas do plugin em arquivos únicos: na nuvem não há `npm install`. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import type { Config } from './caderno.ts';
import { zipar } from './zip.ts';

const aqui = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const listar = (pasta: string): string[] => readdirSync(pasta).flatMap((n) => { const c = join(pasta, n); return statSync(c).isDirectory() ? listar(c) : [c]; });

export async function montarPlugin(config: Config): Promise<{ nome: string; conteudo: Buffer }[]> {
  const modelo = aqui('../plugin'), arquivos = listar(modelo).filter((c) => !c.endsWith('.DS_Store')).map((c) => ({ nome: relative(modelo, c), conteudo: readFileSync(c) }));
  for (const programa of ['gancho', 'mensageiro', 'testar']) {
    const pacote = await rolldown({ input: aqui(`./${programa}.ts`), platform: 'node', logLevel: 'silent' });
    const { output } = await pacote.generate({ format: 'esm', codeSplitting: false });
    await pacote.close();
    arquivos.push({ nome: `${programa}.mjs`, conteudo: Buffer.from(output[0].code) });
  }
  return [...arquivos, { nome: 'config.json', conteudo: Buffer.from(JSON.stringify(config)) }].sort((a, b) => a.nome.localeCompare(b.nome));
}
export const empacotar = async (config: Config): Promise<Buffer> => zipar(await montarPlugin(config));
