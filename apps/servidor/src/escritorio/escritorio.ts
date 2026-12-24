import { estadoInicial, reduzir } from '@firma/contrato';
import type { EstadoEscritorio, EventoEscritorio, TipoComando } from '@firma/contrato';

export type Escritorio = ReturnType<typeof criarEscritorio>;

/** O estado vive só em memória (D-07) e muda só por reduzir(). */
export function criarEscritorio(opcoes: { capacidades?: TipoComando[]; projetos?: { id: string; nome: string }[]; nuvem?: boolean } = {}) {
  // Só id e nome: quem chama pode passar o projeto inteiro, e o caminho em disco não pode ir junto.
  let estado = estadoInicial('ao_vivo', opcoes.capacidades, opcoes.projetos?.map(({ id, nome }) => ({ id, nome })), opcoes.nuvem);
  const ouvintes = new Set<(evento: EventoEscritorio) => void>();
  return {
    estado: (): EstadoEscritorio => estado,
    ouvintes: () => ouvintes.size,
    aplicar(eventos: EventoEscritorio[]): void {
      for (const evento of eventos) {
        estado = reduzir(estado, evento);
        for (const avisar of ouvintes) avisar(evento);
      }
    },
    /** Devolve a função que deixa de ouvir. */
    ouvir(avisar: (evento: EventoEscritorio) => void): () => void {
      ouvintes.add(avisar);
      return () => { ouvintes.delete(avisar); };
    },
  };
}
