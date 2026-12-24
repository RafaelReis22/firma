import { use, useEffect, useRef } from 'react';
import { ContextoDaLoja } from '../estado/contexto.ts';

/** Tecla solta só vale fora de campo de texto e sem caixa aberta: mesmo com o foco solto, o Esc é da caixa. */
export const atalhoLivre = (e: KeyboardEvent) =>
  !e.ctrlKey && !e.metaKey && !e.altKey && !e.defaultPrevented && document.querySelector('dialog[open]') === null && !(e.target instanceof HTMLElement && e.target.matches('input, textarea, select'));

/** N vai a quem precisa, L abre a lista, C abre e fecha a Central, Esc volta um passo. */
export function useAtalhos(alternarLista: (() => void) | null, podeCentral: boolean): void {
  const loja = use(ContextoDaLoja)!;
  const alternar = useRef(alternarLista);
  useEffect(() => {
    alternar.current = alternarLista;
  });
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => {
      if (!atalhoLivre(e)) return;
      const s = loja.getState();
      const tecla = e.key.toLowerCase();
      if (tecla === 'n') s.irAoProximo();
      else if (tecla === 'l' && alternar.current) alternar.current();
      else if (tecla === 'c' && podeCentral && !e.repeat) (s.central ? s.fecharCentral : s.abrirCentral)();
      else if (tecla === 'escape') {
        if (s.central !== null) s.fecharCentral();
        else if (s.selecionadoId !== null) s.selecionar(null);
        else if (s.aberto !== null) s.abrirNaMesa(null);
        else if (typeof s.foco === 'number') s.verAndar();
        else return;
      } else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', ouvir);
    return () => document.removeEventListener('keydown', ouvir);
  }, [loja, podeCentral]);
}
