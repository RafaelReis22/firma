import { grupoDe } from '@firma/contrato';
import type { Agente, EstadoEscritorio, Grupo, Saida } from '@firma/contrato';
import { filaDeQuemPrecisa } from './fila.ts';

export interface Grupos {
  precisa: Agente[];
  trabalhando: Agente[];
  /** A tarefa falhou e ninguém está mexendo nela. */
  parou: Agente[];
  disponiveis: Agente[];
  /** Fora de "Disponíveis" de propósito: sem notícia não é estar livre. */
  semNoticia: Agente[];
  entregues: Saida[];
  semEntrega: Saida[];
}

/** A lista segue as salas, que não mudam: ninguém pula de linha quando troca de ação. */
const porLugar = (a: Agente, b: Agente) => (a.sala ?? 99) - (b.sala ?? 99) || (a.mesa ?? 99) - (b.mesa ?? 99) || a.entrouEm.localeCompare(b.entrouEm);

export function agrupar(estado: EstadoEscritorio): Grupos {
  const todos = Object.values(estado.agentes).sort(porLugar), so = (grupo: Grupo) => todos.filter((a) => grupoDe(a) === grupo);
  const recentes = estado.saidas.toReversed();
  return {
    precisa: filaDeQuemPrecisa(estado),
    trabalhando: so('trabalhando'),
    parou: so('parou'),
    disponiveis: so('disponivel'),
    semNoticia: so('sem_noticia'),
    entregues: recentes.filter((s) => s.motivo === 'terminou'),
    semEntrega: recentes.filter((s) => s.motivo !== 'terminou'),
  };
}

export function projetosDe(estado: EstadoEscritorio): string[] {
  return [...new Set(Object.values(estado.agentes).map((a) => a.projeto))].sort((a, b) => a.localeCompare(b));
}

export function soDoProjeto(estado: EstadoEscritorio, projeto: string | null): EstadoEscritorio {
  if (projeto === null) return estado;
  return { ...estado, agentes: Object.fromEntries(Object.entries(estado.agentes).filter(([, a]) => a.projeto === projeto)) };
}
