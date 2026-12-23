import { MAX_TEXTO_TAREFA, arrobaProibida, lerComando } from '@firma/contrato';
import type { Comando } from '@firma/contrato';
import type { ProblemaDoTexto } from './textos.ts';

export function montarTarefa(comandoId: string, projetoId: string, texto: string): Comando {
  return { tipo: 'tarefa.criar', comandoId, projetoId, texto: texto.trim(), confirmado: true };
}

/** A regra é a do contrato, a mesma do servidor; aqui só se descobre qual frase mostrar. */
export function problemaDoTexto(texto: string): ProblemaDoTexto | null {
  if (texto.trim() === '') return 'vazio';
  if (texto.trim().length > MAX_TEXTO_TAREFA) return 'longo';
  if (texto.trimStart().startsWith('/')) return 'barra';
  if (arrobaProibida(texto) === 'protegido') return 'protegido';
  return lerComando(montarTarefa(crypto.randomUUID(), 'qualquer', texto)).ok ? null : 'arquivo';
}
