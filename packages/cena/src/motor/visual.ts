import { APARENCIA } from '@firma/contrato';
import type { EstadoAgente } from '@firma/contrato';

/** Segura cada visual por minimoMs, para não piscar. Quem chama por você aparece na hora. */
export class Visual {
  estado: EstadoAgente;
  #desde: number;
  constructor(estado: EstadoAgente, agora: number) {
    this.estado = estado;
    this.#desde = agora;
  }
  /** Devolve true quando o visual mudou. */
  seguir(novo: EstadoAgente, agora: number): boolean {
    if (novo === this.estado) return false;
    const urgente = APARENCIA[novo].luz === 'chamando';
    if (!urgente && agora - this.#desde < APARENCIA[this.estado].minimoMs) return false;
    this.estado = novo;
    this.#desde = agora;
    return true;
  }
}
