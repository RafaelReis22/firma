import { createContext, use } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import { TEXTOS } from '../idiomas/textos.ts';
import type { Loja } from './loja.ts';

export const ContextoDaLoja = createContext<StoreApi<Loja> | null>(null);

export function useLoja<T>(escolher: (s: Loja) => T): T {
  const loja = use(ContextoDaLoja);
  if (!loja) throw new Error('useLoja fora do ContextoDaLoja');
  return useStore(loja, escolher);
}

export const useTextos = () => TEXTOS[useLoja((s) => s.idioma)];
