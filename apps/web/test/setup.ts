import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

/** jsdom não tem matchMedia. `midiasLigadas` diz quais consultas valem no teste. */
export const midiasLigadas = new Set<string>();

window.matchMedia = (media: string) => ({ media, matches: midiasLigadas.has(media), addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;

afterEach(() => {
  cleanup();
  midiasLigadas.clear();
  localStorage.clear();
});

/** jsdom conhece <dialog>, mas não sabe abrir nem fechar. */
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
