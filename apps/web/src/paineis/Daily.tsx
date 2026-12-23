import { SELO_DAILY, TEXTO_DA_DAILY, TEXTO_DA_SITUACAO, TEXTO_DO_RESULTADO, daily, duracao, encontros, frase, nomeDe } from '@firma/contrato';
import type { Agente, Encontro, EstadoEscritorio } from '@firma/contrato';
import { useLoja, useTextos } from '../estado/contexto.ts';
import { desdeQuando, fichaDe } from '../estado/ficha.ts';
import { hora, horaCurta } from '../idiomas/hora.ts';
import { Frase } from './Frase.tsx';

interface Item {
  id: string;
  nome: string;
  texto: string;
  alvo: string | null;
  lado: string;
  carimbo: boolean;
}

function Coluna({ titulo, itens, falha }: { titulo: string; itens: Item[]; falha?: boolean }) {
  const t = useTextos();
  const selecionar = useLoja((s) => s.selecionar);
  const selecionadoId = useLoja((s) => s.selecionadoId);
  return (
    <section className="grupo">
      <h2 className="grupo__titulo">{titulo}</h2>
      {itens.length === 0 && <p className="grupo__nada">{t.nadaAinda}</p>}
      <ul>
        {itens.map((i) => (
          <li key={i.id}>
            <button type="button" data-id={i.id} className="linha linha--daily" aria-label={`${i.nome}: ${i.texto}, ${i.lado}`} aria-current={i.id === selecionadoId || undefined} onClick={() => selecionar(i.id)}>
              <span className="linha__nome">{i.nome}</span>
              <span className={i.carimbo ? 'linha__tempo carimbo' : 'linha__tempo'}>{i.lado}</span>
              <span className={`linha__frase${falha ? ' linha__frase--travado' : ''}`}><Frase texto={i.texto} alvo={i.alvo} /></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Passagem({ encontro, estado }: { encontro: Encontro; estado: EstadoEscritorio }) {
  const t = useTextos();
  const { idioma, selecionar } = useLoja((s) => s);
  const chefe = nomeDe(fichaDe(estado, encontro.chefeId) ?? { titulo: null, papel: 'principal' }, idioma);
  return (
    <li className="passagem">
      <p className="passagem__titulo">{t.chamou(chefe, encontro.participantes.length)}</p>
      <p className="passagem__quando"><time className="carimbo" dateTime={encontro.inicio}>{hora(encontro.inicio, idioma)}</time> {TEXTO_DA_SITUACAO[encontro.situacao][idioma]}</p>
      <ul>
        {encontro.participantes.map((p) => (
          <li key={p.id}>
            <button type="button" className="passagem__tarefa" onClick={() => selecionar(p.id)}>
              <span>{nomeDe({ titulo: p.titulo, papel: 'subagente' }, idioma)}</span>
              <span className={p.resultado === 'falhou' ? 'linha__frase--falha' : undefined}>{TEXTO_DO_RESULTADO[p.resultado][idioma]}</span>
            </button>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** Só fatos do histórico: o selo fica à vista o tempo todo, porque ninguém conversou. */
export function Daily({ estado }: { estado: EstadoEscritorio }) {
  const t = useTextos();
  const idioma = useLoja((s) => s.idioma);
  const agora = useLoja((s) => s.agora);
  const { terminaram, andando, travados } = daily(estado);
  const passagens = encontros(estado);
  const doAgente = (a: Agente): Item => ({ id: a.id, nome: nomeDe(a, idioma), texto: frase(a, idioma), alvo: a.alvo, lado: duracao(desdeQuando(a), agora), carimbo: false });
  return (
    <>
      <p className="daily__selo">{SELO_DAILY[idioma]}</p>
      <div className="painel__rolagem">
        <div className="lista">
          <Coluna titulo={TEXTO_DA_DAILY.travados[idioma]} itens={travados.map(doAgente)} falha />
          <Coluna titulo={TEXTO_DA_DAILY.andando[idioma]} itens={andando.map(doAgente)} />
          <Coluna titulo={TEXTO_DA_DAILY.terminaram[idioma]} itens={terminaram.toReversed().map((s) => ({ id: s.id, nome: nomeDe({ titulo: s.titulo, papel: 'subagente' }, idioma), texto: t.entregouEm(duracao(s.entrouEm, Date.parse(s.saiuEm))), alvo: null, lado: horaCurta(s.saiuEm, idioma), carimbo: true }))} />
          <section className="grupo">
            <h2 className="grupo__titulo">{t.passagens}</h2>
            {passagens.length === 0 && <p className="grupo__nada">{t.nadaAinda}</p>}
            <ul>{passagens.map((e) => <Passagem key={e.id} encontro={e} estado={estado} />)}</ul>
          </section>
        </div>
      </div>
    </>
  );
}
