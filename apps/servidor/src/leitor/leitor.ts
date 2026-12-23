import type { EventoEscritorio, Leitura } from '@firma/contrato';
import type { criarNormalizador } from '../normalizador/normalizador.ts';
import { criarCauda } from './cauda.ts';
import type { Cauda } from './cauda.ts';
import { acharConversa, lerArquivo, lerLinha, lerMeta, listarSubagentes, mexidoEm, semLancamento } from './formato.ts';
import type { ArquivosDoSubagente, Linha, Registro } from './formato.ts';
import type { Registros } from './registros.ts';

const PARADO_MS = 10 * 60_000;
/** O meta.json aparece antes de a chamada que o criou chegar à conversa do chefe. Passou disto, a chamada é velha demais para achar. */
const ESPERA_CHAMADA_MS = 1000;

interface Conversa { cauda: Cauda; hora: number; nova: boolean }
interface Subagente extends Conversa { metaEntregue: boolean; deFora: boolean }
interface Aberta { registro: Registro; caminho: string | null; principal: Conversa | null; subs: Map<string, Subagente>; chamadas: Set<string>; conferida: boolean }
type Item = Linha & { agentId: string | null; em: number };

/** Junta registro e conversas e entrega ao normalizador na ordem em que as coisas aconteceram. Só lê, nunca escreve em ~/.claude. */
export function criarLeitor(opcoes: { pasta: string; normalizador: ReturnType<typeof criarNormalizador>; agora: () => number; registros: Registros; /** Tarefa do escritório: quem a tira da sala é o processo dela, não o registro. */ lancada?: (sessaoId: string) => boolean }) {
  const { normalizador: n } = opcoes, abertas = new Map<string, Aberta>();
  let leitura: Leitura = 'completa';

  const linhasNovas = (c: Conversa, agentId: string | null, inicio: number, agora: number): Item[] => c.cauda.ler().map(lerLinha).flatMap((l) => {
    // Escrita antes de este processo começar: é da vez passada. Título e modo não têm hora e continuam valendo.
    if (l.hora !== null && l.hora < inicio) return [];
    // Linha sem hora fica com a da anterior; ao vivo, com a de agora. A hora nunca anda para trás dentro de um arquivo.
    c.hora = Math.max(c.hora, l.hora ?? (c.nova ? 0 : agora));
    return [{ ...l, agentId, em: c.hora }];
  });

  const doSubagente = (s: Aberta, f: ArquivosDoSubagente, inicio: number, agora: number): { itens: Item[]; meta: { chamada: string | null; em: number; texto: string } | null } => {
    const nada = { itens: [], meta: null };
    const sub: Subagente = s.subs.get(f.agentId) ?? { cauda: criarCauda(f.conversa), hora: inicio, nova: true, metaEntregue: false, deFora: false };
    s.subs.set(f.agentId, sub);
    let itens = linhasNovas(sub, f.agentId, inicio, agora);
    sub.nova = false;
    if (!s.conferida) {
      // Primeira olhada na sessão: quem já terminou ou parou faz tempo não entra, mas pode ser retomado depois.
      const parado = s.registro.situacao === 'idle' || s.registro.situacao === 'shell' || agora - (mexidoEm(f.conversa) ?? 0) > PARADO_MS;
      sub.deFora = parado || itens.at(-1)?.final === true;
      if (sub.deFora) return nada;
    }
    const voltou = sub.deFora && itens.some((i) => i.trabalha);
    if (sub.deFora && !voltou) return nada;
    if (voltou) { sub.deFora = false; itens = itens.slice(itens.findIndex((i) => i.trabalha)); }
    if (sub.metaEntregue || f.meta === null) return { itens, meta: null };
    const lido = lerMeta(lerArquivo(f.meta));
    return { itens, meta: lido && { ...lido, em: Math.min(agora, voltou ? itens[0]!.em : (mexidoEm(f.meta) ?? agora)) } };
  };

  const lerConversas = (s: Aberta, agora: number): EventoEscritorio[] => {
    const id = s.registro.sessaoId, inicio = s.registro.iniciadaEm ?? 0;
    s.caminho ??= acharConversa(opcoes.pasta, id);
    if (s.caminho === null) return [];
    s.principal ??= { cauda: criarCauda(s.caminho), hora: inicio, nova: true };
    const itens = linhasNovas(s.principal, null, inicio, agora), metas: { agentId: string; chamada: string | null; em: number; texto: string }[] = [];
    s.principal.nova = false;
    for (const f of listarSubagentes(s.caminho)) {
      const r = doSubagente(s, f, inicio, agora);
      itens.push(...r.itens);
      if (r.meta) metas.push({ agentId: f.agentId, ...r.meta });
    }
    if (!s.conferida) {
      // Ficou de fora e ninguém avisou que acabou: contar o lançamento criaria um fantasma que nunca sai.
      const avisados = new Set(itens.flatMap((i) => i.encerrou));
      itens.forEach((i, k) => { if (i.lancou.some((a) => s.subs.get(a)?.deFora && !avisados.has(a))) itens[k] = { ...i, ...semLancamento(i) }; });
    }
    s.conferida = true;
    itens.sort((a, b) => a.em - b.em);

    // A descrição entra logo depois da chamada que criou o subagente: é ali que se sabe quem é o chefe.
    const depoisDe = new Map<Item | null, typeof metas>();
    for (const m of metas) {
      const chamada = itens.find((i) => m.chamada !== null && i.chamou.includes(m.chamada)) ?? null;
      if (chamada === null && m.chamada !== null && !s.chamadas.has(m.chamada) && agora - m.em < ESPERA_CHAMADA_MS) continue;
      depoisDe.set(chamada, [...(depoisDe.get(chamada) ?? []), m]);
      s.subs.get(m.agentId)!.metaEntregue = true;
    }
    const entregar = (item: Item | null) => (depoisDe.get(item) ?? []).flatMap((m) => n.meta(id, m.agentId, m.texto, m.em));
    for (const i of itens) for (const c of i.chamou) s.chamadas.add(c);
    return [...entregar(null), ...itens.flatMap((i) => [...n.linha(id, i.agentId, i.texto, i.em), ...entregar(i)])];
  };

  return {
    /** Uma passada: linhas primeiro, registro depois, relógio no fim (BASE §9). */
    ciclo(): EventoEscritorio[] {
      const agora = opcoes.agora(), eventos = [...abertas.values()].flatMap((s) => lerConversas(s, agora)), registros = new Map(opcoes.registros.ler().map((r) => [r.sessaoId, r]));
      for (const id of abertas.keys()) if (!registros.has(id)) { if (!opcoes.lancada?.(id)) eventos.push(...n.fechou(id, agora)); abertas.delete(id); }
      for (const [id, registro] of registros) {
        const s = abertas.get(id);
        if (s?.registro.texto === registro.texto) continue;
        if (s) s.registro = registro;
        else {
          const nova: Aberta = { registro, caminho: null, principal: null, subs: new Map(), chamadas: new Set(), conferida: false };
          abertas.set(id, nova);
          eventos.push(...n.registro(registro.abertura, Math.min(agora, registro.iniciadaEm ?? agora)), ...lerConversas(nova, agora));
        }
        eventos.push(...n.registro(registro.texto, agora));
      }
      const daVez: Leitura = opcoes.registros.basica() ? 'basica' : 'completa';
      if (daVez !== leitura) { leitura = daVez; eventos.push(...n.leitura(daVez, agora)); }
      return [...eventos, ...n.relogio(agora)];
    },
  };
}
