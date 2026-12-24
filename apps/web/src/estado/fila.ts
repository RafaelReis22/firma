import { APARENCIA, frase } from '@firma/contrato';
import type { Agente, EstadoEscritorio, Idioma } from '@firma/contrato';

/** Quem tem a luz chamando: primeiro quem espera resposta, depois quem está bloqueado; em cada grupo, o mais antigo antes. */
export function filaDeQuemPrecisa(estado: EstadoEscritorio): Agente[] {
  return Object.values(estado.agentes)
    .filter((a) => APARENCIA[a.estado].luz === 'chamando')
    .sort((a, b) => Number(a.estado === 'bloqueado') - Number(b.estado === 'bloqueado') || a.estadoDesde.localeCompare(b.estadoDesde) || a.id.localeCompare(b.id));
}

/** Tecla N: vai a quem está na faixa; se já está nele, passa ao seguinte. */
export function proximoDaFila(fila: Agente[], selecionadoId: string | null): Agente | null {
  const onde = fila.findIndex((a) => a.id === selecionadoId);
  return fila[(onde + 1) % fila.length] ?? null;
}

const ONDE_RESPONDER = { pt: 'Responda no Claude Code.', en: 'Answer in Claude Code.' };

/** A frase do contrato, mais onde responder quando ela ainda não diz. */
export function pedidoPorExtenso(a: Agente, idioma: Idioma): string {
  const texto = frase(a, idioma);
  return a.estado === 'aguardando' && !texto.includes('Claude Code') ? `${texto}. ${ONDE_RESPONDER[idioma]}` : `${texto}.`;
}
