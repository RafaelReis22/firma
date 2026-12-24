import { FRASE_LEITURA_BASICA } from '@firma/contrato';
import { useLoja, useTextos } from '../estado/contexto.ts';

/** Queda de um ou dois segundos é o servidor reiniciando: não vale susto. */
const TOLERANCIA_S = 2;

export function Avisos() {
  const t = useTextos();
  const estado = useLoja((s) => s.estado);
  const idioma = useLoja((s) => s.idioma);
  const semConexaoHa = useLoja((s) => s.semConexaoHa);
  if (!estado) return null;
  if (semConexaoHa !== null && Number(semConexaoHa) >= TOLERANCIA_S) return <p className="aviso">{t.avisoSemConexao(semConexaoHa)}</p>;
  if (estado.modo === 'demo' && Object.keys(estado.agentes).length === 0) return <p className="aviso">{t.recomeca}</p>;
  if (estado.leitura === 'basica') return <p className="aviso">{FRASE_LEITURA_BASICA[idioma]}</p>;
  return null;
}

export function TelaVazia() {
  const t = useTextos();
  const estado = useLoja((s) => s.estado);
  const conexao = useLoja((s) => s.conexao);
  if (!estado) return conexao === 'sem_conexao' ? <section className="vazio"><p className="vazio__titulo">{t.semConexao}</p><p>{t.nuncaConectou}</p></section> : null;
  if (estado.modo === 'demo' || Object.keys(estado.agentes).length > 0) return null;
  return (
    <section className="vazio">
      <h2 className="vazio__titulo">{t.vazioTitulo}</h2>
      <p>{t.vazioComo}</p>
      <p>{estado.nuvem ? t.vazioComNuvem : t.vazioNuvem}</p>
    </section>
  );
}
