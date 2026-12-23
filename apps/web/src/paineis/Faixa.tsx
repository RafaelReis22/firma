import { contar, nomeDe } from '@firma/contrato';
import type { EstadoEscritorio } from '@firma/contrato';
import { useEffect } from 'react';
import { useLoja, useTextos } from '../estado/contexto.ts';
import { filaDeQuemPrecisa, pedidoPorExtenso } from '../estado/fila.ts';

/** O aviso também na aba, para quem está em outra janela. */
function useAvisoNaAba(quantos: number, chamada: string) {
  useEffect(() => {
    document.title = quantos > 0 ? `(${quantos}) ${chamada} · Firma` : 'Firma';
    const icone = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icone) icone.href = `${import.meta.env.BASE_URL}${quantos > 0 ? 'luz-chamando' : 'luz'}.svg`;
  }, [quantos, chamada]);
}

export function Faixa({ estado }: { estado: EstadoEscritorio }) {
  const t = useTextos();
  const { idioma, selecionadoId, irAoProximo, selecionar } = useLoja((s) => s);
  const conta = contar(estado);
  useAvisoNaAba(conta.precisam + conta.bloqueados, t.precisaDeVoce);

  const fila = filaDeQuemPrecisa(estado);
  const onde = Math.max(0, fila.findIndex((a) => a.id === selecionadoId));
  const quem = fila[onde];
  const novo = fila.toSorted((a, b) => b.estadoDesde.localeCompare(a.estadoDesde))[0];
  return (
    <>
      <p className="so-leitor" role="status">{novo && `${t.precisaDeVoce}: ${nomeDe(novo, idioma)}. ${pedidoPorExtenso(novo, idioma)}`}</p>
      {quem && (
        <button type="button" className="faixa" aria-keyshortcuts="N" onClick={() => (quem.id === selecionadoId ? irAoProximo() : selecionar(quem.id))}>
          <span className="faixa__texto"><strong>{nomeDe(quem, idioma)}:</strong> {pedidoPorExtenso(quem, idioma)}</span>
          {fila.length > 1 && <span className="faixa__posicao">{t.posicao(onde + 1, fila.length)}</span>}
          <kbd aria-hidden="true">N</kbd>
        </button>
      )}
    </>
  );
}
