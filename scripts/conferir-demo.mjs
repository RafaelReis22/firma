// Falha se o demo público levar rota, comando, caminho do Mac ou algo com cara de segredo.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const pasta = fileURLToPath(new URL('../apps/web/dist-demo', import.meta.url));
const PROIBIDO = [
  // Só conta texto que começa em /api/: links de documentação das bibliotecas também têm "/api/" no meio.
  ['rota do servidor', /["'`]\/api\//],
  ['comando', /tarefa\.criar|agente\.parar|pedido\.responder/],
  ['cabeçalho do gancho', /x-firma-gancho/i],
  ['caminho de usuário', /(^|[^\w.])\/(Users|home)\/[a-z]/m],
  ['segredo', /sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY/],
];
const TEXTO = /\.(html|js|mjs|css|json|jsonl|svg|txt|map)$/;

if (!existsSync(pasta)) {
  console.error('dist-demo não existe. Rode "npm run build:demo" antes.');
  process.exit(1);
}
const arquivos = (dir) => readdirSync(dir).flatMap((n) => {
  const caminho = join(dir, n);
  return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
});
const todos = arquivos(pasta);
const achados = todos.filter((f) => TEXTO.test(f)).flatMap((f) => {
  const conteudo = readFileSync(f, 'utf8');
  return PROIBIDO.filter(([, regra]) => regra.test(conteudo)).map(([nome, regra]) => `${relative(pasta, f)}: ${nome} (${conteudo.match(regra)[0].slice(0, 24)})`);
});
if (achados.length > 0) {
  console.error(`O demo público não pode sair assim:\n- ${achados.join('\n- ')}`);
  process.exit(1);
}
console.log(`Demo limpo: ${todos.length} arquivos, ${(todos.reduce((s, f) => s + statSync(f).size, 0) / 1e6).toFixed(1)} MB.`);
