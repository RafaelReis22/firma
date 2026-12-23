/** O que a versão 3 acrescentou: leitura básica, cartão de quem saiu, motivo na batida, textos e sala vizinha. */
import assert from 'node:assert/strict';
import { APARENCIA, classificar, contar, DEPARTAMENTOS, encontros, estadoInicial, ESCRITORIO, FRASE_LEITURA_BASICA, frase, lerEvento, MAX_BATIDAS, MOTIVOS_SAIDA, reduzir, TEXTO_DA_DAILY, TEXTO_DA_SAIDA, TEXTO_DA_SITUACAO, TEXTO_DO_RESULTADO, VERSAO_CONTRATO, VIZINHOS } from '@firma/contrato';
import type { DadosEstado, DepartamentoId, EstadoEscritorio, EventoEscritorio } from '@firma/contrato';
import { it } from 'vitest';

const T = Date.parse('2026-01-05T12:00:00Z');
let seq = 0;
const ev = (agente: string, tipo: EventoEscritorio['tipo'], dados: object) => ({ v: VERSAO_CONTRATO, seq: ++seq, em: new Date(T + seq * 1000).toISOString(), sessaoId: 's', agenteId: agente ? `s:${agente}` : 's', tipo, dados }) as EventoEscritorio;
const entra = (agente: string, departamento: DepartamentoId, resto: object = {}) => ev(agente, 'agente.entrou', { papel: agente ? 'subagente' : 'principal', origem: 'observado', paiId: agente ? 's' : null, tipoAgente: 'x', projeto: 'loja', titulo: agente || null, departamento, cargo: null, ...resto });
const estado = (agente: string, e: DadosEstado['estado'], alvo: string | null = null, detalhe: DadosEstado['detalhe'] = null) => ev(agente, 'agente.estado', { estado: e, ferramenta: null, alvo, detalhe });
const aplicar = (evs: EventoEscritorio[], e: EstadoEscritorio = estadoInicial('ao_vivo')) => evs.reduce(reduzir, e);

it('versão 3, e a 2 é recusada', () => {
  assert.equal(VERSAO_CONTRATO, 3); assert(lerEvento(entra('a', 'ia'))); assert.equal(lerEvento({ ...entra('a', 'ia'), v: 2 }), null);
});
it('leitura básica: começa completa, muda por evento e volta, sem mexer em ninguém', () => {
  const mudar = (leitura: string) => ({ ...ev('', 'escritorio.leitura', { leitura }), sessaoId: ESCRITORIO, agenteId: ESCRITORIO }) as EventoEscritorio;
  let e = aplicar([entra('', 'direcao')]); assert.equal(e.leitura, 'completa');
  const basica = mudar('basica'); assert.deepEqual(lerEvento({ ...basica, extra: 'PRIV' }), basica); assert.equal(lerEvento(mudar('PRIV')), null);
  const antes = e.agentes; e = reduzir(e, basica); assert.equal(e.leitura, 'basica'); assert.equal(e.seq, basica.seq); assert.equal(e.agentes, antes); assert.equal(reduzir(e, basica), e);
  assert.equal(reduzir(e, mudar('completa')).leitura, 'completa');
});
it('quem saiu leva o cartão: batidas, arquivos escritos, cargo, projeto e modelo', () => {
  const escrever = (n: number) => Array.from({ length: n }, (_, i) => estado('a', 'digitando', `src/a${i}.ts`));
  const e = aplicar([entra('', 'direcao'), entra('a', 'frontend', { cargo: 'react' }), ev('a', 'agente.ficha', { titulo: null, modelo: 'haiku 4.5', departamento: null, cargo: null }), estado('a', 'digitando', 'src/primeiro.ts'), estado('a', 'lendo', 'src/so-lido.ts'), estado('a', 'digitando', '#protegido'), estado('a', 'digitando', null), ...escrever(5), estado('a', 'digitando', 'src/a0.ts'), estado('a', 'testando', 'npm test')]);
  assert.deepEqual(e.agentes['s:a']?.arquivos, ['src/primeiro.ts', 'src/a1.ts', 'src/a2.ts', 'src/a3.ts', 'src/a4.ts', 'src/a0.ts']);
  const [s] = reduzir(e, ev('a', 'agente.saiu', { motivo: 'terminou' })).saidas, a = e.agentes['s:a']!;
  assert.deepEqual([s?.batidas, s?.arquivos, s?.cargo, s?.projeto, s?.modelo], [a.batidas, a.arquivos, 'react', 'loja', 'haiku 4.5']);
  const cheio = aplicar([...escrever(20), ev('a', 'agente.saiu', { motivo: 'falhou' })], e).saidas[0]!;
  assert.equal(cheio.batidas.length, MAX_BATIDAS); assert.equal(cheio.arquivos.length, MAX_BATIDAS); assert.equal(cheio.arquivos.at(-1), 'src/a19.ts');
});
it('batida guarda o detalhe: bloqueio antigo diz o motivo', () => {
  const e = aplicar([entra('', 'direcao'), estado('', 'bloqueado', null, 'limite'), estado('', 'pensando'), estado('', 'bloqueado', null, 'login'), estado('', 'bloqueado', null, 'falha_api'), estado('', 'ocioso', null, 'terminou'), estado('', 'ocioso', null, 'interrompido')]);
  const linhas = e.agentes.s!.batidas.map((b) => frase({ ...b, ferramenta: null, pedido: null, departamento: 'direcao' }, 'pt'));
  assert.deepEqual(linhas, ['Chegando', 'Parado: limite de uso atingido', 'Parado: entre na sua conta de novo', 'Parado: o Claude não respondeu', 'Interrompido por você']);
});
it('textos existem nos dois idiomas, com o mesmo rótulo do estado quando falam da mesma coisa', () => {
  assert.deepEqual(Object.keys(TEXTO_DA_SAIDA).sort(), [...MOTIVOS_SAIDA].sort());
  for (const t of [FRASE_LEITURA_BASICA, ...[TEXTO_DA_SAIDA, TEXTO_DA_SITUACAO, TEXTO_DO_RESULTADO, TEXTO_DA_DAILY].flatMap((x) => Object.values(x))]) { assert(t.pt.length > 0 && t.en.length > 0); assert.notEqual(t.pt, t.en); }
  assert(APARENCIA.bloqueado.rotulo.pt !== TEXTO_DA_DAILY.travados.pt, 'a coluna junta mais que os bloqueados');
});

const DEPS = (Object.keys(DEPARTAMENTOS) as DepartamentoId[]).filter((d) => d !== 'direcao');
const chefeEDezoito = () => aplicar([entra('', 'direcao'), ...DEPS.map((d) => entra(d, d)), entra('extra', 'dados')]);
it('19 subagentes em 18 departamentos: todos sentam, com o próprio departamento no cartão', () => {
  assert.equal(DEPS.length, 18); const e = chefeEDezoito(); assert.equal(contar(e).semMesa, 0);
  for (const d of DEPS) assert.equal(e.agentes[`s:${d}`]?.departamento, d);
  const lugares = Object.values(e.agentes).map((a) => `${a.sala}/${a.mesa}`); assert.equal(new Set(lugares).size, lugares.length);
  const visitas = Object.values(e.agentes).filter((a) => a.departamentoDaSala !== a.departamento); assert.equal(visitas.length, 7);
  for (const v of visitas) { assert(VIZINHOS[v.departamento].includes(v.departamentoDaSala!), `${v.departamento} em ${v.departamentoDaSala}`); assert.notEqual(v.sala, 0); }
});
it('a sala é uma só para todos dentro dela, mesmo depois de o dono sair, e ninguém muda de lugar', () => {
  let e = chefeEDezoito(); const visita = Object.values(e.agentes).find((a) => a.departamentoDaSala !== a.departamento)!, dono = visita.departamentoDaSala!;
  e = reduzir(e, ev(dono, 'agente.saiu', { motivo: 'terminou' }));
  assert.deepEqual([e.agentes[visita.id]?.sala, e.agentes[visita.id]?.mesa, e.agentes[visita.id]?.departamentoDaSala], [visita.sala, visita.mesa, dono]);
  e = reduzir(e, entra('volta', dono)); assert.equal(e.agentes['s:volta']?.sala, visita.sala, 'quem é do departamento volta para a sala dele');
  const porSala = new Map<number, Set<unknown>>(); for (const a of Object.values(e.agentes)) porSala.set(a.sala!, (porSala.get(a.sala!) ?? new Set()).add(a.departamentoDaSala)); for (const [, donos] of porSala) assert.equal(donos.size, 1);
});
it('enquanto houver sala vazia, ninguém vai de visita; sem mesa só quando não há mesa nenhuma', () => {
  const poucos = aplicar([entra('', 'direcao'), ...DEPS.slice(0, 11).map((d) => entra(d, d))]); assert(Object.values(poucos.agentes).every((a) => a.departamentoDaSala === a.departamento));
  const cheio = aplicar([entra('', 'direcao'), ...Array.from({ length: 70 }, (_, i) => entra(`n${i}`, DEPS[i % DEPS.length]!))]); assert.equal(contar(cheio).semMesa, 70 - 11 * 6);
  assert(Object.values(cheio.agentes).filter((a) => a.mesa === null).every((a) => a.departamentoDaSala === null));
});
it('vizinhança: todo departamento tem vizinhos de verdade, sem repetir nem citar a si mesmo', () => {
  for (const [d, vizinhos] of Object.entries(VIZINHOS)) { assert(vizinhos.length >= 2, d); assert.equal(new Set(vizinhos).size, vizinhos.length, d); assert(!(vizinhos as string[]).includes(d) && vizinhos.every((v) => v in DEPARTAMENTOS && v !== 'direcao'), d); }
  assert.deepEqual(Object.keys(VIZINHOS).sort(), Object.keys(DEPARTAMENTOS).sort());
});
it('classificar e encontros seguem iguais', () => {
  assert.equal(classificar({ papel: 'subagente', tipoAgente: 'general-purpose', titulo: 'Revisar o login' }).departamento, 'revisao');
  const e = aplicar([entra('', 'direcao'), entra('a', 'ia'), entra('b', 'dados'), ev('a', 'agente.saiu', { motivo: 'terminou' }), ev('b', 'agente.saiu', { motivo: 'falhou' })]);
  const [x] = encontros(e); assert.deepEqual([TEXTO_DA_SITUACAO[x!.situacao].pt, ...x!.participantes.map((p) => TEXTO_DO_RESULTADO[p.resultado].pt)], ['Concluída', 'entregou', 'falhou']);
});
