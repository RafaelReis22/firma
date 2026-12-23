import { Suspense, useEffect, useState } from 'react';
import { useLoja, useTextos } from './estado/contexto.ts';
import { fichaDe } from './estado/ficha.ts';
import { temWebgl, useMidia } from './estado/midia.ts';
import { vistaDe } from './estado/vista.ts';
import { Abrir } from './paineis/Abrir.tsx';
import { Avisos, TelaVazia } from './paineis/Avisos.tsx';
import { Capa, FundoDaCapa } from './paineis/Capa.tsx';
import { Cartao } from './paineis/Cartao.tsx';
import { Faixa } from './paineis/Faixa.tsx';
import { Painel } from './paineis/Painel.tsx';
import { LimiteDaCena, Palco } from './paineis/Palco.tsx';
import { Topo } from './paineis/Topo.tsx';
import { DarTarefa, podeDarTarefa } from './paineis/so-ao-vivo.ts';
import { useAtalhos } from './paineis/atalhos.ts';

export function Escritorio() {
  const { estado, listaAberta, selecionadoId, foco, aberto, selecionar, alternarLista, verAndar } = useLoja((s) => s);
  const t = useTextos();
  const celular = useMidia('(max-width: 760px)');
  const apertado = useMidia('(max-width: 1199px)');
  const movimentoReduzido = useMidia('(prefers-reduced-motion: reduce)');
  const [cenaFalhou, setCenaFalhou] = useState(false);
  const [webgl] = useState(temWebgl);
  const comCena = webgl && !cenaFalhou && !celular;
  const temGente = estado !== null && Object.keys(estado.agentes).length + estado.saidas.length > 0;
  // Entre lista e cartão não sobra cena nesta largura: o cartão tem a vez, e a lista volta quando ele fecha.
  const cartaoAberto = estado !== null && fichaDe(estado, selecionadoId) !== null;
  const cartaoCobre = cartaoAberto && comCena && apertado;
  const painelVisivel = temGente && (comCena ? listaAberta && !cartaoCobre : true);

  const demo = estado?.modo === 'demo';
  const alternar = () => {
    if (!cartaoCobre) return alternarLista();
    selecionar(null);
    if (!listaAberta) alternarLista();
  };

  useAtalhos(comCena ? alternar : null);
  useEffect(() => {
    document.body.dataset.tela = comCena ? 'cena' : 'lista';
  }, [comCena]);

  return (
    <>
      {comCena && <LimiteDaCena aoFalhar={() => setCenaFalhou(true)}><Palco movimentoReduzido={movimentoReduzido} capa={demo ? <FundoDaCapa /> : null} /></LimiteDaCena>}
      <main className={`moldura moldura--${comCena ? 'cena' : 'lista'}`} data-cartao={cartaoAberto || undefined}>
        <div className="fundo" inert={celular && cartaoAberto}>
          <Topo lista={comCena && temGente ? { aberta: painelVisivel, alternar } : null} />
          {demo && !celular && comCena && !painelVisivel && !cartaoCobre && <Capa celular={false} />}
          {demo && celular && <Capa celular />}
          <div className="chamada">
            {estado && <Faixa estado={estado} />}
            <Avisos />
          </div>
          {painelVisivel && estado && <Painel estado={estado} />}
          <TelaVazia />
          {estado && ((!celular && temGente) || podeDarTarefa(estado)) && (
            <div className="rodape">
              {comCena && vistaDe(estado, { selecionadoId, foco, aberto }).vista !== 'andar' && <button type="button" className="rodape__andar" onClick={verAndar}>{t.verAndar}</button>}
              {!celular && temGente && <Abrir estado={estado} />}
              {DarTarefa && podeDarTarefa(estado) && <Suspense><DarTarefa /></Suspense>}
            </div>
          )}
        </div>
        {estado && <Cartao estado={estado} />}
      </main>
    </>
  );
}
