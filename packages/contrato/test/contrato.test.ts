/** Provas do contrato: porta de saída, catálogo, lugares, fita, encontros e comandos. As do normalizador ficam em apps/servidor/test. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APARENCIA, CARGOS, classificar, contar, daily, DEPARTAMENTOS, encontros, ESTADOS, estadoInicial, frase, lerComando, lerEvento, MAX_BATIDAS, MAX_SALAS, MESAS_POR_SALA, pastasMexidas, podeParar, PROLOGO_MS, reduzir, VERSAO_CONTRATO } from '@firma/contrato';
import type { Agente, EstadoEscritorio, EventoEscritorio } from '@firma/contrato';
import { it } from 'vitest';

const ler = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const aplicar = (e: EstadoEscritorio, evs: EventoEscritorio[]) => evs.reduce(reduzir, e);
const J = JSON.stringify;
const T = Date.parse('2026-01-05T12:00:00Z');

const base = { v: VERSAO_CONTRATO, seq: 1, em: '2026-01-05T12:00:00.000Z', sessaoId: 's', agenteId: 's', tipo: 'agente.estado', dados: { estado: 'lendo', ferramenta: 'Read', alvo: 'src/pages/home/x.ts', detalhe: null } };
it('porta de saída: aceita o certo, tira campo a mais, recusa caminho, segredo e disfarce', () => {
  assert(lerEvento(base));
  assert.doesNotMatch(J(lerEvento({ ...base, bruto: 'PRIV', dados: { ...base.dados, conteudo: 'PRIV' } })), /PRIV/);
  for (const alvo of ['/Users/maria/x', 'sk-ant-api03-abcdefgh', 'x'.repeat(121), 'a\u202Eb', 'ghp_abcdefgh1234', '', 7, {}]) assert.equal(lerEvento({ ...base, dados: { ...base.dados, alvo } }), null, String(alvo));
  for (const troca of [{ v: 1 }, { seq: '1' }, { em: 'ontem' }, { agenteId: 'outro' }, { tipo: 'shell' }, { dados: null }, { dados: { ...base.dados, estado: 'dormindo' } }]) assert.equal(lerEvento({ ...base, ...troca }), null, J(troca));
});
it('catálogo: reconhece os 18 especialistas reais e não chuta', () => {
  const d = (titulo: string, tipoAgente = 'general-purpose') => classificar({ papel: 'subagente', tipoAgente, titulo }).departamento;
  const certo: Record<string, string> = { 'Tech Spec': 'arquitetura', 'Architecture Design': 'arquitetura', 'User Stories': 'produto', 'Acceptance Criteria': 'produto', 'Task Breakdown': 'entrega', Roadmap: 'produto', Subagents: 'ia', Skills: 'ia', MCP: 'ia', 'Spec-Driven Development': 'arquitetura', 'Test-Driven Development': 'qualidade', Branch: 'revisao', 'Pull Request': 'revisao', 'Code Review': 'revisao', Merge: 'revisao', Issue: 'entrega', 'CI/CD': 'infra', Changelog: 'documentacao', 'Escrever testes do backend': 'qualidade', 'Revisar o frontend': 'revisao', 'Preparar café': 'geral', 'Montar o carrinho': 'geral' };
  for (const [t, dep] of Object.entries(certo)) assert.equal(d(t), dep, t);
  assert.equal(d('Olhar', 'ecc:code-reviewer'), 'revisao'); assert.equal(d('x', 'Explore'), 'pesquisa');
  assert.equal(classificar({ papel: 'principal', tipoAgente: 'principal', titulo: 'Revisar o frontend' }).departamento, 'direcao');
  assert.equal(new Set([...CARGOS.values()].map((c) => c.departamento)).size, Object.keys(DEPARTAMENTOS).length - 1, 'departamento sem cargo');
});
const entra = (seq: number, id: string, titulo: string | null, papel: 'principal' | 'subagente' = 'subagente', paiId: string | null = 's') => ({ v: VERSAO_CONTRATO, seq, em: new Date(T + seq).toISOString(), sessaoId: 's', agenteId: papel === 'principal' ? 's' : `s:${id}`, tipo: 'agente.entrou', dados: { papel, origem: 'observado', paiId: papel === 'principal' ? null : paiId, tipoAgente: 'general-purpose', projeto: 'p', titulo, ...classificar({ papel, tipoAgente: 'general-purpose', titulo }) } }) as EventoEscritorio;
const saiu = (seq: number, agenteId: string) => ({ v: VERSAO_CONTRATO, seq, em: new Date(T + seq).toISOString(), sessaoId: 's', agenteId, tipo: 'agente.saiu', dados: { motivo: 'terminou' } }) as EventoEscritorio;
it('sala é do departamento: não mistura, abre outra quando enche, ninguém muda de lugar', () => {
  let e = aplicar(estadoInicial('ao_vivo'), [entra(1, '', null, 'principal'), ...Array.from({ length: 8 }, (_, i) => entra(2 + i, `t${i}`, `Testes ${i}`)), entra(20, 'r', 'Roadmap')]);
  const lugar = (id: string) => { const a = e.agentes[id]!; return `${a.sala}/${a.mesa}`; };
  assert.equal(lugar('s'), '0/0'); assert.equal(lugar('s:t0'), '1/0'); assert.equal(lugar('s:t6'), '2/0'); assert.equal(lugar('s:r'), '3/0');
  const antes = Object.fromEntries(Object.keys(e.agentes).map((id) => [id, lugar(id)]));
  e = aplicar(e, [saiu(30, 's:t0')]); for (const id of Object.keys(e.agentes)) assert.equal(lugar(id), antes[id]);
  for (const a of Object.values(e.agentes)) for (const b of Object.values(e.agentes)) if (a.sala === b.sala) assert.equal(a.departamento, b.departamento);
});
it('20 agentes cabem sentados; o que não cabe é contado', () => {
  let e = aplicar(estadoInicial('ao_vivo'), [entra(1, '', null, 'principal'), ...Array.from({ length: 19 }, (_, i) => entra(2 + i, `g${i}`, `Coisa ${i}`))]);
  assert.equal(contar(e).semMesa, 0);
  e = aplicar(e, Array.from({ length: 60 }, (_, i) => entra(100 + i, `h${i}`, `Coisa ${i}`)));
  assert.equal(contar(e).semMesa, 19 + 60 - (MAX_SALAS - 1) * MESAS_POR_SALA);
});
it('quem sai leva a equipe inteira, inclusive neto', () => {
  const e = aplicar(estadoInicial('ao_vivo'), [entra(1, '', null, 'principal'), entra(2, 'a', 'Roadmap'), entra(3, 'b', 'MCP', 'subagente', 's:a'), entra(4, 'c', 'TDD')]);
  assert.deepEqual(Object.keys(reduzir(e, saiu(5, 's:a')).agentes), ['s', 's:c']);
  assert.deepEqual(reduzir(e, saiu(5, 's')).agentes, {});
});

it('fita: abre cheia, cobre todos os estados, chama você em 5 s e termina vazia', () => {
  const fita = ler('../fitas/fita-exemplo.jsonl') as EventoEscritorio[], t0 = Date.parse(fita[0]!.em);
  let e = estadoInicial('demo', ['tarefa.criar']); assert.deepEqual(e.capacidades, [], 'demo nunca oferece comando');
  const vistos = new Set<string>(), detalhes = new Set<string>(); let noAbrir = 0, chamou = 0, pico = 0;
  for (const ev of fita) {
    assert.deepEqual(lerEvento(ev), ev); const t = Date.parse(ev.em) - t0;
    if (ev.tipo === 'agente.entrou') assert.deepEqual(classificar({ papel: ev.dados.papel, tipoAgente: ev.dados.tipoAgente, titulo: ev.dados.titulo }), { departamento: ev.dados.departamento, cargo: ev.dados.cargo });
    e = reduzir(e, ev); assert.equal(reduzir(e, ev), e, 'evento repetido não muda nada');
    const as = Object.values(e.agentes); as.forEach((a: Agente) => { vistos.add(a.estado); if (a.detalhe) detalhes.add(a.detalhe); assert(a.batidas.length <= MAX_BATIDAS); assert(frase(a, 'en').length > 0); });
    if (t < PROLOGO_MS) noAbrir = as.length; pico = Math.max(pico, as.length);
    if (!chamou && as.some((a) => a.estado === 'aguardando')) chamou = t;
  }
  assert.deepEqual(ESTADOS.filter((s) => !vistos.has(s)), [], 'estado sem cobertura');
  assert(noAbrir >= 8 && chamou - PROLOGO_MS <= 5000, `${noAbrir} na abertura, chamada em ${chamou}`);
  assert.deepEqual(e.agentes, {}); assert(e.saidas.length >= 8);
});
it('quadro do projeto só mostra pasta de verdade', () => {
  let e = estadoInicial('demo'); for (const ev of (ler('../fitas/fita-exemplo.jsonl') as EventoEscritorio[]).slice(0, 40)) e = reduzir(e, ev);
  const p = pastasMexidas(e, 'loja-online'); assert(p.length >= 2 && p.every((x) => !x.pasta.startsWith('#') && x.vezes > 0)); assert.deepEqual(pastasMexidas(e, 'nao-existe'), []);
});

it('encontro só existe quando o chefe chamou dois ou mais de uma vez', () => {
  let e = aplicar(estadoInicial('ao_vivo'), [entra(1, '', null, 'principal'), entra(2, 'a', 'Roadmap')]);
  assert.deepEqual(encontros(e), [], 'um agente sozinho não é reunião');
  e = aplicar(e, [entra(3, 'b', 'TDD'), entra(9000, 'c', 'MCP')]);
  assert.deepEqual(encontros(e).map((x) => [x.chefeId, x.situacao, x.participantes.map((p) => p.titulo)]), [['s', 'em_andamento', ['Roadmap', 'TDD']]]);
  e = aplicar(e, [saiu(9001, 's:a'), saiu(9002, 's:b')]);
  assert.deepEqual(encontros(e).map((x) => [x.situacao, x.participantes.map((p) => p.resultado)]), [['concluida', ['entregou', 'entregou']]]);
  const d = daily(e); assert.deepEqual(d.terminaram.map((x) => x.titulo), ['Roadmap', 'TDD']); assert.deepEqual(d.travados, []);
});

it('comandos: só o previsto passa', () => {
  const id = '3f2b8c1e-6d47-4a53-9b0a-2c1d5e7f8a90', certo = { tipo: 'tarefa.criar', comandoId: id, projetoId: 'p', texto: 'oi', confirmado: true };
  assert(lerComando(certo).ok);
  for (const troca of [{ confirmado: undefined }, { confirmado: 'true' }, { texto: 'x'.repeat(2001) }, { texto: '  ' }, { texto: '/deploy producao' }, { texto: ' /init' }, { texto: 'resuma @/etc/hosts' }, { texto: '@~/.ssh/id_rsa' }, { texto: 'veja "@../outro/x.ts"' }, { tipo: 'shell' }, { comandoId: '1' }, { projetoId: '' }]) assert(!lerComando({ ...certo, ...troca }).ok, J(troca));
  assert(lerComando({ ...certo, texto: 'Explique @src/a.ts e o e-mail a@b.com' }).ok);
  const extra = lerComando({ ...certo, args: ['--dangerously-skip-permissions'] }); assert(extra.ok && !('args' in extra.comando));
  assert(!lerComando(null).ok); assert(!lerComando([certo]).ok);
  assert.equal(podeParar({ origem: 'observado', papel: 'principal' } as Agente), false);
  assert.equal(Object.keys(APARENCIA).length, ESTADOS.length);
});
it('trava do "@": só cita arquivo de dentro do projeto, venha o que vier antes dele', () => {
  const lanca = (texto: string) => lerComando({ tipo: 'tarefa.criar', comandoId: '3f2b8a52-7c1d-4e0a-9b6f-1d2c3e4f5a6b', projetoId: 'p', texto, confirmado: true });
  const deFora = [
    'veja @/etc/passwd', 'veja @../fora.txt', 'veja @src/../../fora.txt', 'veja @./../fora.txt', 'veja @"src/../../fora.txt"', 'veja,@/etc/passwd', 'veja:@~/.ssh/id_rsa',
    '(@/etc/passwd)', "veja @'../x'", 'veja @“../x”', 'veja @" /etc/passwd"', 'veja @"pasta com espaço/../../x"', 'a@b.com,@/etc/hosts', 'linha\n@/etc/hosts', '@@/etc/hosts', '@src/..', '@src/~/x',
    'veja @C:\\Users\\x', 'veja @c:/Users/x', 'veja @src\\..\\..\\x', 'veja @file:///etc/passwd', 'veja @src/\\u002e\\u002e/x',
    'veja @src/%2e%2e/%2e%2e/x', 'veja @%2Fetc/passwd', 'veja @src/%252e%252e/x', 'veja @src%20/%2e%2e/x', 'veja @%7E/x', 'veja @src%5C..%5Cx', 'veja %40/etc/passwd',
    'veja ＠/etc/passwd', 'veja @．．/x', 'veja @／etc/passwd', 'veja @\u200b/etc/passwd', 'veja @src/.\u200b./x', 'veja @‥/x',
  ];
  for (const texto of deFora) { const r = lanca(texto); assert(!r.ok, J(texto)); assert.match(r.mensagem, /fora do projeto/); }
  for (const texto of ['leia @.env', 'leia @api/.env.local', 'leia @"api/.env"', 'leia @api/%2eenv']) { const r = lanca(texto); assert(!r.ok, J(texto)); assert.match(r.mensagem, /protegido/); }
  for (const texto of ['Explique @src/a.ts e o e-mail a@b.com', '@README.md', 'compare @src/a.ts com @"docs/meu plano.md"', 'veja (@src/a.ts)', 'o que muda em a..b?', 'suba 100% de @src/a.ts', 'o @ sozinho', 'use @firma/web', 'caminho ../x sem arroba', '@.github/workflows/ci.yml', 'linha @src/a.ts:10']) assert(lanca(texto).ok, J(texto));
});
