import { Component, Suspense, lazy, memo, use, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { ContextoDaLoja, useLoja } from '../estado/contexto.ts';
import { soDoProjeto } from '../estado/grupos.ts';
import { vistaDe } from '../estado/vista.ts';

const Cena = lazy(async () => ({ default: (await import('@firma/cena')).Cena }));

/** Se a cena quebrar ou não baixar, a lista assume a tela. */
export class LimiteDaCena extends Component<{ aoFalhar: () => void; children: ReactNode }, { falhou: boolean }> {
  override state = { falhou: false };
  static getDerivedStateFromError() {
    return { falhou: true };
  }
  override componentDidCatch() {
    this.props.aoFalhar();
  }
  override render() {
    return this.state.falhou ? null : this.props.children;
  }
}

const qualidade = navigator.hardwareConcurrency < 4 ? 'baixa' : 'alta';

export const Palco = memo(function Palco({ movimentoReduzido, capa }: { movimentoReduzido: boolean; capa: ReactNode }) {
  const completo = useLoja((s) => s.estado);
  const projeto = useLoja((s) => s.projeto);
  const parado = useLoja((s) => s.conexao === 'sem_conexao');
  const selecionadoId = useLoja((s) => s.selecionadoId);
  const foco = useLoja((s) => s.foco);
  const aberto = useLoja((s) => s.aberto);
  const idioma = useLoja((s) => s.idioma);
  const selecionar = useLoja((s) => s.selecionar);
  const entrarNaSala = useLoja((s) => s.entrarNaSala);
  const relogio = useLoja((s) => s.relogio);
  const naCentral = useLoja((s) => s.central !== null);
  const loja = use(ContextoDaLoja)!;
  // Clicar no globo ou na mesa da Oficina abre a Central.
  useEffect(() => {
    let soltar: (() => void) | null = null, vivo = true;
    import('@firma/cena').then(({ ouvirMesa }) => { if (vivo) soltar = ouvirMesa(() => loja.getState().abrirCentral()); }, () => {});
    return () => { vivo = false; soltar?.(); };
  }, [loja]);
  const estado = useMemo(() => completo && soDoProjeto(completo, projeto), [completo, projeto]);
  return (
    <div className={`palco${parado ? ' palco--parado' : ''}${naCentral ? ' palco--central' : ''}`}>
      <Suspense fallback={capa}>
        {estado && (
          <Cena
            estado={estado}
            {...vistaDe(estado, { selecionadoId, foco, aberto })}
            selecionadoId={selecionadoId}
            aoSelecionar={selecionar}
            aoEntrarNaSala={entrarNaSala}
            aberto={aberto}
            idioma={idioma}
            agora={relogio}
            movimentoReduzido={movimentoReduzido}
            qualidade={qualidade}
          />
        )}
      </Suspense>
    </div>
  );
});
