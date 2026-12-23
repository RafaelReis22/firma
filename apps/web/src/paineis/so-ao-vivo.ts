import type { EstadoEscritorio } from '@firma/contrato';
import { lazy } from 'react';

/** Tudo de `comandos/` passa por aqui. No demo a constante apaga os imports, e o código nem chega ao site público. */
export const DarTarefa = __DEMO__ ? null : lazy(() => import('../comandos/DarTarefa.tsx'));
export const TarefaLancada = __DEMO__ ? null : lazy(() => import('../comandos/TarefaLancada.tsx'));

export const podeDarTarefa = (estado: EstadoEscritorio) => !__DEMO__ && estado.capacidades.includes('tarefa.criar') && estado.projetos.length > 0;
