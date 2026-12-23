import type { EstadoEscritorio, PropsCena } from '@firma/contrato';
import type { Loja } from './loja.ts';

/** A câmera sai do que está escolhido: pessoa, depois sala, depois o andar inteiro. */
export function vistaDe(estado: EstadoEscritorio, { selecionadoId, foco, aberto }: Pick<Loja, 'selecionadoId' | 'foco' | 'aberto'>): Pick<PropsCena, 'vista' | 'salaEmFoco'> {
  const selecionado = selecionadoId === null ? undefined : estado.agentes[selecionadoId];
  if (selecionado && selecionado.sala !== null) return { vista: 'mesa', salaEmFoco: selecionado.sala };
  if (aberto !== null && (aberto.tipo === 'projeto' || aberto.tipo === 'daily')) return { vista: 'sala', salaEmFoco: 0 };
  const ocupadas = new Set(Object.values(estado.agentes).map((a) => a.sala).filter((s) => s !== null));
  if (foco === 'auto') return ocupadas.size === 1 ? { vista: 'sala', salaEmFoco: [...ocupadas][0]! } : { vista: 'andar', salaEmFoco: null };
  if (foco === 'andar' || (foco !== 0 && !ocupadas.has(foco))) return { vista: 'andar', salaEmFoco: null };
  return { vista: 'sala', salaEmFoco: foco };
}
