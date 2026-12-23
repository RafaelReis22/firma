import type { FonteDeEventos, Idioma } from '@firma/contrato';
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { Escritorio } from './Escritorio.tsx';
import { ContextoDaLoja } from './estado/contexto.ts';
import { criarLoja } from './estado/loja.ts';
import { guardarIdioma } from './idiomas/idioma.ts';

export interface PropsApp {
  fonte: FonteDeEventos;
  idioma: Idioma;
  /** Ao vivo a lista abre sozinha; no demo, a cena vem primeiro. */
  listaAberta: boolean;
  aoTrocarIdioma?: (idioma: Idioma) => void;
}

export function App({ fonte, idioma: inicial, listaAberta, aoTrocarIdioma }: PropsApp) {
  const [loja] = useState(() => criarLoja(fonte, { idioma: inicial, listaAberta }));
  const idioma = useStore(loja, (s) => s.idioma);

  useEffect(() => loja.ligar(), [loja]);
  useEffect(() => {
    document.documentElement.lang = idioma === 'pt' ? 'pt-BR' : 'en';
  }, [idioma]);
  useEffect(() => loja.subscribe((s, antes) => {
    if (s.idioma === antes.idioma) return;
    guardarIdioma(s.idioma);
    aoTrocarIdioma?.(s.idioma);
  }), [loja, aoTrocarIdioma]);

  return <ContextoDaLoja value={loja}><Escritorio /></ContextoDaLoja>;
}
