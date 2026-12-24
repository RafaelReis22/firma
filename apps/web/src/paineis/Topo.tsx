import { contar } from '@firma/contrato';
import { useLoja, useTextos } from '../estado/contexto.ts';

function Situacao() {
  const t = useTextos();
  const conexao = useLoja((s) => s.conexao);
  const demo = useLoja((s) => s.estado?.modo === 'demo');
  if (conexao !== 'conectado') return <span className="selo">{conexao === 'conectando' ? t.conectando : t.semConexao}</span>;
  return <span className="selo">{demo ? t.demonstracao : t.aoVivo}</span>;
}

export function Topo({ lista, abrirCentral }: { lista: { aberta: boolean; alternar: () => void } | null; abrirCentral: (() => void) | null }) {
  const t = useTextos();
  const { estado, idioma, trocarIdioma } = useLoja((s) => s);
  const conta = estado && contar(estado);
  return (
    <header className="topo">
      <h1 className="topo__nome">Firma</h1>
      <Situacao />
      <button type="button" className="topo__idioma" aria-label={t.trocarIdioma} lang={idioma === 'pt' ? 'en' : 'pt-BR'} onClick={() => trocarIdioma(idioma === 'pt' ? 'en' : 'pt')}>
        <span data-atual={idioma === 'pt' || undefined}>PT</span>/<span data-atual={idioma === 'en' || undefined}>EN</span>
      </button>
      {conta && (
        <p className="topo__conta">
          <span>{t.trabalhando(conta.trabalhando)}</span>
          {conta.semMesa > 0 && <span className="topo__menor">{t.semMesa(conta.semMesa)}</span>}
        </p>
      )}
      {lista && <button type="button" className="topo__lista" aria-expanded={lista.aberta} aria-controls="painel" onClick={lista.alternar}>{t.lista} <kbd aria-hidden="true">L</kbd></button>}
      {abrirCentral && <button type="button" className="topo__lista topo__central botao-central" onClick={abrirCentral}>{t.central}</button>}
    </header>
  );
}
