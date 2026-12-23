import { APARENCIA, duracao, frase } from '@firma/contrato';
import type { Agente, Batida, EstadoEscritorio, Idioma, MotivoSaida } from '@firma/contrato';

export type Ficha = Pick<Agente, 'id' | 'titulo' | 'papel' | 'paiId' | 'departamento' | 'cargo' | 'projeto' | 'modelo' | 'entrouEm' | 'batidas'> & {
  /** null = já saiu. */
  presente: Agente | null;
  saiuEm: string | null;
  motivo: MotivoSaida | null;
};

export interface LinhaDoCartao {
  em: string;
  texto: string;
  alvo: string | null;
  tempo: string;
  agora: boolean;
}

export function fichaDe(estado: EstadoEscritorio, id: string | null): Ficha | null {
  if (id === null) return null;
  const presente = estado.agentes[id];
  if (presente) return { ...presente, presente, saiuEm: null, motivo: null };
  const saida = estado.saidas.find((s) => s.id === id);
  return saida ? { ...saida, papel: 'subagente', presente: null } : null;
}

const mesmaLinha = (a: Agente, b: Batida | undefined) =>
  b?.alvo === a.alvo && (b.estado === a.estado || (a.estado === 'esperando' && (b.estado === 'executando' || b.estado === 'testando')));

/** Comando que demorou conta desde que começou, não desde que virou "Esperando". */
export function desdeQuando(a: Agente): string {
  const ultima = a.batidas.at(-1);
  return a.estado === 'esperando' && ultima && mesmaLinha(a, ultima) ? ultima.em : a.estadoDesde;
}

/** A batida não guarda o pedido, e "Espera sua resposta" numa linha antiga pareceria aberto: fica o rótulo. */
function textoDaBatida(b: Batida, ficha: Ficha, idioma: Idioma): string {
  if (b.estado === 'aguardando') return APARENCIA.aguardando.rotulo[idioma];
  return frase({ ...b, ferramenta: null, pedido: null, departamento: ficha.departamento }, idioma);
}

/** Da mais nova à mais antiga; a primeira é o que ele faz agora. */
export function linhasDoCartao(ficha: Ficha, idioma: Idioma, agora: number): LinhaDoCartao[] {
  const { presente } = ficha;
  const passadas = presente && mesmaLinha(presente, ficha.batidas.at(-1)) ? ficha.batidas.slice(0, -1) : ficha.batidas;
  const fim = presente ? desdeQuando(presente) : ficha.saiuEm!;
  const antigas = passadas.map((b, i): LinhaDoCartao => ({
    em: b.em, texto: textoDaBatida(b, ficha, idioma), alvo: b.alvo, tempo: duracao(b.em, Date.parse(passadas[i + 1]?.em ?? fim)), agora: false,
  })).reverse();
  if (!presente) return antigas;
  return [{ em: fim, texto: frase(presente, idioma), alvo: presente.alvo, tempo: duracao(fim, agora), agora: true }, ...antigas];
}
