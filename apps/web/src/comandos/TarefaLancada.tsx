import type { Agente, ResultadoTarefa } from '@firma/contrato';
import { useEffect, useState } from 'react';
import { useLoja } from '../estado/contexto.ts';
import { buscarResultado, enviarComando } from './api.ts';
import { TEXTOS_DE_COMANDO } from './textos.ts';

type Achado = ResultadoTarefa | 'perdida' | 'sem_resposta';

/** A resposta nunca vem em evento: é buscada quando o agente para, e de novo se ele mudar de situação. */
function useResultado(agente: Agente): { achado: Achado | null; buscarDeNovo: () => void } {
  const parou = agente.estado === 'ocioso' || agente.estado === 'erro';
  const [vez, setVez] = useState(0);
  const chave = `${agente.id} ${agente.estado} ${agente.detalhe} ${vez}`;
  const [guardado, setGuardado] = useState<{ chave: string; achado: Achado } | null>(null);
  useEffect(() => {
    if (!parou) return;
    const cancelar = new AbortController();
    void buscarResultado(agente.id, cancelar.signal).then((r) => {
      if (!cancelar.signal.aborted) setGuardado({ chave, achado: r ?? 'sem_resposta' });
    });
    return () => cancelar.abort();
  }, [parou, chave, agente.id]);
  return { achado: guardado?.chave === chave ? guardado.achado : null, buscarDeNovo: () => setVez((n) => n + 1) };
}

/** O mesmo comando para a tarefa que roda e tira da sala a que terminou; por isso a pergunta muda. */
function Encerrar({ agenteId, rotulo, pergunta, sim, nao }: { agenteId: string; rotulo: string; pergunta: string | null; sim: string; nao: string }) {
  const t = TEXTOS_DE_COMANDO[useLoja((s) => s.idioma)];
  const [passo, setPasso] = useState<'inicio' | 'pergunta' | 'enviando' | 'voltou'>('inicio');
  const [erro, setErro] = useState<string | null>(null);

  const encerrar = async () => {
    setPasso('enviando');
    setErro(null);
    const resposta = await enviarComando({ tipo: 'agente.parar', comandoId: crypto.randomUUID(), agenteId, confirmado: true });
    // Aceito, segue "Parando…" até o agente sair da sala: quem confirma que parou é o servidor.
    if (resposta?.aceito || (resposta && resposta.erro.codigo === 'conflito')) return;
    setErro(!resposta ? t.semResposta : resposta.erro.codigo === 'nao_encontrado' ? t.jaSaiu : t.erro[resposta.erro.codigo]);
    setPasso('voltou');
  };

  if (passo === 'enviando') return <p className="lancada__acoes" role="status">{t.parando}</p>;
  if (passo === 'pergunta') {
    return (
      <div className="lancada__acoes" role="group" aria-label={rotulo}>
        <p>{pergunta}</p>
        <button type="button" className="botao botao--forte" onClick={encerrar}>{sim}</button>
        <button type="button" className="botao" autoFocus onClick={() => setPasso('voltou')}>{nao}</button>
      </div>
    );
  }
  return (
    <div className="lancada__acoes">
      <button type="button" className="botao" autoFocus={passo === 'voltou'} onClick={() => (pergunta === null ? void encerrar() : setPasso('pergunta'))}>{rotulo}</button>
      <p className="tarefa__erro" role="alert">{erro}</p>
    </div>
  );
}

export default function TarefaLancada({ agente }: { agente: Agente }) {
  const t = TEXTOS_DE_COMANDO[useLoja((s) => s.idioma)];
  const { achado, buscarDeNovo } = useResultado(agente);
  const parou = agente.estado === 'ocioso' || agente.estado === 'erro';
  const rodando = !parou || (typeof achado === 'object' && achado?.situacao === 'rodando');

  if (rodando) return <section className="lancada"><Encerrar key="parar" agenteId={agente.id} rotulo={t.parar} pergunta={t.pararMesmo} sim={t.simParar} nao={t.continuar} /></section>;
  if (achado === null) return <section className="lancada"><p role="status">{t.buscando}</p></section>;
  if (achado === 'sem_resposta') return <section className="lancada"><p role="alert">{t.naoBuscou}</p><button type="button" className="botao" onClick={buscarDeNovo}>{t.tentarDeNovo}</button></section>;
  if (achado === 'perdida' || achado.texto === null) {
    return (
      <section className="lancada">
        <p role="status">{achado === 'perdida' ? t.perdida : t.falhou}</p>
        <Encerrar key="tirar" agenteId={agente.id} rotulo={t.tirarDaSala} pergunta={null} sim="" nao="" />
      </section>
    );
  }
  return (
    <section className="lancada" aria-labelledby="lancada-resposta">
      <h3 className="lancada__titulo" id="lancada-resposta">{t.resposta}</h3>
      <p className="lancada__texto">{achado.texto}</p>
      <Encerrar key="descartar" agenteId={agente.id} rotulo={t.descartar} pergunta={t.descartarMesmo} sim={t.simDescartar} nao={t.voltar} />
    </section>
  );
}
