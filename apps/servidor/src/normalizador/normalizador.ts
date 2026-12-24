/**
 * O que o Claude Code grava em disco -> eventos do contrato.
 * Puro: não lê arquivo nem relógio. Quem lê é o leitor (../leitor/).
 *
 * Três barreiras, sempre por lista de PERMITIDOS:
 *   1. sinaisDaLinha(): da linha da transcrição só saem os campos listados. Pedido, resposta e resultado morrem aqui.
 *   2. limparTexto / limparCaminho / limparShell: cada valor é limpo antes de virar evento.
 *   3. lerEvento() do contrato: o que ainda tiver cara de segredo ou de caminho absoluto não passa.
 */
import { classificar, COMANDO_LONGO_MS, ESCRITORIO, idAgente, lerEvento, VERSAO_CONTRATO } from '@firma/contrato';
import type { DadosEstado, Detalhe, EventoEscritorio, Leitura, MotivoSaida, Origem, Papel, Pedido } from '@firma/contrato';

type Objeto = Record<string, unknown>;
const obj = (v: unknown): Objeto => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Objeto) : {});
const str = (v: unknown, max = 4000): string | null => (typeof v === 'string' && v.length > 0 ? v.slice(0, max) : null);
const lerJson = (t: string): Objeto => { try { return obj(JSON.parse(t)); } catch { return {}; } };
const lista = (t: string) => new Set(t.split(' '));

// ---------------------------------------------------------------- barreira 2: limpeza de valores

/** Controle, direção de texto e invisíveis: servem para disfarçar nome e frase. */
const INVISIVEL = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]+/gu;
const PREFIXO_DE_SEGREDO = /(^|[^A-Za-z0-9])([spr]k[-_](?=[\w-]*\d)[\w-]{12,}|gh[pousr]_\w{8,}|github_pat_\w+|glpat-[\w-]{8,}|xox[a-z]-[\w-]+|xapp-[\w-]+|A[KS]IA[0-9A-Z]{8,}|AIza[\w-]{20,}|ya29\.[\w-]+|eyJ[\w-]{6,}|(npm|hf|whsec)_(?=\w*\d)\w{16,}|SG\.[\w-]{10,}|-----BEGIN)/;
const PALAVRA_SENSIVEL = /^(senhas?|password|passwd|pwd|secrets?|segredos?|tokens?|api[-_]?keys?|chaves?|credencia(l|is)|credentials?|bearer|basic|authorization|pin|cvv|otp|cpf|cnpj)$/i;
const LIGACAO = /^([:=]|->|=>|é|eh|is|are|igual|vale)$/i;

/** Trecho sem cara de palavra: chave, hash longo, base64, número comprido. */
export function pareceSegredo(trecho: string): boolean {
  if (PREFIXO_DE_SEGREDO.test(trecho)) return true;
  for (const corrida of trecho.match(/[A-Za-z0-9]+/g) ?? []) {
    if (/^\d{9,}$/.test(corrida)) return true;
    if (corrida.length < 8) continue;
    if ((corrida.match(/[A-Za-z](?=\d)|\d(?=[A-Za-z])/g)?.length ?? 0) >= 3) return true;
    if (/^[0-9a-f]{16,}$/i.test(corrida) && /\d/.test(corrida)) return true;
    // Palavras coladas (SecurityConfig) têm pedaços longos; base64 tem pedaços de 1 ou 2 letras.
    const pedacos = corrida.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g) ?? [corrida];
    if (corrida.length >= 16 && corrida.length / pedacos.length < 3) return true;
    if (pedacos.some((p) => p.length > 28)) return true;
  }
  return false;
}

/** Título escrito por modelo ou pessoa. Palavra comum passa; o que não parece palavra vira "…". */
export function limparTexto(texto: unknown, max = 60): string {
  const palavras = String(texto ?? '').slice(0, 600).normalize('NFC').replace(INVISIVEL, ' ').split(/\s+/).filter(Boolean);
  const saida: string[] = [];
  const ocultar = () => { if (saida.at(-1) !== '…') saida.push('…'); };
  let esconder = false, alerta = 0;
  for (const palavra of palavras) {
    const miolo = palavra.replace(/^[^\p{L}\p{N}/~@#$-]+|[^\p{L}\p{N}/]+$/gu, '');
    const sensivel = PALAVRA_SENSIVEL.test(miolo), ligacao = LIGACAO.test(palavra);
    if (esconder && !ligacao) { ocultar(); esconder = sensivel; continue; }
    // "senha: x", "a senha do banco é x", "Bearer x": o valor some. "Tela de senha" continua inteira.
    if (sensivel) alerta = 5;
    if (alerta > 0 && (ligacao || (sensivel && /[:=]$/.test(palavra)) || /^(bearer|basic)$/i.test(miolo))) esconder = true;
    alerta--;
    const absoluto = /^(~|\/(Users|home|root|private|etc|var|tmp|opt|Volumes|mnt)(\/|$))/.test(miolo) || /^[A-Za-z]:\\/.test(miolo);
    const arroba = miolo.includes('@') && !/^@[a-z0-9-]+\/[a-z0-9.-]+$/i.test(miolo);
    const numero = miolo.replace(/\D/g, '').length >= 9 && !/^\d{4}-\d\d-\d\d/.test(miolo);
    if (/:\/\/|^www\./i.test(miolo) || absoluto || arroba || numero || /\S=\S/.test(miolo) || pareceSegredo(miolo)) ocultar();
    else saida.push(palavra);
  }
  const t = saida.join(' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

const PASTA_PROTEGIDA = /^\.(ssh|aws|gnupg|kube|docker|azure|gcloud|password-store)$/i;
const PASTA_DE_SEGREDO = /^(secrets?|segredos?|credentials?|private|certs?)$/i;
const NOME_PROTEGIDO = /^(\.env.*|\.netrc|\.npmrc|\.pypirc|\.pgpass|\.htpasswd|\.git-credentials|\.vault-token|id_(rsa|dsa|ecdsa|ed25519).*|.*\.(pem|key|p12|pfx|jks|keystore|kdbx|ovpn|tfvars|tfstate|asc|gpg)|service[-_]?account.*\.json)$/i;
const PALAVRA_NO_NOME = /secret|segredo|credential|credencia|password|passwd|senha|token/i;
/** Código, estilo e texto citam "token" e "password" no nome sem guardar nenhum. Arquivo de dados, não. */
const ARQUIVO_DE_CODIGO = /\.(tsx?|jsx?|mjs|cjs|vue|svelte|astro|css|scss|less|html?|mdx?|java|kts?|groovy|scala|py|rb|php|go|rs|cs|fs|c|h|cc|cpp|hpp|swift|sql|graphql|proto|sh|bash|zsh|ps1|dart|exs?|lua|tf)$/i;

function nomeProtegido(partes: string[]): boolean {
  const nome = partes.at(-1) ?? '';
  if (partes.some((p) => PASTA_PROTEGIDA.test(p)) || NOME_PROTEGIDO.test(nome)) return true;
  return !ARQUIVO_DE_CODIGO.test(nome) && (PALAVRA_NO_NOME.test(nome) || partes.slice(0, -1).some((p) => PASTA_DE_SEGREDO.test(p)));
}

/** Caminho relativo à raiz do projeto, ou um código (#protegido, #fora). `raiz` é a pasta em que a sessão abriu. */
export function limparCaminho(caminho: unknown, raiz: string): string | null {
  const bruto = str(caminho, 2000)?.normalize('NFC').replace(INVISIVEL, '');
  if (!bruto) return null;
  if (bruto.startsWith('~') || /^[A-Za-z]:\\/.test(bruto)) return nomeProtegido(bruto.split(/[\\/]/)) ? '#protegido' : '#fora';
  const resolver = (p: string) => p.split('/').reduce<string[]>((r, s) => (s === '' || s === '.' ? r : s === '..' ? r.slice(0, -1) : [...r, s]), []);
  // NFC dos dois lados: no Mac, "Aviões" pode vir decomposto em um e composto no outro.
  const base = resolver(raiz.normalize('NFC')), partes = resolver(bruto.startsWith('/') ? bruto : `${raiz}/${bruto}`);
  const dentro = base.length > 0 && partes.length > base.length && base.every((s, i) => partes[i] === s);
  if (nomeProtegido(dentro ? partes.slice(base.length) : partes)) return '#protegido';
  if (!dentro) return '#fora';
  const rel = partes.slice(base.length);
  const limpas = (rel[0] === '.claude' && rel[1] === 'worktrees' && rel.length > 3 ? rel.slice(3) : rel).map((s) => {
    const ext = /(\.[A-Za-z0-9]{1,8}){1,2}$/.exec(s)?.[0] ?? '';
    return pareceSegredo(s.slice(0, s.length - ext.length)) || s.length > 90 ? `…${ext}` : s;
  });
  // O fim do caminho é o que identifica o arquivo: corta do começo.
  let t = limpas.join('/');
  while (t.length > 100 && limpas.length > 1) { limpas.shift(); t = `…/${limpas.join('/')}`; }
  return t;
}

const PROGRAMAS = lista('npm npx pnpm yarn bun bunx node deno tsx git gh glab mvn mvnw gradle gradlew java javac docker docker-compose podman kubectl python python3 pip pip3 uv poetry pytest ruff mypy tsc vitest jest eslint prettier playwright cypress vite next go cargo rustc make cmake ctest dotnet php composer phpunit ruby bundle rspec rails swift xcodebuild ls cat head tail wc sort uniq cut tr diff tree du df stat file find grep rg ag sed awk jq yq curl wget cp mv rm mkdir touch chmod ln tar zip unzip ssh scp rsync psql mysql sqlite3 redis-cli terraform aws gcloud az vercel netlify ffmpeg blender bash sh zsh open which ps lsof');
/** Preparam o terreno: só aparecem se forem o comando inteiro. */
const SILENCIOSOS = lista('cd source . export unset set shopt echo printf true false : sleep pwd test [ [[ wait trap alias read kill pkill exit return pushd popd clear date');
/** Embrulham outro comando: pula-se o embrulho e suas opções. */
const EMBRULHOS = lista('sudo env time timeout gtimeout nohup nice command builtin exec stdbuf caffeinate xargs then else elif do if while until ! {');
const TESTA = lista('test tests t build verify check compile typecheck type-check tipos lint e2e unit integration coverage verificar vet ctest package clippy');
const SUBCOMANDOS = lista('run exec dlx install ci add commit push pull fetch clone status diff log show branch checkout switch restore merge rebase stash tag worktree clean compose up down ps logs pr issue release workflow api view list create format dev start preview outdated audit fmt mod tidy get apply plan init migrate generate deploy');
const FERRAMENTAS_DE_TESTE = lista('pytest vitest jest tsc eslint playwright cypress phpunit rspec ctest mypy ruff mocha ava karma biome');
/** Programas em que o subcomando pode ser teste ou build. Em "git checkout test", "test" é nome de branch. */
const CONSTROEM = /^(mvnw?|gradlew?|make|cmake|cargo|go|dotnet|npm|pnpm|yarn|bun|rails|xcodebuild|swift|composer|docker|deno)$/;
const COM_VALOR = /^(-w|-C|-F|-f|-p|-pl|-n|-k|-s|--workspace|--filter|--prefix|--dir|--cwd|--project|--config|--file|--package)$/;

/** Marca um trecho calculado na hora, $(...) ou crase: a palavra deixa de ser conhecida. */
const CALCULADO = '\u0000';

/** Separa a linha em comandos, respeitando aspas, comentário e heredoc. Nada daqui sai sem passar pelas listas. */
function separar(entrada: string): { palavras: string[]; cano: boolean }[] {
  const saida: { palavras: string[]; cano: boolean }[] = [];
  let linha = entrada, palavras: string[] = [], atual = '', tem = false, aspas = '', cano = false;
  const fecharPalavra = () => { if (tem) palavras.push(atual); atual = ''; tem = false; };
  const fechar = (proximoCano: boolean) => { fecharPalavra(); if (palavras.length) saida.push({ palavras, cano }); palavras = []; cano = proximoCano; };
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i]!, prox = linha[i + 1];
    if (aspas) { if (c === aspas) aspas = ''; else if (c === '\\' && aspas === '"') atual += linha[++i] ?? ''; else atual += c; continue; }
    if (c === '"' || c === "'") { aspas = c; tem = true; continue; }
    if (c === '\\') { if (prox !== '\n') { atual += prox ?? ''; tem = true; } i++; continue; }
    if (c === '#' && !tem) { while (i < linha.length && linha[i] !== '\n') i++; fechar(false); continue; }
    const doc = c === '<' && prox === '<' ? /^<<-?\s*(["']?)([\w.-]+)\1/.exec(linha.slice(i, i + 80)) : null;
    if (doc) {
      // Joga fora o corpo do heredoc: é conteúdo de arquivo.
      const resto = linha.slice(i + doc[0].length), quebra = resto.indexOf('\n'), corpo = quebra < 0 ? '' : resto.slice(quebra);
      const fim = new RegExp(`\\n[\\t ]*${doc[2]!.replace(/\./g, '\\.')}(?=\\n|$)`).exec(corpo);
      linha = `${linha.slice(0, i)} ${quebra < 0 ? resto : resto.slice(0, quebra)}\n${fim ? corpo.slice(fim.index + fim[0].length) : ''}`;
      i--; continue;
    }
    if (c === '$' && prox === '(') { let n = 0, j = i + 1; do { if (linha[j] === '(') n++; else if (linha[j] === ')') n--; j++; } while (n > 0 && j < linha.length); i = j - 1; atual += CALCULADO; tem = true; continue; }
    if (c === '`') { const f = linha.indexOf('`', i + 1); i = f < 0 ? linha.length : f; atual += CALCULADO; tem = true; continue; }
    if (c === '|') { const ou = prox === '|'; if (ou || prox === '&') i++; fechar(!ou); continue; }
    if (c === '&' && prox !== '>' && linha[i - 1] !== '>') { if (prox === '&') i++; fechar(false); continue; }
    if (c === ';' || c === '\n' || c === '(' || c === ')') { fechar(false); continue; }
    if (/\s/.test(c)) { fecharPalavra(); continue; }
    atual += c; tem = true;
  }
  fechar(false);
  return saida;
}

const REDIRECIONA = /^\d*(>>?|<|&>)$/;
/** Só programa, subcomando e script conhecidos. Argumento nunca sai: pode ter segredo. */
export function limparShell(comando: unknown, nivel = 0): { alvo: string; teste: boolean } {
  let melhor = { alvo: '#comando', teste: false, peso: -1 };
  for (const { palavras, cano } of separar(str(comando, 8000) ?? '')) {
    const r = avaliar(palavras.filter((p, i) => !/^\d*(>>?|<|&>)/.test(p) && !REDIRECIONA.test(palavras[i - 1] ?? '')), nivel);
    // Em cano (a | b) conta o primeiro; em sequência (a && b), o último de mesmo peso.
    if (r.peso > melhor.peso || (r.peso === melhor.peso && !cano)) melhor = r;
  }
  return { alvo: melhor.alvo, teste: melhor.teste };
}

function avaliar(palavras: string[], nivel: number): { alvo: string; teste: boolean; peso: number } {
  const p = [...palavras];
  while (p.length > 0 && (/^\w+\+?=/.test(p[0]!) || EMBRULHOS.has(p[0]!))) {
    const embrulho = p.shift()!;
    if (embrulho.includes('=')) continue;
    while (p[0]?.startsWith('-')) if (/^-[kunIPnL]$/.test(p.shift()!)) p.shift();
    if (embrulho.endsWith('timeout')) p.shift();
  }
  const programa = (p[0] ?? '').split('/').at(-1)!.toLowerCase(), args = p.slice(1);
  if (/^(ba|z)?sh$/.test(programa) && nivel < 2) {
    const i = args.findIndex((a) => /^-\w*c$/.test(a));
    if (i >= 0) { const r = limparShell(args[i + 1], nivel + 1); return { ...r, peso: r.teste ? 4 : 2 }; }
  }
  if (SILENCIOSOS.has(programa)) return { alvo: /^[a-z]+$/.test(programa) ? programa : '#comando', teste: false, peso: 0 };
  if (!PROGRAMAS.has(programa)) return { alvo: '#comando', teste: false, peso: 1 };

  const soltos: string[] = [];
  for (let i = 0; i < args.length; i++) { if (COM_VALOR.test(args[i]!)) i++; else if (!args[i]!.startsWith('-')) soltos.push(args[i]!); }
  const [a, b] = soltos;
  const conhecido = (s: string | undefined): s is string => s !== undefined && /^[a-z][a-z0-9:-]*$/.test(s) && s.split(':').every((x) => TESTA.has(x) || SUBCOMANDOS.has(x));
  const testa = (s: string) => s.split(':').some((x) => TESTA.has(x));
  const resposta = (nome: string, teste: boolean) => ({ alvo: nome, teste, peso: teste ? 4 : nome.includes(' ') ? 3 : 2 });

  // npx vitest, npm exec tsc, python -m pytest, uv run pytest
  const m = args.indexOf('-m');
  const embutida = /^python3?$/.test(programa) && m >= 0 ? args[m + 1] : /^(npx|bunx)$/.test(programa) ? a : /^(exec|dlx)$/.test(a ?? '') || (/^(uv|poetry|bundle)$/.test(programa) && a === 'run') ? b : undefined;
  if (embutida && (FERRAMENTAS_DE_TESTE.has(embutida) || PROGRAMAS.has(embutida))) return resposta(`${programa} ${embutida}`, FERRAMENTAS_DE_TESTE.has(embutida));
  if (FERRAMENTAS_DE_TESTE.has(programa)) return resposta(programa, true);
  if (/^(npm|pnpm|yarn|bun)$/.test(programa) && a === 'run' && conhecido(b)) return resposta(`${programa} run ${b}`, testa(b));
  if (/^(node|deno|tsx|python3?|ruby|php|(ba|z)?sh)$/.test(programa)) {
    if (args.includes('--test')) return resposta(`${programa} --test`, true);
    const arq = a?.split('/').at(-1) ?? '';
    if (ARQUIVO_DE_CODIGO.test(arq) && /^[\w.-]{1,40}$/.test(arq) && !pareceSegredo(arq)) return resposta(`${programa} ${arq}`, /(^|[._-])(test|tests|spec|prova)([._-]|$)/i.test(arq));
  }
  // mvn clean package: vale o alvo que testa ou compila.
  const alvo = CONSTROEM.test(programa) ? (soltos.find((s) => conhecido(s) && testa(s)) ?? a) : a;
  return conhecido(alvo) ? resposta(`${programa} ${alvo}`, CONSTROEM.test(programa) && testa(alvo)) : resposta(programa, false);
}

// ---------------------------------------------------------------- barreira 1: linha da transcrição -> sinais

/** O máximo que se sabe de uma linha. Não existe campo para pedido, resposta, resultado nem mensagem de erro. */
export type Sinal =
  | { s: 'pedido' }
  | { s: 'titulo'; titulo: string }
  | { s: 'ferramenta'; id: string; nome: string; caminho: string | null; comando: string | null; descricao: string | null; tipo: string; fundo: boolean }
  | { s: 'resultado'; id: string; erro: boolean; recusado: boolean; agente: string | null; assincrono: boolean; fundo: string | null }
  | { s: 'texto_final' }
  | { s: 'modelo'; modelo: string }
  | { s: 'modo'; plano: boolean }
  | { s: 'fim_do_turno'; detalhe: Detalhe }
  | { s: 'terminou'; tarefa: string; falhou: boolean };

const ID = /^[\w-]{1,64}$/, ID_DE_FORA = /^[\w-]{1,80}$/;
const AVISO = '<task-notification>';
const lerAviso = (t: string): Sinal[] => {
  const tarefa = /<task-id>([\w-]{1,64})<\/task-id>/.exec(t)?.[1], situacao = /<status>(\w+)<\/status>/.exec(t)?.[1];
  return tarefa && situacao ? [{ s: 'terminou', tarefa, falhou: situacao !== 'completed' }] : [];
};
const chamada = (id: unknown, nome: unknown, entrada: unknown): Sinal => {
  const e = obj(entrada);
  return { s: 'ferramenta', id: String(id).slice(0, 80), nome: String(nome).slice(0, 120), caminho: str(e.file_path) ?? str(e.notebook_path), comando: str(e.command, 8000), descricao: str(e.description, 600), tipo: str(e.subagent_type, 80) ?? 'general-purpose', fundo: e.run_in_background === true };
};
const retorno = (id: unknown, erro: boolean, recusado: boolean, r: Objeto): Sinal => ({
  s: 'resultado', id: String(id).slice(0, 80), erro, recusado, agente: str(r.agentId, 64), assincrono: r.isAsync === true || r.status === 'async_launched', fundo: str(r.backgroundTaskId, 64),
});

/** "claude-haiku-4-5-20251001" -> "haiku 4.5". Fora desse formato, não se sabe. */
const lerModelo = (v: unknown): Sinal[] => {
  const m = /^claude-([a-z]{3,12})-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(String(v));
  return m ? [{ s: 'modelo', modelo: `${m[1]} ${m[2]}${m[3] ? `.${m[3]}` : ''}` }] : [];
};
const bloqueio = (erro: unknown): Detalhe => (/rate_limit|billing|overage|quota/.test(String(erro)) ? 'limite' : /auth|oauth|api_key|login/.test(String(erro)) ? 'login' : 'falha_api');

export function sinaisDaLinha(d: Objeto): Sinal[] {
  const msg = obj(d.message), blocos = Array.isArray(msg.content) ? msg.content.map(obj) : [];
  switch (d.type) {
    case 'ai-title': return str(d.aiTitle) ? [{ s: 'titulo', titulo: str(d.aiTitle)! }] : [];
    case 'custom-title': return str(d.customTitle) ? [{ s: 'titulo', titulo: str(d.customTitle)! }] : [];
    // Só o Claude Code escreve estas linhas e o campo `origin`. O mesmo texto colado num pedido ou num arquivo não derruba ninguém.
    case 'queue-operation': return d.operation === 'enqueue' && typeof d.content === 'string' && d.content.startsWith(AVISO) ? lerAviso(d.content) : [];
    case 'permission-mode': return [{ s: 'modo', plano: d.permissionMode === 'plan' }];
    case 'system': return d.subtype === 'turn_duration' ? [{ s: 'fim_do_turno', detalhe: 'terminou' }] : [];
    case 'assistant': {
      if (d.isApiErrorMessage === true) return [{ s: 'fim_do_turno', detalhe: bloqueio(d.error) }];
      const usos = blocos.filter((b) => b.type === 'tool_use' && typeof b.id === 'string' && typeof b.name === 'string');
      return [...lerModelo(msg.model), ...(usos.length > 0 ? usos.map((b) => chamada(b.id, b.name, b.input)) : msg.stop_reason === 'end_turn' ? [{ s: 'texto_final' } as const] : [])];
    }
    case 'user': {
      if (obj(d.origin).kind === 'task-notification') return [...(typeof msg.content === 'string' ? lerAviso(msg.content) : []), { s: 'pedido' }];
      const resultados = blocos.filter((b) => b.type === 'tool_result' && typeof b.tool_use_id === 'string');
      if (resultados.length > 0) return resultados.map((b) => retorno(b.tool_use_id, b.is_error === true, d.toolUseResult === 'User rejected tool use', obj(d.toolUseResult)));
      const texto = typeof msg.content === 'string' ? msg.content : String(blocos.find((b) => b.type === 'text')?.text ?? '');
      return d.isMeta === true || /^(\[Request interrupted by user|<command-name>|<local-command)/.test(texto) ? [] : [{ s: 'pedido' }];
    }
    default: return [];
  }
}

/** Barreira 1 da nuvem: o que um gancho conta -> os mesmos sinais. */
export function sinaisDoGancho(p: Objeto): Sinal[] {
  switch (p.hook_event_name) {
    case 'UserPromptSubmit': return [...(typeof p.prompt === 'string' && p.prompt.startsWith(AVISO) ? lerAviso(p.prompt) : []), { s: 'pedido' }];
    case 'PreToolUse': return typeof p.tool_name === 'string' ? [chamada(p.tool_use_id, p.tool_name, p.tool_input)] : [];
    case 'PostToolUse': case 'PostToolUseFailure': return [retorno(p.tool_use_id, p.hook_event_name === 'PostToolUseFailure', p.is_interrupt === true, obj(p.tool_response))];
    case 'SubagentStop': return typeof p.agent_id === 'string' ? [{ s: 'terminou', tarefa: p.agent_id, falhou: false }] : [];
    case 'Stop': return [{ s: 'fim_do_turno', detalhe: 'terminou' }];
    case 'StopFailure': return [{ s: 'fim_do_turno', detalhe: bloqueio(p.error) }];
    default: return [];
  }
}

// ---------------------------------------------------------------- sessão -> eventos

interface Aberta { nome: string; descricao: string | null; /** Só de chamada de equipe. */ tipo: string; dados: DadosEstado; desde: number; longa: boolean }
interface Vivo {
  agentId: string | null; presente: boolean; saiuEm: number; titulo: string | null; tipo: string; toolUseId: string | null; paiId: string | null;
  turno: boolean; plano: boolean; abertas: Map<string, Aberta>; fundo: Map<string, string | null>; erro: string | null; detalhe: Detalhe; modelo: string | null;
  vistoEm: number; ultimaMs: number; semFim: number; respondidoEm: number; ultimo: string; departamento: string;
}
interface Sessao {
  id: string; raiz: string; projeto: string; fechadaEm: number; entregue: boolean;
  situacao: 'busy' | 'idle' | 'waiting' | 'shell' | null; motivo: Pedido['motivo']; desde: number; quemPediu: { a: Vivo; id: string; certo: boolean } | null; respondidoEm: number; principal: Vivo; subs: Map<string, Vivo>;
}

/** A linha mais lenta da leitura real levou 476 ms do relógio dela até o disco. Passou disto, quem pediu já está na mesa. */
export const ESPERA_SEM_DONO_MS = 600;

/** Sem linha nova por mais que isto, e sem registro que diga a situação, a tela para de afirmar o que o agente faz. */
export const SILENCIO_MS = 300_000;

const DE_BUSCA = lista('Grep Glob LS'), DE_ESCRITA = lista('Edit MultiEdit Write NotebookEdit'), DE_WEB = lista('WebFetch WebSearch'), DE_EQUIPE = lista('Agent Task');
/** Arrumação interna do agente: não é uma ação que valha mostrar. */
const INTERNAS = lista('TodoWrite TodoRead TaskCreate TaskUpdate TaskList TaskGet ToolSearch EnterPlanMode AskUserQuestion ExitPlanMode');
const PERGUNTAS = lista('AskUserQuestion ExitPlanMode');

/** Comando e equipe levam muitos minutos sem escrever nada. As outras ferramentas respondem em segundos. */
const demora = (f: Aberta) => f.dados.ferramenta === 'Bash' || DE_EQUIPE.has(f.nome);

function daFerramenta(nome: string, caminho: string | null, comando: string | null, raiz: string): DadosEstado {
  const d = (estado: DadosEstado['estado'], ferramenta: string | null, alvo: string | null): DadosEstado => ({ estado, ferramenta, alvo, detalhe: null });
  if (nome === 'Read') return d('lendo', nome, limparCaminho(caminho, raiz));
  if (DE_BUSCA.has(nome)) return d('lendo', nome, '#busca');
  if (DE_ESCRITA.has(nome)) return d('digitando', nome, limparCaminho(caminho, raiz));
  if (nome === 'Bash' || nome === 'PowerShell') { const s = limparShell(comando); return d(s.teste ? 'testando' : 'executando', 'Bash', s.alvo); }
  if (DE_WEB.has(nome)) return d('pesquisando', nome, '#internet');
  if (DE_EQUIPE.has(nome)) return d('delegando', 'Agent', null);
  if (INTERNAS.has(nome)) return d('pensando', null, null);
  // Conversa real entre agentes: mostra que houve, nunca o que foi dito.
  if (nome === 'SendMessage') return d('usando', nome, null);
  const servidor = /^mcp__([A-Za-z][A-Za-z0-9_-]{0,30}?)__/.exec(nome)?.[1];
  return d('usando', nome.startsWith('mcp__') ? 'MCP' : 'outra', servidor && !pareceSegredo(servidor) ? servidor : null);
}

export function criarNormalizador(opcoes: { origemDaSessao?: (sessaoId: string) => Origem } = {}) {
  let seq = 0, saida: EventoEscritorio[] = [];
  const sessoes = new Map<string, Sessao>();
  const colher = () => { const r = saida; saida = []; return r; };

  const chave = (s: Sessao, a: Vivo) => idAgente(s.id, a.agentId);
  const todos = (s: Sessao) => [s.principal, ...s.subs.values()];
  const novo = (agentId: string | null, em: number): Vivo => ({ agentId, presente: false, saiuEm: 0, titulo: null, tipo: agentId ? 'subagente' : 'principal', toolUseId: null, paiId: null, turno: agentId !== null, plano: false, abertas: new Map(), fundo: new Map(), erro: null, detalhe: 'terminou', modelo: null, vistoEm: em, ultimaMs: em, semFim: 0, respondidoEm: 0, ultimo: '', departamento: '' });
  const sub = (s: Sessao, agentId: string, em: number): Vivo => { const a = s.subs.get(agentId) ?? novo(agentId, em); s.subs.set(agentId, a); return a; };
  const abrir = (id: string, cwd: string, em: number): Sessao => {
    const nome = limparTexto(cwd.replace(/\/\.claude\/worktrees\/.*$/, '').split('/').filter(Boolean).at(-1), 50);
    const s: Sessao = { id, raiz: cwd, projeto: nome === '' || nome === '…' ? 'projeto' : nome, fechadaEm: 0, entregue: false, situacao: null, motivo: 'outro', desde: em, quemPediu: null, respondidoEm: 0, principal: novo(null, em), subs: new Map() };
    sessoes.set(id, s);
    return s;
  };

  const emitir = (s: Sessao, a: Vivo, tipo: EventoEscritorio['tipo'], dados: Objeto, em: number) => {
    const ev = { v: VERSAO_CONTRATO, seq: seq + 1, em: new Date(em).toISOString(), sessaoId: s.id, agenteId: chave(s, a), tipo, dados };
    // Barreira 3. Reprovado? Vai sem o texto livre. Reprovado de novo? Não vai.
    const limpo = lerEvento(ev) ?? lerEvento({ ...ev, dados: { ...dados, ...('alvo' in dados ? { alvo: null } : {}), ...('titulo' in dados ? { titulo: null } : {}) } });
    if (limpo) { seq++; saida.push(limpo); }
  };
  const papel = (a: Vivo) => (a.agentId === null ? 'principal' : 'subagente') as Papel;
  /** Subagente espera a descrição (chega em até 100 ms) para já sentar no departamento certo. Passou 1 s, entra sem nome. */
  const entrar = (s: Sessao, a: Vivo, em: number) => {
    if (a.presente || (a.agentId !== null && a.titulo === null && em - a.vistoEm < 1000)) return;
    a.presente = true; a.ultimo = '';
    const tipoAgente = limparTexto(a.tipo, 40) || 'subagente', lugar = classificar({ papel: papel(a), tipoAgente, titulo: a.titulo });
    a.departamento = lugar.departamento;
    const chefe = a.agentId ? todos(s).find((x) => x !== a && a.toolUseId !== null && x.abertas.has(a.toolUseId)) : undefined;
    a.paiId = a.agentId ? chave(s, chefe ?? s.principal) : null;
    emitir(s, a, 'agente.entrou', { papel: papel(a), origem: opcoes.origemDaSessao?.(s.id) ?? 'observado', paiId: a.paiId, tipoAgente, projeto: s.projeto, titulo: a.titulo, ...lugar }, Math.min(em, a.vistoEm));
    if (a.modelo) emitir(s, a, 'agente.ficha', { titulo: null, modelo: a.modelo, departamento: null, cargo: null }, em);
  };
  const sair = (s: Sessao, a: Vivo, motivo: MotivoSaida, em: number) => {
    if (!a.presente) return;
    a.presente = false; a.saiuEm = em; a.turno = false; a.abertas.clear(); a.fundo.clear();
    emitir(s, a, 'agente.saiu', { motivo }, em);
  };
  const nomear = (s: Sessao, a: Vivo, texto: string | null, em: number) => {
    const titulo = limparTexto(texto);
    if (titulo === '' || titulo === '…' || titulo === a.titulo) return;
    a.titulo = titulo;
    if (!a.presente) { if (a.saiuEm === 0) entrar(s, a, em); return; }
    const lugar = classificar({ papel: papel(a), tipoAgente: limparTexto(a.tipo, 40), titulo }), muda = lugar.departamento !== a.departamento;
    a.departamento = lugar.departamento;
    emitir(s, a, 'agente.ficha', { titulo, modelo: null, departamento: muda ? lugar.departamento : null, cargo: muda ? lugar.cargo : null }, em);
  };

  /**
   * De quem é o pedido: a ferramenta ainda aberta mais perto da hora em que a sessão parou para esperar.
   * Espera 400 ms antes de apontar: a linha de quem pediu pode ser lida depois da de um vizinho.
   * Sem ninguém por perto, aponta o melhor palpite em 600 ms e segue conferindo até ter certeza.
   */
  const acharQuemPediu = (s: Sessao, em: number): Sessao['quemPediu'] => {
    const atual = s.quemPediu;
    const aberta = atual !== null && atual.a.abertas.has(atual.id);
    if (aberta && atual.certo) return atual;
    if (atual !== null && atual.id !== '' && !aberta) s.respondidoEm = em;
    // Respondeu e a sessão ainda espera: ou o registro está atrasado, ou há outro pedido na fila.
    const fila = s.respondidoEm > s.desde, espera = em - Math.max(s.desde, s.respondidoEm);
    if (espera < 400) return null;
    // Diálogo é aberto pelo usuário no terminal: nenhuma ferramenta pediu nada.
    if (s.motivo === 'dialogo') return { a: s.principal, id: '', certo: false };
    // Quem pediu abriu a ferramenta antes de a sessão parar (300 ms de folga se não houver outra). Só a fila foge disso.
    const abertas = todos(s).filter((a) => a.presente).flatMap((a) => [...a.abertas].filter(([, f]) => !DE_EQUIPE.has(f.nome)).map(([id, f]) => ({ a, id, depois: f.desde - s.desde, dif: Math.abs(f.desde - s.desde) }))).sort((x, y) => x.dif - y.dif);
    const perto = fila ? abertas[0] : (abertas.find((f) => f.depois <= 0) ?? abertas.find((f) => f.depois <= 300));
    if (perto && (fila || (perto.depois <= 0 && perto.dif <= 1500))) return { a: perto.a, id: perto.id, certo: true };
    if (espera < ESPERA_SEM_DONO_MS) return null;
    return perto ? { a: perto.a, id: perto.id, certo: false } : { a: s.principal, id: '', certo: false };
  };

  /** O gancho não diz de qual chamada o subagente nasceu. Só há nome certo se uma única chamada do tipo dele ainda espera dono. */
  const batizar = (s: Sessao, a: Vivo, em: number) => {
    const comDono = new Set([...s.subs.values()].map((x) => x.toolUseId));
    const livres = todos(s).flatMap((x) => [...x.abertas]).filter(([id, f]) => DE_EQUIPE.has(f.nome) && !comDono.has(id) && f.tipo === a.tipo);
    const semDono = [...s.subs.values()].filter((x) => x !== a && x.toolUseId === null && x.saiuEm === 0 && x.tipo === a.tipo);
    if (livres.length !== 1 || semDono.length > 0) return;
    a.toolUseId = livres[0]![0]; nomear(s, a, livres[0]![1].descricao, em);
  };

  /** null = não mudou nada que valha contar. */
  const derivar = (s: Sessao, a: Vivo, em: number): { dados: DadosEstado; desde: number } | null => {
    const d = (estado: DadosEstado['estado'], ferramenta: string | null = null, alvo: string | null = null, detalhe: Detalhe | null = null) => ({ dados: { estado, ferramenta, alvo, detalhe }, desde: Math.min(em, Math.max(a.ultimaMs, a.agentId === null && s.situacao !== null ? s.desde : 0)) });
    const registro = a.agentId === null ? s.situacao : null;
    const parado = registro === 'idle' || registro === 'shell';
    const abertas = parado ? [] : [...a.abertas.values()], calado = em - a.ultimaMs > SILENCIO_MS;
    // Depois de 5 min sem linha, só continua valendo a ferramenta que demora de verdade. Com o registro dizendo "ocupado", vale também a de duração desconhecida (MCP).
    const f = calado ? abertas.findLast((x) => demora(x) || (registro !== null && x.dados.estado === 'usando')) : abertas.at(-1);
    // Acabou de ser respondido: o desfecho (rodou ou foi negado) está na próxima linha.
    if (f && em - a.respondidoEm < 500) return null;
    // Chamada em segundo plano volta em milissegundos: só é espera pela equipe se continuar aberta.
    if (f && !(DE_EQUIPE.has(f.nome) && em - f.desde < 500)) return { dados: f.longa && em - f.desde >= COMANDO_LONGO_MS ? { ...f.dados, estado: 'esperando' } : f.dados, desde: f.desde };
    // O registro fala da principal. Subagente com ferramenta parada não tem quem responda por ele.
    if (a.turno && !parado && calado && (s.situacao === null || (a.agentId !== null && abertas.length > 0))) return d('sem_sinal');
    if (a.turno && !parado) return a.erro !== null ? d('erro', a.erro) : d('pensando', null, null, a.plano ? 'planejando' : null);
    if (a.detalhe === 'limite' || a.detalhe === 'login' || a.detalhe === 'falha_api') return d('bloqueado', null, null, a.detalhe);
    if (a.fundo.size > 0 || registro === 'shell') return d('esperando', 'Bash', [...a.fundo.values()].at(-1) ?? '#comando');
    if (todos(s).some((x) => x !== a && x.presente && x.paiId === chave(s, a))) return d('delegando');
    // Subagente que terminou não fica "disponível": sai em seguida.
    if (a.agentId !== null) return null;
    return registro === 'busy' ? d('pensando') : d('ocioso', null, null, a.detalhe);
  };

  const avaliarSessao = (s: Sessao, em: number) => {
    if (s.entregue) return;
    // Sessão livre não tem equipe: quem sobrou terminou sem avisar.
    if ((s.situacao === 'idle' || s.situacao === 'shell') && em - s.desde > 2000) for (const a of s.subs.values()) sair(s, a, 'terminou', em);
    for (const a of s.subs.values()) if (!a.presente && a.saiuEm === 0) entrar(s, a, em);
    // Turno que acaba sem linha de fim foi cortado com Esc.
    const p = s.principal;
    if (p.semFim > 0 && em - p.semFim > 1500) { p.semFim = 0; if (!p.turno && p.detalhe === 'terminou') p.detalhe = 'interrompido'; }
    s.quemPediu = s.situacao === 'waiting' ? acharQuemPediu(s, em) : null;
    for (const a of todos(s)) {
      if (!a.presente) continue;
      if (s.quemPediu?.a === a) {
        const f = a.abertas.get(s.quemPediu.id);
        const pedido = { motivo: f && PERGUNTAS.has(f.nome) ? 'pergunta' : s.motivo, ferramenta: f?.dados.ferramenta ?? null, alvo: f?.dados.alvo ?? null, respondivel: false };
        const marca = `pediu ${s.desde} ${JSON.stringify(pedido)}`;
        if (a.ultimo !== marca) { a.ultimo = marca; emitir(s, a, 'agente.pediu', { pedidoId: `${chave(s, a)}:${s.desde}`, ...pedido }, s.desde); }
        continue;
      }
      const r = derivar(s, a, em), marca = JSON.stringify(r?.dados);
      if (r && a.ultimo !== marca) { a.ultimo = marca; emitir(s, a, 'agente.estado', { ...r.dados }, r.desde); }
    }
  };

  const aplicar = (s: Sessao, a: Vivo, sinal: Sinal, em: number) => {
    if (!a.presente && a.saiuEm > 0) {
      // Escrita antes da saída é atraso; pedido ou ferramenta depois dela é retomada.
      if (em <= a.saiuEm || (sinal.s !== 'pedido' && sinal.s !== 'ferramenta')) return;
      a.turno = true;
    }
    entrar(s, a, em);
    a.ultimaMs = Math.max(a.ultimaMs, em);
    a.respondidoEm = 0;
    if (sinal.s !== 'titulo' && sinal.s !== 'terminou' && sinal.s !== 'modo') a.semFim = 0;
    switch (sinal.s) {
      case 'pedido': a.turno = true; a.erro = null; a.detalhe = 'terminou'; return;
      case 'titulo': nomear(s, a, sinal.titulo, em); return;
      case 'modo': a.plano = sinal.plano; return;
      case 'modelo': if (a.modelo !== sinal.modelo) { a.modelo = sinal.modelo; if (a.presente) emitir(s, a, 'agente.ficha', { titulo: null, modelo: sinal.modelo, departamento: null, cargo: null }, em); } return;
      case 'ferramenta': {
        a.turno = true; a.erro = null; a.detalhe = 'terminou';
        const dados = daFerramenta(sinal.nome, sinal.caminho, sinal.comando, s.raiz);
        a.abertas.set(sinal.id, { nome: sinal.nome, descricao: sinal.descricao, tipo: sinal.tipo, dados, desde: em, longa: dados.ferramenta === 'Bash' && !sinal.fundo });
        return;
      }
      case 'resultado': {
        const f = a.abertas.get(sinal.id);
        const filho = [...s.subs.values()].find((x) => x.agentId === sinal.agente || x.toolUseId === sinal.id);
        // Elo exato: o resultado traz o id do agente; a chamada traz a descrição.
        if (sinal.agente && ID.test(sinal.agente) && f?.descricao) { const x = filho ?? sub(s, sinal.agente, em); x.toolUseId ??= sinal.id; if (x.titulo === null) nomear(s, x, f.descricao, em); }
        if (filho && !sinal.assincrono) sair(s, filho, sinal.erro ? 'falhou' : 'terminou', em);
        a.abertas.delete(sinal.id);
        if (sinal.fundo) a.fundo.set(sinal.fundo, f?.dados.alvo ?? null);
        if (sinal.recusado && a.agentId === null) { a.turno = false; a.detalhe = 'interrompido'; }
        else a.erro = sinal.erro ? (f?.dados.ferramenta ?? 'outra') : null;
        return;
      }
      // Sem registro que diga "livre" (claude -p, talvez editor), a resposta final é o fim do turno.
      case 'texto_final': if (a.agentId !== null || s.situacao === null) { a.turno = false; a.abertas.clear(); } return;
      case 'fim_do_turno':
        // Recusa e bloqueio já disseram por que parou: a linha de fim que vem depois não apaga isso.
        if (a.turno || sinal.detalhe !== 'terminou') a.detalhe = sinal.detalhe;
        a.turno = false; a.abertas.clear(); return;
      case 'terminou': {
        const x = s.subs.get(sinal.tarefa);
        if (x) sair(s, x, sinal.falhou ? 'falhou' : 'terminou', em);
        for (const y of todos(s)) y.fundo.delete(sinal.tarefa);
      }
    }
  };

  return {
    /** Conteúdo de ~/.claude/sessions/<pid>.json. Só o registro abre sessão: linha atrasada nunca ressuscita ninguém. */
    registro(texto: string, em: number): EventoEscritorio[] {
      const r = lerJson(texto), id = str(r.sessionId, 64), cwd = str(r.cwd, 1000);
      if (!id || !ID.test(id) || !cwd?.startsWith('/')) return [];
      const s = sessoes.get(id) ?? abrir(id, cwd, em), p = s.principal;
      entrar(s, p, em);
      const situacao = ['busy', 'idle', 'waiting', 'shell'].includes(String(r.status)) ? (r.status as Sessao['situacao']) : null;
      const desde = typeof r.statusUpdatedAt === 'number' && r.statusUpdatedAt > 0 ? r.statusUpdatedAt : em;
      if (situacao === 'waiting' && desde !== s.desde) { s.quemPediu = null; s.motivo = /permission|sandbox/.test(String(r.waitingFor)) ? 'permissao' : r.waitingFor === 'input needed' ? 'pergunta' : r.waitingFor === 'dialog open' ? 'dialogo' : 'outro'; }
      // Esc não deixa linha na transcrição: quem conta que o turno acabou é o registro.
      if (situacao === 'idle' && s.situacao !== 'idle') { if (p.turno && s.situacao !== null) p.semFim = desde; p.turno = false; p.abertas.clear(); p.fundo.clear(); }
      if (situacao !== 'waiting' && s.quemPediu) s.quemPediu.a.respondidoEm = desde;
      s.situacao = situacao; s.desde = desde;
      avaliarSessao(s, Math.max(em, desde));
      return colher();
    },
    /** Uma linha de transcrição. agentId null = a do principal. A hora é a da linha; `em` só vale se ela não tiver. */
    linha(sessaoId: string, agentId: string | null, texto: string, em: number): EventoEscritorio[] {
      const s = sessoes.get(sessaoId);
      if (!s || s.fechadaEm > 0 || (agentId !== null && !ID.test(agentId))) return [];
      const d = lerJson(texto), hora = Date.parse(String(d.timestamp)) || em, sinais = sinaisDaLinha(d);
      for (const sinal of sinais) aplicar(s, agentId === null ? s.principal : sub(s, agentId, hora), sinal, hora);
      if (sinais.length > 0) avaliarSessao(s, hora);
      return colher();
    },
    /** subagents/agent-<id>.meta.json: descrição e elo exato com a chamada que o criou. */
    meta(sessaoId: string, agentId: string, texto: string, em: number): EventoEscritorio[] {
      const s = sessoes.get(sessaoId);
      if (!s || s.fechadaEm > 0 || !ID.test(agentId)) return [];
      const m = lerJson(texto), a = sub(s, agentId, em);
      if (a.saiuEm > 0) return [];
      a.tipo = str(m.agentType, 80) ?? a.tipo;
      a.toolUseId ??= str(m.toolUseId, 80);
      nomear(s, a, str(m.description, 600), em);
      entrar(s, a, em);
      avaliarSessao(s, em);
      return colher();
    },
    /** Tarefa criada pelo escritório: chame ao dar spawn, antes de o registro existir. O título sai do texto, já limpo. */
    lancou(sessaoId: string, cwd: string, texto: string, em: number): EventoEscritorio[] {
      if (!ID.test(sessaoId) || sessoes.has(sessaoId)) return [];
      const s = abrir(sessaoId, cwd, em);
      s.principal.turno = true; s.principal.titulo = limparTexto(texto) || null;
      entrar(s, s.principal, em); avaliarSessao(s, em);
      return colher();
    },
    /** O processo da tarefa terminou. O agente fica na mesa; para ele sair, chame fechou() quando o usuário fechar ou em 10 min. */
    entregou(sessaoId: string, custoUsd: number | null, certo: boolean, em: number): EventoEscritorio[] {
      const s = sessoes.get(sessaoId);
      if (!s || s.entregue) return [];
      for (const a of s.subs.values()) sair(s, a, 'terminou', em);
      if (custoUsd !== null) emitir(s, s.principal, 'agente.gasto', { custoUsd }, em);
      emitir(s, s.principal, 'agente.estado', { estado: certo ? 'ocioso' : 'erro', ferramenta: null, alvo: null, detalhe: certo ? 'resposta_pronta' : null }, em);
      s.entregue = true;
      return colher();
    },
    /** O registro sumiu ou o processo morreu: todos saem. Em tarefa lançada, registro sumido não chama isto: chama entregou(). */
    fechou(sessaoId: string, em: number, motivo: MotivoSaida = 'fechou'): EventoEscritorio[] {
      const s = sessoes.get(sessaoId);
      if (!s) return [];
      for (const a of todos(s).reverse()) sair(s, a, motivo, em);
      sessoes.delete(sessaoId);
      return colher();
    },
    /**
     * Na nuvem não há disco para ler: quem conta é o gancho do plugin, um aviso por passo.
     * Limite conhecido: negar um pedido ou apertar Esc não gera aviso. A mão só baixa no próximo passo.
     */
    gancho(p: Objeto, em: number): EventoEscritorio[] {
      const id = str(p.session_id, 80), cwd = str(p.cwd, 1000), agentId = str(p.agent_id, 64), nome = p.hook_event_name;
      if (!id || !ID_DE_FORA.test(id) || (agentId !== null && !ID.test(agentId))) return [];
      let s = sessoes.get(id);
      const abre = nome === 'SessionStart' || nome === 'UserPromptSubmit';
      if (s && s.fechadaEm > 0 && !(abre && em > s.fechadaEm)) return [];
      if (nome === 'SessionEnd') { if (!s) return []; for (const a of todos(s).reverse()) sair(s, a, 'fechou', em); s.fechadaEm = em; return colher(); }
      if (!s || s.fechadaEm > 0) { if (!cwd) return []; s = abrir(id, cwd, em); }
      entrar(s, s.principal, em);
      const a = agentId === null ? s.principal : sub(s, agentId, em);
      if (agentId !== null && a.tipo === 'subagente') a.tipo = str(p.agent_type, 80) ?? a.tipo;
      if (nome === 'SubagentStart') { a.turno = true; batizar(s, a, em); entrar(s, a, em); }
      if (nome === 'PermissionRequest') { s.situacao = 'waiting'; s.motivo = 'permissao'; s.desde = em; s.quemPediu = { a, id: [...a.abertas.keys()].at(-1) ?? '', certo: true }; }
      else if (s.quemPediu?.a === a) { s.situacao = null; s.quemPediu = null; }
      if (Array.isArray(p.background_tasks)) for (const t of p.background_tasks.map(obj)) { const x = s.subs.get(String(t.id)); if (x) nomear(s, x, str(t.description, 600), em); }
      for (const sinal of sinaisDoGancho(p)) aplicar(s, sinal.s === 'terminou' ? s.principal : a, sinal, em);
      avaliarSessao(s, em);
      return colher();
    },
    /** Eventos que já vieram prontos da nuvem. Passam por aqui porque o seq tem um dono só. */
    repassar(eventos: EventoEscritorio[]): EventoEscritorio[] {
      return eventos.map((ev) => ({ ...ev, seq: ++seq }));
    },
    /** A fonte da situação mudou. Passa por aqui porque o seq tem um dono só. */
    leitura(leitura: Leitura, em: number): EventoEscritorio[] {
      return [{ v: VERSAO_CONTRATO, seq: ++seq, em: new Date(em).toISOString(), sessaoId: ESCRITORIO, agenteId: ESCRITORIO, tipo: 'escritorio.leitura', dados: { leitura } }];
    },
    /** Chame 1 vez por segundo: comando longo, pedido sem dono e silêncio dependem do tempo. */
    relogio(em: number): EventoEscritorio[] {
      for (const s of sessoes.values()) if (s.fechadaEm === 0) avaliarSessao(s, em);
      return colher();
    },
  };
}
