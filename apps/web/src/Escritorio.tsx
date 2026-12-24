import { Suspense, useEffect, useState } from 'react';
import { useLoja, useTextos } from './estado/contexto.ts';
import { fichaDe } from './estado/ficha.ts';
import { temWebgl, useMidia } from './estado/midia.ts';
import { vistaDe } from './estado/vista.ts';
import { Abrir } from './paineis/Abrir.tsx';
import { Avisos, TelaVazia } from './paineis/Avisos.tsx';
import { Capa, FundoDaCapa } from './paineis/Capa.tsx';
import { Cartao } from './paineis/Cartao.tsx';
import { Central } from './paineis/Central.tsx';
import { Faixa } from './paineis/Faixa.tsx';
import { Painel } from './paineis/Painel.tsx';
import { LimiteDaCena, Palco } from './paineis/Palco.tsx';
import { Topo } from './paineis/Topo.tsx';
import { DarTarefa, podeDarTarefa } from './paineis/so-ao-vivo.ts';
import { useAtalhos } from './paineis/atalhos.ts';

export function Escritorio() {
  const { estado, listaAberta, selecionadoId, foco, aberto, central, selecionar, alternarLista, verAndar, abrirCentral } = useLoja((s) => s);
  const t = useTextos();
  const celular = useMidia('(max-width: 760px)');
  const apertado = useMidia('(max-width: 1199px)');
  const movimentoReduzido = useMidia('(prefers-reduced-motion: reduce)');
  const [cenaFalhou, setCenaFalhou] = useState(false);
  const [webgl] = useState(temWebgl);
  const comCena = webgl && !cenaFalhou && !celular;
  const temGente = estado !== null && Object.keys(estado.agentes).length + estado.saidas.length > 0;
  // Entre lista e cartão não sobra cena nesta largura: o cartão tem a vez, e a lista volta quando ele fecha.
  // Com a Central aberta, topo, aviso e lista continuam; o resto sai da frente até ela fechar.
  const naCentral = central !== null && webgl && estado !== null;
  const cartaoAberto = !naCentral && estado !== null && fichaDe(estado, selecionadoId) !== null;
  const cartaoCobre = cartaoAberto && comCena && apertado;
  const painelVisivel = temGente && (comCena ? listaAberta && !cartaoCobre : !naCentral);

  const demo = estado?.modo === 'demo';
  const alternar = () => {
    if (!cartaoCobre) return alternarLista();
    selecionar(null);
    if (!listaAberta) alternarLista();
  };

  useAtalhos(comCena ? alternar : null, webgl && temGente);
  useEffect(() => {
    document.body.dataset.tela = comCena ? 'cena' : 'lista';
  }, [comCena]);

  return (
    <>
      {comCena && <LimiteDaCena aoFalhar={() => setCenaFalhou(true)}><Palco movimentoReduzido={movimentoReduzido} capa={demo ? <FundoDaCapa /> : null} /></LimiteDaCena>}
      {naCentral && <Central estado={estado} comCena={comCena} comLista={painelVisivel} movimentoReduzido={movimentoReduzido} />}
      <main className={`moldura moldura--${comCena ? 'cena' : 'lista'}${naCentral ? ' moldura--na-central' : ''}`} data-cartao={cartaoAberto || undefined}>
        <div className="fundo" inert={celular && cartaoAberto}>
          <Topo lista={comCena && temGente ? { aberta: painelVisivel, alternar } : null} abrirCentral={celular && webgl && temGente && !naCentral ? () => abrirCentral() : null} />
          {demo && !naCentral && !celular && comCena && !painelVisivel && !cartaoCobre && <Capa celular={false} />}
          {demo && !naCentral && celular && <Capa celular />}
          <div className="chamada">
            {estado && <Faixa estado={estado} />}
            <Avisos />
          </div>
          {painelVisivel && estado && <Painel estado={estado} />}
          {!naCentral && <TelaVazia />}
          {estado && !naCentral && ((!celular && temGente) || podeDarTarefa(estado)) && (
            <div className="rodape">
              {comCena && vistaDe(estado, { selecionadoId, foco, aberto }).vista !== 'andar' && <button type="button" className="rodape__andar" onClick={verAndar}>{t.verAndar}</button>}
              {!celular && temGente && <Abrir estado={estado} />}
              {!celular && webgl && temGente && <button type="button" className="rodape__central botao-central" aria-keyshortcuts="C" onClick={() => abrirCentral()}>{t.central} <kbd aria-hidden="true">C</kbd></button>}
              {DarTarefa && podeDarTarefa(estado) && <Suspense><DarTarefa /></Suspense>}
            </div>
          )}
        </div>
        {estado && !naCentral && <Cartao estado={estado} />}
      </main>
    </>
  );
}
