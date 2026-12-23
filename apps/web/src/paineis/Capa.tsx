import { useLoja, useTextos } from '../estado/contexto.ts';

/** A imagem é da cena e chega pronta do pacote dela; enquanto não existir, a capa é só texto. */
const [imagem] = Object.values(import.meta.glob<string>('../../../../packages/cena/assets/capa.webp', { eager: true, query: '?url', import: 'default' }));

export const FundoDaCapa = () => (imagem ? <img className="palco__capa" src={imagem} alt="" /> : null);

export function Capa({ celular }: { celular: boolean }) {
  const t = useTextos();
  const alternarLista = useLoja((s) => s.alternarLista);
  return (
    <section className="capa">
      {celular && <FundoDaCapa />}
      <h2 className="capa__titulo">{t.capaTitulo}</h2>
      <p>{t.capaTexto}</p>
      <span className="selo">{t.dadosFicticios}</span>
      {celular ? <p className="capa__convite">{t.abraNoComputador}</p> : <button type="button" className="capa__lista" onClick={alternarLista}>{t.verLista} <kbd aria-hidden="true">L</kbd></button>}
    </section>
  );
}
