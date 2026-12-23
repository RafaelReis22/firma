import { lerEvento } from '@firma/contrato';
import type { EventoEscritorio } from '@firma/contrato';

/** Linha que o contrato reprova derruba a fita inteira: demo pela metade contaria uma história falsa. */
export function lerFita(texto: string): EventoEscritorio[] {
  return texto.trim().split('\n').map((linha, i) => {
    const evento = lerEvento(JSON.parse(linha));
    if (!evento) throw new Error(`fita: linha ${i + 1} reprovada pelo contrato`);
    return evento;
  });
}
