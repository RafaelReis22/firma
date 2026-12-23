import { PROLOGO_MS, estadoInicial, reduzir } from '@firma/contrato';
import type { EstadoEscritorio, EventoEscritorio, FonteDeEventos } from '@firma/contrato';

type Ouvinte = Parameters<FonteDeEventos['iniciar']>[0];

export interface FonteFita extends FonteDeEventos {
  /** Mesma história em outro idioma: troca os eventos sem voltar ao começo. */
  trocarFita(eventos: EventoEscritorio[]): void;
}

/** Tempo com o escritório vazio antes de a fita recomeçar do prólogo. */
export const PAUSA_NO_FIM_MS = 4000;

export function criarFonteFita(
  fita: EventoEscritorio[],
  { modo = 'demo', relogio = () => performance.now() }: { modo?: EstadoEscritorio['modo']; relogio?: () => number } = {},
): FonteFita {
  let eventos = fita;
  let partida = relogio();
  let proximo = 0;
  let ouvinte: Ouvinte | null = null;
  let alarme: ReturnType<typeof setTimeout> | undefined;

  const comeco = () => Date.parse(eventos[0]!.em);
  const quando = (e: EventoEscritorio) => Date.parse(e.em) - comeco();
  const fim = () => quando(eventos.at(-1)!);
  const posicao = () => Math.min(PROLOGO_MS + relogio() - partida, fim() + PAUSA_NO_FIM_MS);

  const mostrarAte = (limite: number) => {
    let estado = estadoInicial(modo);
    proximo = 0;
    while (proximo < eventos.length && quando(eventos[proximo]!) <= limite) estado = reduzir(estado, eventos[proximo++]!);
    ouvinte?.aoInstantaneo(estado);
  };
  const recomecar = () => {
    partida = relogio();
    mostrarAte(PROLOGO_MS);
  };
  const avancar = () => {
    clearTimeout(alarme);
    if (!ouvinte) return;
    if (posicao() >= fim() + PAUSA_NO_FIM_MS) recomecar();
    while (proximo < eventos.length && quando(eventos[proximo]!) <= posicao()) ouvinte.aoEvento(eventos[proximo++]!);
    const alvo = proximo < eventos.length ? quando(eventos[proximo]!) : fim() + PAUSA_NO_FIM_MS;
    alarme = setTimeout(avancar, Math.max(0, alvo - posicao()));
  };

  return {
    agora: () => comeco() + posicao(),
    trocarFita(outra) {
      eventos = outra;
      mostrarAte(posicao());
      avancar();
    },
    iniciar(novo) {
      ouvinte = novo;
      recomecar();
      novo.aoConexao('conectado');
      avancar();
      return () => {
        ouvinte = null;
        clearTimeout(alarme);
      };
    },
  };
}
