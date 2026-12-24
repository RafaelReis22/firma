import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FRASE_LEITURA_BASICA, PORTAS } from '@firma/contrato';
import { ARQUIVO_DE_PROJETOS, lerProjetos } from './comandos/projetos.ts';
import { criarTarefas } from './comandos/tarefas.ts';
import { criarEscritorio } from './escritorio/escritorio.ts';
import { criarAcesso } from './http/acesso.ts';
import { criarHttp } from './http/http.ts';
import { pastaDoClaude } from './leitor/formato.ts';
import { criarLeitor } from './leitor/leitor.ts';
import { processoVivo } from './leitor/processo.ts';
import { criarRegistros, criarReserva } from './leitor/registros.ts';
import { criarNormalizador } from './normalizador/normalizador.ts';
import { criarNuvem, lerConfigDaNuvem } from './nuvem/nuvem.ts';

const CICLO_MS = 300;
/** Ligado por scripts/dev.mjs: a página vem do Vite, na porta da web. */
const dev = process.env.FIRMA_DEV === '1';
const web = fileURLToPath(new URL('../../web/dist', import.meta.url));

const configDaNuvem = lerConfigDaNuvem();
const pasta = pastaDoClaude(), { projetos, recusados } = lerProjetos(ARQUIVO_DE_PROJETOS);
const escritorio = criarEscritorio({ capacidades: projetos.length > 0 ? ['tarefa.criar', 'agente.parar'] : [], projetos, nuvem: configDaNuvem !== null });
const normalizador = criarNormalizador({ origemDaSessao: (id) => (tarefas.lancada(id) ? 'lancado' : 'observado') });
const tarefas = criarTarefas({ projetos, normalizador, publicar: escritorio.aplicar, agora: Date.now });
const registros = criarRegistros({ pasta, vivo: processoVivo, agora: Date.now, reserva: criarReserva(Date.now) });
const leitor = criarLeitor({ pasta, normalizador, agora: Date.now, registros, lancada: tarefas.lancada });
const nuvem = configDaNuvem && criarNuvem({ config: configDaNuvem, estado: escritorio.estado, aplicar: (eventos) => escritorio.aplicar(normalizador.repassar(eventos)), agora: Date.now });

let ultimaFalha = '';
function ciclo(): void {
  try {
    escritorio.aplicar(leitor.ciclo());
    tarefas.relogio();
    ultimaFalha = '';
  } catch (erro) {
    // Só o tipo: a mensagem de um erro de leitura pode citar um pedaço da conversa.
    const falha = erro instanceof Error ? erro.name : 'erro';
    if (falha !== ultimaFalha) console.error(`Uma leitura falhou (${falha}). Rode "npm run diagnostico".`);
    ultimaFalha = falha;
  }
}
escritorio.ouvir((ev) => {
  if (ev.tipo === 'escritorio.leitura') console.log(ev.dados.leitura === 'basica' ? `${FRASE_LEITURA_BASICA.pt} Rode "npm run diagnostico" para ver o motivo.` : 'Leitura completa de novo.');
});

let codigo = '', noAr = false;
const anunciar = () => console.log(`Abra: http://127.0.0.1:${dev ? PORTAS.web : PORTAS.servidor}/entrar?codigo=${codigo}  (vale uma vez)`);
const acesso = criarAcesso({ dev, aoTrocarCodigo: (novo) => { codigo = novo; if (noAr) anunciar(); } });
const app = criarHttp({ acesso, escritorio, comandos: tarefas, web: !dev && existsSync(web) ? web : null });

ciclo();
try {
  await app.listen({ host: '127.0.0.1', port: PORTAS.servidor });
} catch (erro) {
  const ocupada = (erro as NodeJS.ErrnoException).code === 'EADDRINUSE';
  console.error(ocupada ? `A porta ${PORTAS.servidor} já está em uso. Feche a outra Firma, ou o programa que a ocupa, e tente de novo.` : `Não consegui abrir a porta ${PORTAS.servidor}.`);
  process.exit(1);
}
setInterval(ciclo, CICLO_MS);
nuvem?.ligar();
noAr = true;
console.log('Firma no ar. Ctrl+C encerra.');
anunciar();
console.log(nuvem ? 'Os agentes da nuvem também aparecem aqui.' : 'Para ver também os agentes da nuvem, rode "npm run nuvem".');
if (projetos.length === 0) console.log('Para dar tarefas pela tela, liste seus projetos em ~/.firma/projetos.json.');
if (recusados > 0) console.log(`Em ~/.firma/projetos.json, ${recusados === 1 ? '1 item ficou' : `${recusados} itens ficaram`} de fora: cada um precisa de id, nome e o caminho de uma pasta que existe.`);

/** Nada que o escritório criou sobrevive a ele. */
let saindoDesde = 0;
async function sair(): Promise<void> {
  if (saindoDesde > 0) {
    // O npm repete o sinal do terminal na mesma hora; só um segundo Ctrl+C de verdade apressa.
    if (Date.now() - saindoDesde > 1000) tarefas.apressar();
    return;
  }
  saindoDesde = Date.now();
  nuvem?.desligar();
  const { paradas, teimosas } = await tarefas.encerrar();
  console.log(`Firma encerrada. ${paradas === 0 ? 'Nenhuma tarefa estava rodando.' : paradas === 1 ? 'Parei 1 tarefa que estava rodando.' : `Parei ${paradas} tarefas que estavam rodando.`}`);
  if (teimosas > 0) console.log(`${teimosas === 1 ? '1 tarefa não obedeceu' : `${teimosas} tarefas não obedeceram`} e continua no computador: procure por "claude -p" no Monitor de Atividade.`);
  await app.close();
  process.exit(0);
}
// Terminal fechado: escrever nele falharia e derrubaria o servidor antes de parar as tarefas.
process.stdout.on('error', () => {});
for (const sinal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(sinal, () => void sair());
