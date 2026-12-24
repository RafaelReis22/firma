import { APARENCIA, DEPARTAMENTOS, TEXTO_DA_SAIDA, TEXTO_DA_SITUACAO, contar, daily, encontros, frase, grupoDe, nomeDe } from '@firma/contrato';
import type { Agente, EstadoEscritorio, Idioma, Saida } from '@firma/contrato';
import type { Desenho, Linha, Lista, Tom, VistaDaCentral } from '@firma/cena/central';
import { horaCurta } from '../idiomas/hora.ts';
import { TEXTOS } from '../idiomas/textos.ts';
import { nomeDoAchado, responder } from './abrir.ts';
import type { Achado } from './abrir.ts';
import { fichaDe } from './ficha.ts';
import { filaDeQuemPrecisa, pedidoPorExtenso } from './fila.ts';

/** A Central mostra o que o "Abrir…" acha. Repouso: nada pedido ainda. */
export type PedidoNaCentral = Achado | { tipo: 'repouso' };

/** Os pedidos prontos, na ordem em que aparecem: três de cada lado da mesa, e em fila nos botões. */
export const PRONTOS = [{ tipo: 'rodando' }, { tipo: 'precisa' }, { tipo: 'falta' }, { tipo: 'predio' }, { tipo: 'arquitetura' }, { tipo: 'malote' }] as const satisfies Achado[];
const ICONES: Desenho[] = ['rodando', 'precisa', 'quadro', 'predio', 'arquitetura', 'malote'];

const tomDe = (a: Agente): Tom => ({ precisa: 'chama', trabalhando: 'acesa', parou: 'quieta', disponivel: 'quieta', sem_noticia: 'quieta' } as const)[grupoDe(a)];
const linhaDe = (a: Agente, idioma: Idioma): Linha => ({ id: a.id, nome: nomeDe(a, idioma), texto: tomDe(a) === 'chama' ? pedidoPorExtenso(a, idioma) : frase(a, idioma), hora: null, tom: tomDe(a) });
const linhaDaSaida = (s: Saida, idioma: Idioma): Linha => ({ id: s.id, nome: nomeDe({ titulo: s.titulo, papel: 'subagente' }, idioma), texto: TEXTO_DA_SAIDA[s.motivo][idioma], hora: horaCurta(s.saiuEm, idioma), tom: 'saiu' });
const trabalhando = (estado: EstadoEscritorio) => Object.values(estado.agentes).filter((a) => tomDe(a) === 'acesa').sort((a, b) => a.entrouEm.localeCompare(b.entrouEm) || a.id.localeCompare(b.id));

/** Transforma o pedido no que o holograma desenha. Só junta fatos do contrato: nenhuma frase nasce aqui. */
export function vistaDaCentral(pedido: PedidoNaCentral, estado: EstadoEscritorio, idioma: Idioma, comLista = false): VistaDaCentral {
  const t = TEXTOS[idioma];
  const saidas = estado.saidas.toReversed().map((s) => linhaDaSaida(s, idioma));
  const pessoas = (agentes: Agente[], titulo: string, vazio: string, tom: Tom): VistaDaCentral => ({ tipo: 'lista', tom, lista: { titulo, vazio, linhas: agentes.map((a) => linhaDe(a, idioma)) } });
  switch (pedido.tipo) {
    case 'repouso': {
      const { andando } = daily(estado), fila = filaDeQuemPrecisa(estado), ocupadas = new Set(Object.values(estado.agentes).flatMap((a) => (a.sala === null ? [] : [a.sala])));
      const textos = [t.trabalhando(contar(estado).trabalhando), t.esperandoVoce(fila.length), t.emAndamento(andando.length), t.salasComGente(ocupadas.size), t.quatroPartes, t.oMalote];
      const mesas: Lista = { titulo: t.nasMesas, vazio: t.ninguemNasMesas, linhas: [...fila, ...trabalhando(estado)].map((a) => linhaDe(a, idioma)) };
      return { tipo: 'repouso', mesas: comLista ? null : mesas, saidas: { titulo: t.sairamAgora, vazio: t.nadaEntregue, linhas: saidas }, fichas: PRONTOS.map((p, i) => ({ icone: ICONES[i]!, nome: t.fichas[i]!, texto: textos[i]! })) };
    }
    case 'agente': case 'saida': case 'arquivo': {
      const id = pedido.tipo === 'arquivo' ? pedido.ids[0]! : pedido.id, a = estado.agentes[id], s = estado.saidas.find((x) => x.id === id), ficha = fichaDe(estado, id);
      if (!ficha || (!a && !s)) return vistaDaCentral({ tipo: 'repouso' }, estado, idioma, comLista);
      return { tipo: 'agente', id, sala: a?.sala ?? null, animacao: a ? APARENCIA[a.estado].animacao : null, lugar: `${DEPARTAMENTOS[ficha.departamento].nome[idioma]} · ${ficha.projeto}`, linha: a ? linhaDe(a, idioma) : linhaDaSaida(s!, idioma), estado: a ? APARENCIA[a.estado].rotulo[idioma] : `${t.saiuAs} ${horaCurta(s!.saiuEm, idioma)}` };
    }
    case 'sala': return { tipo: 'predio', sala: pedido.sala };
    case 'predio': return { tipo: 'predio', sala: null };
    case 'arquitetura': return { tipo: 'arquitetura' };
    case 'malote': return { tipo: 'malote', montado: pedido.montado ?? false };
    case 'precisa': return pessoas(filaDeQuemPrecisa(estado), nomeDoAchado(pedido, estado, idioma), responder({ tipo: 'precisa' }, { ...estado, agentes: {} }, idioma, 0), 'chama');
    case 'rodando': return pessoas(trabalhando(estado), nomeDoAchado(pedido, estado, idioma), t.ninguemNasMesas, 'acesa');
    case 'projeto': return pessoas([...filaDeQuemPrecisa(estado), ...Object.values(estado.agentes).filter((a) => tomDe(a) !== 'chama')].filter((a) => a.projeto === pedido.projeto), nomeDoAchado(pedido, estado, idioma), t.vazioTitulo, 'quieta');
    case 'entregas': return { tipo: 'lista', tom: 'saiu', lista: { titulo: nomeDoAchado(pedido, estado, idioma), vazio: t.nadaEntregue, linhas: daily(estado).terminaram.toReversed().map((s) => linhaDaSaida(s, idioma)) } };
    case 'passagens': return { tipo: 'lista', tom: 'quieta', lista: { titulo: t.passagens, vazio: responder({ tipo: 'passagens' }, { ...estado, agentes: {}, saidas: [] }, idioma, 0), linhas: encontros(estado).map((e): Linha => {
      const chefe = estado.agentes[e.chefeId]; return { id: chefe ? e.chefeId : null, nome: t.chamou(nomeDe(chefe ?? { titulo: null, papel: 'principal' }, idioma), e.participantes.length), texto: `${TEXTO_DA_SITUACAO[e.situacao][idioma]}: ${new Intl.ListFormat(idioma).format(e.participantes.map((p) => nomeDe({ titulo: p.titulo, papel: 'subagente' }, idioma)))}`, hora: horaCurta(e.inicio, idioma), tom: e.situacao === 'em_andamento' ? 'acesa' : 'saiu' };
    }) } };
    case 'falta': case 'tarefas': case 'daily': {
      const d = daily(estado);
      return { tipo: 'quadro', colunas: [
        { titulo: t.travados(d.travados.length), tom: 'chama', vazio: t.ninguemTravado, linhas: d.travados.map((a) => linhaDe(a, idioma)) },
        { titulo: t.andando, tom: 'acesa', vazio: t.ninguemNasMesas, linhas: d.andando.map((a) => linhaDe(a, idioma)) },
        { titulo: t.entregues(d.terminaram.length), tom: 'saiu', vazio: t.nadaEntregue, linhas: d.terminaram.toReversed().map((s) => linhaDaSaida(s, idioma)) },
      ] };
    }
  }
}

/** Quem aparece na vista, para chegar até cada um pelo teclado e pelo leitor de tela. */
export function pessoasDaVista(vista: VistaDaCentral, estado: EstadoEscritorio, idioma: Idioma): { id: string; nome: string }[] {
  const linhas = vista.tipo === 'lista' ? vista.lista.linhas : vista.tipo === 'quadro' ? vista.colunas.flatMap((c) => c.linhas) : vista.tipo === 'predio' ? Object.values(estado.agentes).filter((a) => a.sala !== null && (vista.sala === null ? tomDe(a) !== 'quieta' : a.sala === vista.sala)).map((a) => linhaDe(a, idioma)) : [];
  return linhas.flatMap(({ id, nome }) => (id === null ? [] : [{ id, nome }]));
}

/** A frase que acompanha a vista. */
export function falaDaCentral(pedido: PedidoNaCentral, estado: EstadoEscritorio, idioma: Idioma, agora: number): string {
  if (pedido.tipo !== 'repouso') return responder(pedido, estado, idioma, agora);
  const { total, trabalhando: n } = contar(estado); return TEXTOS[idioma].centralAbriu(total, n);
}
