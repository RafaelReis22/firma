import { CARGOS, DEPARTAMENTOS, TEXTO_DA_SAIDA, daNuvem, nomeDe, podeParar } from '@firma/contrato';
import type { EstadoEscritorio } from '@firma/contrato';
import { Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useLoja, useTextos } from '../estado/contexto.ts';
import { fichaDe, linhasDoCartao } from '../estado/ficha.ts';
import type { Ficha } from '../estado/ficha.ts';
import { pedidoPorExtenso } from '../estado/fila.ts';
import { dolares, hora } from '../idiomas/hora.ts';
import { Frase } from './Frase.tsx';
import { TarefaLancada } from './so-ao-vivo.ts';

const Campo = ({ nome, children }: { nome: string; children: ReactNode }) => <div className="campo"><dt>{nome}</dt><dd>{children}</dd></div>;

function Cabecalho({ ficha, chefe }: { ficha: Ficha; chefe: Ficha | null }) {
  const t = useTextos();
  const { idioma, selecionar, entrarNaSala } = useLoja((s) => s);
  const titulo = useRef<HTMLHeadingElement>(null);
  const departamento = DEPARTAMENTOS[ficha.departamento].nome[idioma];
  const sala = ficha.presente?.sala ?? null;
  const deQuemE = ficha.presente?.departamentoDaSala ?? ficha.departamento;
  const nomeDaSala = DEPARTAMENTOS[deQuemE].nome[idioma];
  const irParaSala = (rotulo: string) => (sala === null ? rotulo : <button type="button" className="elo" aria-label={t.irParaSala(nomeDaSala)} onClick={() => entrarNaSala(sala)}>{rotulo}</button>);

  useEffect(() => titulo.current?.focus({ preventScroll: true }), [ficha.id]);

  return (
    <header className="cartao__cabecalho">
      <button type="button" className="cartao__fechar" aria-label={t.fechar} onClick={() => selecionar(null)}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9l-9 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
      <h2 className="cartao__nome" id="cartao-nome" tabIndex={-1} ref={titulo}>{nomeDe(ficha, idioma)}</h2>
      <p className="cartao__cargo">
        {ficha.cargo !== null && `${CARGOS.get(ficha.cargo)?.nome[idioma]}, `}
        {deQuemE === ficha.departamento ? irParaSala(departamento) : departamento}
      </p>
      <dl className="cartao__campos">
        {chefe && <Campo nome={t.chamadoPor}><button type="button" className="elo" onClick={() => selecionar(chefe.id)}>{nomeDe(chefe, idioma)}</button></Campo>}
        {deQuemE !== ficha.departamento && <Campo nome={t.sala}>{irParaSala(nomeDaSala)}</Campo>}
        <Campo nome={t.projetoDoAgente}>{ficha.projeto}</Campo>
        {daNuvem(ficha.id) && <Campo nome={t.onde}>{t.ondeNuvem}</Campo>}
        {ficha.modelo !== null && <Campo nome={t.modelo}>{ficha.modelo}</Campo>}
        <Campo nome={t.entrou}><time className="carimbo" dateTime={ficha.entrouEm}>{hora(ficha.entrouEm, idioma)}</time></Campo>
        {ficha.presente && ficha.presente.custoUsd !== null && <Campo nome={t.gasto}>{dolares(ficha.presente.custoUsd, idioma)}</Campo>}
      </dl>
    </header>
  );
}

function Batidas({ ficha }: { ficha: Ficha }) {
  const t = useTextos();
  const idioma = useLoja((s) => s.idioma);
  const agora = useLoja((s) => s.agora);
  const linhas = linhasDoCartao(ficha, idioma, agora);
  const { presente } = ficha;
  const chamando = presente?.estado === 'aguardando' || presente?.estado === 'bloqueado';
  if (linhas.length === 0) return null;
  return (
    <table className="batidas">
      <thead><tr><th scope="col">{t.hora}</th><th scope="col">{t.oQueFez}</th><th scope="col">{t.tempo}</th></tr></thead>
      <tbody>
        {linhas.map((l) => (
          <tr key={`${l.em}${l.texto}`} className={l.agora ? `batida--agora${chamando ? ' batida--chamando' : ''}` : undefined}>
            <td><time className="carimbo" dateTime={l.em}>{hora(l.em, idioma)}</time></td>
            <td>{l.agora && chamando ? pedidoPorExtenso(presente, idioma) : <Frase texto={l.texto} alvo={l.alvo} />}</td>
            <td>{l.tempo}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Fechou o cartão, o foco volta para onde estava; se a lista foi refeita nesse meio-tempo, para a linha do mesmo agente. */
function useDevolverFoco(id: string | null) {
  const origem = useRef<Element | null>(null);
  const ultimo = useRef(id);
  const aberto = id !== null;
  useLayoutEffect(() => {
    if (aberto) origem.current = document.activeElement;
  }, [aberto]);
  useEffect(() => {
    if (id !== null) ultimo.current = id;
  }, [id]);
  useEffect(() => {
    if (!aberto) return;
    return () => {
      if (document.activeElement !== document.body) return;
      const linha = document.querySelector<HTMLElement>(`[data-id="${CSS.escape(ultimo.current ?? '')}"]`);
      const alvo = origem.current?.isConnected && origem.current !== document.body ? origem.current : linha;
      if (alvo instanceof HTMLElement) alvo.focus({ preventScroll: true });
    };
  }, [aberto]);
}

export function Cartao({ estado }: { estado: EstadoEscritorio }) {
  const t = useTextos();
  const { idioma, selecionadoId } = useLoja((s) => s);
  const ficha = fichaDe(estado, selecionadoId);
  useDevolverFoco(ficha?.id ?? null);

  if (!ficha) return null;
  return (
    <div className="cartao">
      <aside className="cartao__papel" aria-label={t.cartao}>
        <Cabecalho ficha={ficha} chefe={fichaDe(estado, ficha.paiId)} />
        {ficha.saiuEm !== null && (
          <p className={`cartao__saida${ficha.motivo === 'falhou' ? ' cartao__saida--falha' : ''}`}>
            {ficha.motivo !== null && <strong>{TEXTO_DA_SAIDA[ficha.motivo][idioma]}</strong>}
            <span>{t.saiuAs} <time className="carimbo" dateTime={ficha.saiuEm}>{hora(ficha.saiuEm, idioma)}</time></span>
          </p>
        )}
        <div className="cartao__rolagem">
          {TarefaLancada && ficha.presente && podeParar(ficha.presente) && <Suspense><TarefaLancada key={ficha.id} agente={ficha.presente} /></Suspense>}
          <Batidas ficha={ficha} />
        </div>
      </aside>
    </div>
  );
}
