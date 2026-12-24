/** Provas do normalizador contra a leitura real do disco (Claude Code 2.1.222, conteúdo trocado por canários). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APARENCIA, duracao, estadoInicial, frase, lerEvento, nomeDe, podeParar, reduzir, VERSAO_CONTRATO } from '@firma/contrato';
import type { EstadoEscritorio, EventoEscritorio } from '@firma/contrato';
import { describe, it } from 'vitest';
import { criarNormalizador, ESPERA_SEM_DONO_MS, limparCaminho, limparShell, limparTexto } from '../src/normalizador/normalizador.ts';

const ler = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const aplicar = (e: EstadoEscritorio, evs: EventoEscritorio[]) => evs.reduce(reduzir, e);
const J = JSON.stringify;
/** Chave de mentira em dois pedaços: por extenso, a proteção do GitHub contra segredos barraria o envio. */
const chave = (a: string, b: string) => a + b;

// ------------------------------------------------------------ 1. leitura real do disco (Claude Code 2.1.222, conteúdo trocado por canários)
interface Leitura { caso: number; epoca: number; fonte: string; sessaoId: string; agentId?: string; bruto: object }
const leituras = ler('../../../packages/contrato/fitas/leituras-reais.jsonl') as Leitura[];
function assistir(caso: number, ver: (e: EstadoEscritorio, l: Leitura, evs: EventoEscritorio[]) => void): EstadoEscritorio {
  const n = criarNormalizador(), ls = leituras.filter((l) => l.caso === caso);
  let e = estadoInicial('ao_vivo'), t = ls[0]!.epoca;
  for (const l of ls) {
    const evs: EventoEscritorio[] = [];
    while (t + 500 < l.epoca) { const r = n.relogio(t += 500); if (r.length > 0) { e = aplicar(e, r); ver(e, l, r); } }
    evs.push(...(l.fonte === 'registro' ? n.registro(J(l.bruto), l.epoca) : l.fonte === 'meta' ? n.meta(l.sessaoId, l.agentId!, J(l.bruto), l.epoca) : l.fonte === 'fechou' ? n.fechou(l.sessaoId, l.epoca) : n.linha(l.sessaoId, l.agentId ?? null, J(l.bruto), l.epoca)));
    e = aplicar(e, evs);
    ver(e, l, evs);
  }
  return e;
}
const descricoes = new Map(leituras.filter((l) => l.fonte === 'meta').map((l) => [`${l.sessaoId}:${l.agentId}`, (l.bruto as { description: string }).description]));

it('leitura real: nenhum conteúdo de conversa, arquivo ou comando sai', () => {
  let vistos = 0;
  for (const caso of [1, 2]) assistir(caso, (_, __, evs) => evs.forEach((ev) => { vistos++; assert.doesNotMatch(J(ev), /PRIVADO|abacate|\/Users\/|--token|\.output/); assert.deepEqual(lerEvento(ev), ev); }));
  assert(vistos > 60);
});
it('leitura real: 9 subagentes iguais, cada um com a própria descrição', () => {
  const nomes = new Map<string, string>();
  assistir(1, (e) => Object.values(e.agentes).forEach((a) => { if (a.papel === 'subagente' && a.titulo) nomes.set(a.id, a.titulo); }));
  assert.equal(nomes.size, 9);
  assert.deepEqual([...nomes].filter(([id, t]) => descricoes.get(id) !== t), []);
});
it('leitura real: a mão levantada é de quem pediu, uma só, e desce quando ele nega', () => {
  const maos = new Set<string>();
  const fim = assistir(1, (e) => { const m = Object.values(e.agentes).filter((a) => a.estado === 'aguardando'); assert(m.length <= 1); m.forEach((a) => maos.add(`${nomeDe(a, 'pt')}: ${frase(a, 'pt')}`)); });
  assert.deepEqual([...maos], ['Publicar no GitHub: Quer rodar git push']);
  assert.equal(Object.keys(fim.agentes).length, 0);
  assert.equal(fim.saidas.length, 9);
});
it('leitura real: chefe com equipe trabalhando nunca aparece disponível', () => {
  assistir(1, (e) => { const chefe = Object.values(e.agentes).find((a) => a.papel === 'principal'); if (chefe && Object.keys(e.agentes).length > 1) assert.notEqual(chefe.estado, 'ocioso'); });
});
it('leitura real: comando deixado rodando e Esc', () => {
  const historia: string[] = [];
  assistir(2, (e) => Object.values(e.agentes).forEach((a) => { const f = frase(a, 'pt'); if (historia.at(-1) !== f) historia.push(f); }));
  assert(historia.includes('Esperando sleep'), J(historia));
  assert.equal(historia.at(-1), 'Interrompido por você');
});

// ------------------------------------------------------------ 2. valores limpos
const RAIZ = '/Users/dev/projetos/exemplo';
it('caminho comum aparece inteiro', () => {
  for (const f of ['src/main/java/com/exemplo/product/config/SecurityConfig.java', 'apps/servidor/src/normalizador/normalizador-antigo.ts', 'src/components/checkout/payment/CreditCardForm.tsx', 'src/pages/home/index.tsx', 'db/V20240101120000__criar_usuarios.sql', 'src/main/resources/application.yml']) assert.equal(limparCaminho(`${RAIZ}/${f}`, RAIZ), f);
  assert.equal(limparCaminho('/Users/dev/Avio\u0303es/src/a.ts', '/Users/dev/Avi\u00f5es'), 'src/a.ts', 'acento decomposto do macOS');
  assert.equal(limparCaminho(`${RAIZ}/.claude/worktrees/agent-1/src/a.ts`, RAIZ), 'src/a.ts');
});
it('código com "token" ou "password" no nome não é segredo', () => {
  for (const f of ['src/styles/tokens.css', 'src/components/PasswordField.tsx', 'src/lib/tokenizer.ts', 'src/auth/SecretService.java', 'docs/password-reset.md']) assert.equal(limparCaminho(`${RAIZ}/${f}`, RAIZ), f);
});
it('arquivo que guarda segredo não aparece', () => {
  for (const f of ['.env', '.env.local', 'config/secrets.yml', 'token.json', 'senhas.txt', 'certs/site.pem', '.ssh/config', '.aws/credentials', 'infra/prod.tfvars', 'google-credentials.json', 'secrets/prod.yml', 'service-account-prod.json', '.npmrc', 'id_ed25519']) assert.equal(limparCaminho(`${RAIZ}/${f}`, RAIZ), '#protegido', f);
  assert.equal(limparCaminho('~/.ssh/id_rsa', RAIZ), '#protegido');
});
it('caminho fora do projeto não aparece, nem disfarçado', () => {
  for (const f of ['/Users/dev/outro/x.ts', `${RAIZ}/../outro/x.ts`, `${RAIZ}-secreto/x.ts`, '../x.ts', '~/Documentos/x.docx', '/etc/hosts', RAIZ, 'C:\\Users\\x\\a.ts']) assert.equal(limparCaminho(f, RAIZ), '#fora', f);
  assert.equal(limparCaminho(`${RAIZ}/exp/${chave('sk_', 'live_4eC39HqLyjWDarjtT1zdp7dc')}/log.txt`, RAIZ), 'exp/…/log.txt');
  assert.equal(limparCaminho(`${RAIZ}/src/\u202Egnp.exe`, RAIZ), 'src/gnp.exe', 'texto invertido');
});
it('comando composto mostra o que importa e reconhece teste', () => {
  const casos: [string, string, boolean][] = [
    ['npm test', 'npm test', true], ['cd /p/app && npm test', 'npm test', true], ['cd web && npm run build 2>&1 | tail -20', 'npm run build', true],
    ['source .venv/bin/activate && pytest -q', 'pytest', true], ['(cd api; mvn -q verify)', 'mvn verify', true], ['timeout 60 npx vitest run', 'npx vitest', true],
    ['git add -A && git commit -m "arruma test"', 'git commit', false], ['git checkout test', 'git checkout', false], ['echo oi; rm -rf dist', 'rm', false], ['bash scripts/deploy.sh', 'bash deploy.sh', false],
    ['API_KEY="abc def" npm test -- --token=xyz', 'npm test', true], ['bash -lc "cd x && npm run test:e2e"', 'npm run test:e2e', true], ['./mvnw clean package -DskipTests', 'mvnw package', true], ['pnpm --filter web test', 'pnpm test', true],
    ['python3 -m pytest tests', 'python3 pytest', true], ['node prova-rotas.ts', 'node prova-rotas.ts', true], ['node --test', 'node --test', true], ['npm ls | grep three', 'npm', false], ['# npm test\nls', 'ls', false],
    ["cat > a.sh <<'EOF'\nnpm test\nEOF", 'cat', false], ['for f in *; do npx tsc --noEmit; done', 'npx tsc', true], ['if ! npm run lint; then exit 1; fi', 'npm run lint', true],
  ];
  for (const [c, alvo, teste] of casos) assert.deepEqual(limparShell(c), { alvo, teste }, c);
});
it('argumento de comando nunca sai', () => {
  for (const c of ['curl -H "Authorization: Bearer PRIV" https://x/PRIV', 'mysql -pPRIV PRIV', '/opt/PRIV.sh PRIV', 'npm run PRIV', 'git push https://u:PRIV@x', 'node -e "PRIV"', 'node PRIV$(cat PRIV).js', 'PRIV=PRIV PRIV', "python3 - <<E\nPRIV\nE", 'npx PRIV', 'docker login -u PRIV', 'git PRIV', '`PRIV`', 'sudo -u PRIV PRIV', "bash -c 'PRIV'"]) assert.doesNotMatch(limparShell(c).alvo, /PRIV/i, c);
});
it('título: descrições reais passam sem mudar', () => {
  for (const t of ['Tech Spec', 'CI/CD', 'Test-Driven Development', 'Revisor: melhorar plano e qualidade', 'Comparar 24 rotas', 'Ler notas.txt e responder primeira palavra', 'Tela de senha com PasswordField', 'Validar token JWT', 'Corrigir T-21 e US-05 da v1.1', 'Atualizar @firma/web para 19.3.1', 'Criar GET /api/saude']) assert.equal(limparTexto(t), t);
});
it('título: segredo colado some', () => {
  const S = ['hunter2', chave('ghp', '_abcdefgh12345678'), chave('AIz', 'aSyD-9tSrke72PouQMnMX-a7eZSW0jkFMBWY'), chave('sk_', 'live_4eC39HqLyjWDarjtT1zdp7dc'), chave('glp', 'at-abc123DEF456ghi789'), chave('hf_', 'AbCdEf1234567890abcdefGH'), 'dXNlcjpwYXNzd29yZDEyMw', 'maria@exemplo.com', '123.456.789-09', '51999998888', 'postgres://u:p4ss@db/x', '/Users/maria/contrato.pdf', chave('xap', 'p-1-A02B-123-abc'), chave('eyJ', 'hbGciOiJIUzI1NiJ9.eyJzdWIi.abc')];
  const frases = (s: string) => s === 'hunter2' ? [`minha senha é ${s}`, `password: ${s}`, `a senha do banco é ${s}`, `DB_PASSWORD=${s}`, `Authorization: Bearer ${s}`, `token = ${s} agora`] : [`usa ${s} aqui`, `(${s})`, `"${s}",`];
  for (const s of S) for (const f of frases(s)) assert(!limparTexto(f, 200).includes(s), `${f} -> ${limparTexto(f, 200)}`);
  assert.doesNotMatch(limparTexto('oi\u202Eotxet\u200B\u0007 fim'), /[\u202E\u200B\u0007]/);
});

// ------------------------------------------------------------ 3. sessão: ordem, atraso e disfarce
const CLI = '11111111-2222-4333-8444-555555555555';
const abrir = (n: ReturnType<typeof criarNormalizador>, status: string, em: number, id = CLI) => n.registro(J({ pid: 1, sessionId: id, cwd: RAIZ, status, statusUpdatedAt: em }), em);
const linhaDe = (o: object, em: number) => J({ ...o, timestamp: new Date(em).toISOString() });
const usa = (id: string, name: string, input: object) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }], stop_reason: 'tool_use' } });
const T = Date.parse('2026-01-05T12:00:00Z');

it('18 subagentes iguais, início fora de ordem: nenhum nome trocado, nem por um instante', () => {
  const n = criarNormalizador(); let e = aplicar(estadoInicial('ao_vivo'), abrir(n, 'busy', T));
  const nomes = Array.from({ length: 18 }, (_, i) => `Tarefa numero ${i}`);
  e = aplicar(e, nomes.flatMap((d, i) => n.linha(CLI, null, linhaDe(usa(`t${i}`, 'Agent', { description: d, subagent_type: 'general-purpose' }), T + i), T + i)));
  for (const i of [2, 0, 1, 3, 5, 4, 7, 6, 17, 8, 16, 9, 15, 10, 14, 11, 13, 12]) {
    e = aplicar(e, n.linha(CLI, `id${i}`, linhaDe({ type: 'user', message: { role: 'user', content: 'x' } }, T + 50 + i), T + 50 + i)); // a linha chega antes da descrição
    e = aplicar(e, n.meta(CLI, `id${i}`, J({ agentType: 'general-purpose', description: nomes[i], toolUseId: `t${i}` }), T + 90 + i));
    for (const a of Object.values(e.agentes)) if (a.papel === 'subagente') assert(a.titulo === null || a.titulo === nomes[Number(a.id.split('id')[1])], `${a.id} virou ${a.titulo}`);
  }
  assert.equal(Object.values(e.agentes).filter((a) => a.papel === 'subagente' && a.titulo !== null && a.mesa !== null).length, 18);
});
it('sem descrição, o nome é o papel, não "general-purpose 7"', () => {
  const n = criarNormalizador(); let e = aplicar(estadoInicial('ao_vivo'), abrir(n, 'busy', T));
  e = aplicar(e, [...n.linha(CLI, 'x1', linhaDe({ type: 'user', message: { role: 'user', content: 'x' } }, T + 1), T + 1), ...n.relogio(T + 2000)]);
  const a = e.agentes[`${CLI}:x1`]!;
  assert.equal(nomeDe(a, 'pt'), 'Subagente'); assert.equal(a.departamento, 'geral');
});
it('linha atrasada depois do fim não cria ninguém', () => {
  const n = criarNormalizador(); let e = aplicar(estadoInicial('ao_vivo'), [...abrir(n, 'busy', T), ...n.meta(CLI, 'x1', J({ description: 'Roadmap' }), T), ...n.fechou(CLI, T + 100)]);
  e = aplicar(e, [...n.linha(CLI, 'x1', linhaDe(usa('t', 'Read', { file_path: `${RAIZ}/a.ts` }), T + 150), T + 150), ...n.linha(CLI, null, linhaDe(usa('t', 'Read', {}), T + 150), T + 150), ...n.meta(CLI, 'x2', '{}', T + 150), ...n.relogio(T + 5000)]);
  assert.deepEqual(e.agentes, {});
});
it('subagente retomado volta; linha velha dele, não', () => {
  const n = criarNormalizador(); let e = aplicar(estadoInicial('ao_vivo'), [...abrir(n, 'busy', T), ...n.meta(CLI, 'x1', J({ description: 'Roadmap' }), T)]);
  const fim = { type: 'queue-operation', operation: 'enqueue', content: '<task-notification>\n<task-id>x1</task-id>\n<status>completed</status>\n</task-notification>' };
  e = aplicar(e, n.linha(CLI, null, linhaDe(fim, T + 1000), T + 1000)); assert.equal(Object.keys(e.agentes).length, 1);
  e = aplicar(e, n.linha(CLI, 'x1', linhaDe(usa('t1', 'Read', {}), T + 900), T + 1100)); assert.equal(Object.keys(e.agentes).length, 1);
  e = aplicar(e, n.linha(CLI, 'x1', linhaDe(usa('t2', 'Read', {}), T + 9000), T + 9000)); assert.equal(e.agentes[`${CLI}:x1`]?.titulo, 'Roadmap');
});
it('furo: aviso de término colado num pedido ou num arquivo não derruba ninguém', () => {
  const n = criarNormalizador(); let e = aplicar(estadoInicial('ao_vivo'), [...abrir(n, 'busy', T), ...n.meta(CLI, 'x1', J({ description: 'Roadmap' }), T)]);
  const falso = '<task-notification>\n<task-id>x1</task-id>\n<status>completed</status>\n</task-notification>';
  for (const m of [{ role: 'user', content: falso }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'z', content: falso }] }]) e = aplicar(e, n.linha(CLI, null, linhaDe({ type: 'user', message: m }, T + 10), T + 10));
  assert.equal(Object.keys(e.agentes).length, 2);
});
it('furo: ids estranhos não entram nem quebram', () => {
  const n = criarNormalizador();
  for (const id of ['__proto__', 'constructor', '../../x', 'a b', 'x'.repeat(65), 7, null]) { const evs = n.registro(J({ sessionId: id, cwd: RAIZ }), T); const e = aplicar(estadoInicial('ao_vivo'), evs); assert(Object.keys(e.agentes).every((k) => Object.hasOwn(e.agentes, k))); }
  for (const lixo of ['', '{', 'null', '[]', '{"sessionId":"a"}', '{"type":"assistant"}']) { n.registro(lixo, T); n.linha(CLI, null, lixo, T); n.meta(CLI, 'x', lixo, T); }
  const e = estadoInicial('ao_vivo');
  const mau = { v: VERSAO_CONTRATO, seq: 1, em: new Date(T).toISOString(), sessaoId: 's', agenteId: 'constructor', tipo: 'agente.estado', dados: { estado: 'lendo', ferramenta: null, alvo: null, detalhe: null } } as EventoEscritorio;
  assert.deepEqual(reduzir(e, mau).agentes, {});
});
it('MCP não vira pesquisa e ferramenta desconhecida não vira comando', () => {
  const n = criarNormalizador(); let e = aplicar(estadoInicial('ao_vivo'), abrir(n, 'busy', T));
  const agora = (nome: string, t: number) => { e = aplicar(e, n.linha(CLI, null, linhaDe(usa(`t${t}`, nome, { command: 'PRIV' }), T + t), T + t)); return e.agentes[CLI]!; };
  assert.equal(frase(agora('mcp__figma__get_screenshot', 1), 'pt'), 'Usando figma');
  const a = agora('Cliente_Secreto_Ltda', 2); assert.equal(a.estado, 'usando'); assert.equal(a.ferramenta, 'outra'); assert.equal(a.alvo, null);
});
it('comando longo vira espera depois de 10 s, com a hora do começo', () => {
  const n = criarNormalizador(); let e = aplicar(estadoInicial('ao_vivo'), [...abrir(n, 'busy', T), ...n.linha(CLI, null, linhaDe(usa('b', 'Bash', { command: 'npm run build' }), T), T)]);
  assert.equal(e.agentes[CLI]?.estado, 'testando');
  e = aplicar(e, n.relogio(T + 11_000)); assert.equal(e.agentes[CLI]?.estado, 'esperando');
  assert.equal(duracao(e.agentes[CLI]!.estadoDesde, T + 125_000), '2 min');
  assert.equal(e.agentes[CLI]?.batidas.filter((b) => b.alvo === 'npm run build').length, 1);
});
describe('sem notícia: 5 min sem linha nova', () => {
  const MIN = 60_000, HORA = 60 * MIN;
  /** Estado da sessão depois de abrir uma ferramenta e passar um tempo calada. `situacao` null = o registro não diz nada, como em claude -p. */
  const calada = (nome: string, entrada: object, situacao: string | null, ms: number, agente: string | null = null) => {
    const n = criarNormalizador(), registro = situacao ? { status: situacao, statusUpdatedAt: T } : {};
    let e = aplicar(estadoInicial('ao_vivo'), n.registro(J({ sessionId: CLI, cwd: RAIZ, ...registro }), T));
    if (agente) e = aplicar(e, n.meta(CLI, agente, J({ description: 'Roadmap' }), T));
    e = aplicar(e, n.linha(CLI, agente, linhaDe(usa('x', nome, entrada), T), T));
    return aplicar(e, n.relogio(T + ms)).agentes[agente ? `${CLI}:${agente}` : CLI]!;
  };
  it('leitura, edição, pesquisa e MCP que não voltam viram "Sem notícia", com a luz apagada', () => {
    for (const [nome, entrada] of [['Read', { file_path: `${RAIZ}/a.ts` }], ['Grep', {}], ['Edit', { file_path: `${RAIZ}/a.ts` }], ['WebFetch', {}], ['mcp__figma__get_screenshot', {}]] as const) {
      assert.notEqual(calada(nome, entrada, null, 5 * MIN - 1000).estado, 'sem_sinal', `${nome} antes de 5 min`);
      const a = calada(nome, entrada, null, 5 * MIN + 1000); assert.equal(frase(a, 'pt'), 'Sem notícia', nome); assert.equal(APARENCIA[a.estado].luz, 'apagada');
      assert.equal(calada(nome, entrada, null, HORA).estado, 'sem_sinal', `${nome} após 1 h`);
    }
  });
  it('comando e equipe demoram de verdade: continuam, com a duração contada do começo', () => {
    const b = calada('Bash', { command: 'npm run build' }, null, HORA); assert.equal(b.estado, 'esperando'); assert.equal(duracao(b.estadoDesde, T + HORA), '1 h 00');
    assert.equal(calada('Agent', { description: 'Roadmap' }, null, HORA).estado, 'delegando');
  });
  it('registro que diz "ocupado" segura a luz, mas não a leitura parada', () => {
    assert.equal(calada('Read', {}, 'busy', 5 * MIN - 1000).estado, 'lendo');
    assert.equal(calada('Read', {}, 'busy', HORA).estado, 'pensando');
    assert.equal(calada('mcp__figma__get_screenshot', {}, 'busy', HORA).estado, 'usando');
  });
  it('o registro só fala da principal: subagente com leitura parada fica sem notícia', () => {
    assert.equal(calada('Read', {}, 'busy', HORA, 'x1').estado, 'sem_sinal');
    assert.equal(calada('Bash', { command: 'npm test' }, 'busy', HORA, 'x1').estado, 'esperando');
  });
  it('linha nova traz a pessoa de volta', () => {
    const n = criarNormalizador(); let e = aplicar(estadoInicial('ao_vivo'), n.registro(J({ sessionId: CLI, cwd: RAIZ }), T));
    e = aplicar(e, [...n.linha(CLI, null, linhaDe(usa('x', 'Read', {}), T), T), ...n.relogio(T + HORA)]); assert.equal(e.agentes[CLI]?.estado, 'sem_sinal');
    e = aplicar(e, n.linha(CLI, null, linhaDe(usa('y', 'Edit', { file_path: `${RAIZ}/a.ts` }), T + HORA + 1), T + HORA + 1)); assert.equal(frase(e.agentes[CLI]!, 'pt'), 'Escrevendo a.ts');
  });
});
it('tarefa lançada: título limpo, resposta pronta na mesa, sai só quando fecham', () => {
  const n = criarNormalizador({ origemDaSessao: () => 'lancado' }); let e = aplicar(estadoInicial('ao_vivo'), n.lancou(CLI, RAIZ, 'Liste os testes de DB_PASSWORD=PRIV', T));
  assert.equal(e.agentes[CLI]?.titulo, 'Liste os testes de …'); assert(podeParar(e.agentes[CLI]!));
  e = aplicar(e, [...n.registro(J({ sessionId: CLI, cwd: RAIZ }), T + 500), ...n.linha(CLI, null, linhaDe(usa('r', 'Read', { file_path: `${RAIZ}/src/a.ts` }), T + 900), T + 900)]); assert.equal(e.agentes[CLI]?.alvo, 'src/a.ts');
  e = aplicar(e, [...n.entregou(CLI, 0.09, true, T + 5000), ...n.relogio(T + 400_000)]); assert.equal(frase(e.agentes[CLI]!, 'pt'), 'Resposta pronta'); assert.equal(e.agentes[CLI]?.custoUsd, 0.09);
  assert.deepEqual(aplicar(e, n.fechou(CLI, T + 500_000, 'parado')).agentes, {});
});
it('limite de uso aparece como bloqueio, e planejamento como planejamento', () => {
  const n = criarNormalizador(); let e = aplicar(estadoInicial('ao_vivo'), abrir(n, 'busy', T));
  e = aplicar(e, [...n.linha(CLI, null, J({ type: 'permission-mode', permissionMode: 'plan' }), T + 1), ...n.linha(CLI, null, linhaDe({ type: 'user', message: { role: 'user', content: 'x' } }, T + 1), T + 1)]);
  assert.equal(frase(e.agentes[CLI]!, 'pt'), 'Planejando');
  e = aplicar(e, [...n.linha(CLI, null, linhaDe({ type: 'assistant', isApiErrorMessage: true, error: 'rate_limit', message: { content: [] } }, T + 2), T + 2), ...abrir(n, 'idle', T + 3), ...n.linha(CLI, null, linhaDe({ type: 'system', subtype: 'turn_duration' }, T + 4), T + 4), ...n.relogio(T + 4000)]);
  assert.equal(frase(e.agentes[CLI]!, 'pt'), 'Parado: limite de uso atingido');
});
it('conversa entre agentes aparece sem o conteúdo', () => {
  const n = criarNormalizador(); const e = aplicar(estadoInicial('ao_vivo'), [...abrir(n, 'busy', T), ...n.linha(CLI, null, linhaDe(usa('m', 'SendMessage', { to: 'PRIV', message: 'PRIV' }), T + 1), T + 1)]);
  assert.equal(frase(e.agentes[CLI]!, 'pt'), 'Falando com outro agente'); assert.doesNotMatch(J(e), /PRIV/);
});

it.todo('v1.1, nuvem: hooks reais e 18 agentes em segundo plano pela mesma máquina');

// ------------------------------------------------------------ 4. mão levantada em até 1 s
/** Quem está de mão levantada, e quantos ms depois do pedido, com o leitor passando a cada 300 ms. */
function quandoLevanta(n: ReturnType<typeof criarNormalizador>, e: EstadoEscritorio, pediuEm: number): { id: string; atraso: number } | null {
  for (let t = pediuEm + 299; t < pediuEm + 3000; t += 300) {
    e = aplicar(e, [...abrir(n, 'waiting', pediuEm), ...n.relogio(t)]);
    const mao = Object.values(e.agentes).find((a) => a.estado === 'aguardando');
    if (mao) return { id: mao.id, atraso: t - pediuEm };
  }
  return null;
}
const comEquipe = (n: ReturnType<typeof criarNormalizador>) => aplicar(estadoInicial('ao_vivo'), [...abrir(n, 'busy', T), ...n.meta(CLI, 'x1', J({ description: 'Roadmap' }), T), ...n.meta(CLI, 'x2', J({ description: 'MCP' }), T)]);

it('mão levantada: a espera cobre a linha mais lenta da leitura real', () => {
  const atrasos = leituras.filter((l) => l.fonte === 'linha' && 'timestamp' in l.bruto).map((l) => l.epoca - Date.parse(String((l.bruto as { timestamp: string }).timestamp)));
  assert(atrasos.length > 100 && Math.max(...atrasos) < ESPERA_SEM_DONO_MS, String(Math.max(...atrasos)));
});
it('mão levantada em até 1 s, mesmo com ferramenta aberta há muito tempo ou sem ferramenta', () => {
  const n = criarNormalizador(), e = aplicar(comEquipe(n), n.linha(CLI, 'x1', linhaDe(usa('b', 'Bash', { command: 'npm test' }), T + 1000), T + 1000));
  const antiga = quandoLevanta(n, e, T + 9000); assert.equal(antiga?.id, `${CLI}:x1`); assert(antiga.atraso <= 900, String(antiga.atraso));
  const m = criarNormalizador(), semNada = quandoLevanta(m, comEquipe(m), T + 9000); assert.equal(semNada?.id, CLI); assert(semNada.atraso <= 900, String(semNada.atraso));
});
it('mão levantada: vizinho que abre ferramenta depois do pedido não fica com ela', () => {
  const n = criarNormalizador(), pediu = T + 9000;
  let e = aplicar(comEquipe(n), n.linha(CLI, 'x1', linhaDe(usa('b', 'Bash', { command: 'git push' }), pediu - 40), pediu - 40));
  e = aplicar(e, [...abrir(n, 'waiting', pediu), ...n.linha(CLI, 'x2', linhaDe(usa('r', 'Read', {}), pediu + 10), pediu + 10)]);
  assert.equal(quandoLevanta(n, e, pediu)?.id, `${CLI}:x1`);
});
it('mão levantada: se a linha de quem pediu atrasar demais, a mão passa para a pessoa certa', () => {
  const n = criarNormalizador(), pediu = T + 9000;
  let e = aplicar(comEquipe(n), n.linha(CLI, 'x2', linhaDe(usa('r', 'Bash', { command: 'npm test' }), T + 1000), T + 1000));
  e = aplicar(e, [...abrir(n, 'waiting', pediu), ...n.relogio(pediu + 900)]);
  e = aplicar(e, [...n.linha(CLI, 'x1', linhaDe(usa('b', 'Bash', { command: 'git push' }), pediu - 40), pediu + 1000), ...n.relogio(pediu + 1200)]);
  assert.deepEqual(Object.values(e.agentes).filter((a) => a.estado === 'aguardando').map((a) => a.id), [`${CLI}:x1`]);
  e = aplicar(e, [...n.linha(CLI, 'x2', linhaDe(usa('r2', 'Read', {}), pediu + 1300), pediu + 1300), ...n.relogio(pediu + 5000)]);
  assert.equal(e.agentes[`${CLI}:x1`]?.estado, 'aguardando');
});
it('mão levantada: negou o primeiro da fila e a sessão continua esperando, passa ao seguinte', () => {
  const n = criarNormalizador(), pediu = T + 9000;
  let e = aplicar(comEquipe(n), [...n.linha(CLI, 'x1', linhaDe(usa('a', 'Bash', { command: 'git push' }), pediu - 40), pediu - 40), ...abrir(n, 'waiting', pediu), ...n.linha(CLI, 'x2', linhaDe(usa('b', 'Bash', { command: 'npm install' }), pediu + 10), pediu + 10), ...n.relogio(pediu + 900)]);
  assert.equal(e.agentes[`${CLI}:x1`]?.estado, 'aguardando');
  e = aplicar(e, [...n.linha(CLI, 'x1', linhaDe({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a', is_error: true }] } }, pediu + 4000), pediu + 4000), ...n.relogio(pediu + 4100)]);
  assert.equal(Object.values(e.agentes).filter((a) => a.estado === 'aguardando').length, 0, 'dá tempo de o registro dizer se acabou');
  e = aplicar(e, n.relogio(pediu + 4500)); assert.equal(e.agentes[`${CLI}:x2`]?.estado, 'aguardando');
});
it('mão levantada: registro com a hora um pouco antes da linha ainda acha quem pediu', () => {
  const n = criarNormalizador(), pediu = T + 9000, e = aplicar(comEquipe(n), n.linha(CLI, 'x1', linhaDe(usa('b', 'Bash', { command: 'git push' }), pediu + 60), pediu + 60));
  assert.equal(quandoLevanta(n, e, pediu)?.id, `${CLI}:x1`);
});
it('diálogo aberto no terminal é da principal, mesmo com a equipe usando ferramentas', () => {
  const n = criarNormalizador(), pediu = T + 9000;
  let e = aplicar(comEquipe(n), n.linha(CLI, 'x1', linhaDe(usa('b', 'Read', {}), pediu - 40), pediu - 40));
  e = aplicar(e, [...n.registro(J({ sessionId: CLI, cwd: RAIZ, status: 'waiting', waitingFor: 'dialog open', statusUpdatedAt: pediu }), pediu), ...n.relogio(pediu + 900)]);
  assert.deepEqual(Object.values(e.agentes).filter((a) => a.estado === 'aguardando').map((a) => `${a.papel}: ${frase(a, 'pt')}`), ['principal: Há um diálogo aberto no Claude Code']);
});
it('negar um pedido de ferramenta aberta há muito tempo também não passa a mão para o chefe', () => {
  const n = criarNormalizador(), pediu = T + 9000; let e = aplicar(comEquipe(n), n.linha(CLI, 'x1', linhaDe(usa('b', 'Bash', { command: 'npm test' }), T + 1000), T + 1000));
  e = aplicar(e, [...abrir(n, 'waiting', pediu), ...n.relogio(pediu + 900)]); assert.equal(e.agentes[`${CLI}:x1`]?.estado, 'aguardando');
  const evs = [...n.linha(CLI, 'x1', linhaDe({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'b', is_error: true }] } }, pediu + 4000), pediu + 4000), ...n.relogio(pediu + 4100)];
  assert.deepEqual(evs.filter((ev) => ev.tipo === 'agente.pediu'), []);
});
