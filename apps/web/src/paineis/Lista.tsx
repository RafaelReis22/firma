import { APARENCIA, DEPARTAMENTOS, TEXTO_DA_SAIDA, daNuvem, duracao, frase, nomeDe } from '@firma/contrato';
import type { Agente, EstadoEscritorio, Saida } from '@firma/contrato';
import type { ReactNode } from 'react';
import { useLoja, useTextos } from '../estado/contexto.ts';
import { desdeQuando } from '../estado/ficha.ts';
import { pedidoPorExtenso } from '../estado/fila.ts';
import { agrupar, soDoProjeto } from '../estado/grupos.ts';
import { horaCurta } from '../idiomas/hora.ts';
import { Frase } from './Frase.tsx';
import { Luz } from './Luz.tsx';

function LinhaDeAgente({ agente }: { agente: Agente }) {
  const t = useTextos();
  const { idioma, agora, selecionadoId, selecionar } = useLoja((s) => s);
  const { luz } = APARENCIA[agente.estado];
  const chamando = luz === 'chamando';
  const nome = nomeDe(agente, idioma);
  const texto = chamando ? pedidoPorExtenso(agente, idioma) : frase(agente, idioma);
  const tempo = duracao(desdeQuando(agente), agora);
  const sala = `${DEPARTAMENTOS[agente.departamento].nome[idioma]}${daNuvem(agente.id) ? `, ${t.naNuvem}` : ''}`;
  return (
    <button type="button" data-id={agente.id} className={`linha${chamando ? ' linha--chamando' : ''}`} aria-label={`${nome}: ${texto}, ${tempo}, ${sala}`} aria-current={agente.id === selecionadoId || undefined} onClick={() => selecionar(agente.id)}>
      <Luz luz={luz} />
      <span className="linha__nome">{nome}</span>
      <span className="linha__tempo">{tempo}</span>
      <span className={`linha__frase${agente.estado === 'erro' ? ' linha__frase--falha' : ''}`}>
        {chamando ? texto : <Frase texto={texto} alvo={agente.alvo} />}
      </span>
      <span className="linha__sala">{sala}</span>
    </button>
  );
}

function LinhaDeSaida({ saida }: { saida: Saida }) {
  const t = useTextos();
  const { idioma, selecionadoId, selecionar } = useLoja((s) => s);
  const nome = nomeDe({ titulo: saida.titulo, papel: 'subagente' }, idioma);
  const saiu = horaCurta(saida.saiuEm, idioma);
  const tempo = t.entregouEm(duracao(saida.entrouEm, Date.parse(saida.saiuEm)));
  const sala = DEPARTAMENTOS[saida.departamento].nome[idioma];
  return (
    <button type="button" data-id={saida.id} className="linha linha--saida" aria-label={`${nome}: ${TEXTO_DA_SAIDA[saida.motivo][idioma]} ${tempo}, ${saiu}, ${sala}`} aria-current={saida.id === selecionadoId || undefined} onClick={() => selecionar(saida.id)}>
      <span className="linha__nome">{nome}</span>
      <time className="carimbo" dateTime={saida.saiuEm}>{saiu}</time>
      <span className={`linha__frase${saida.motivo === 'falhou' ? ' linha__frase--falha' : ''}`}>
        {saida.motivo === 'terminou' ? '' : `${TEXTO_DA_SAIDA[saida.motivo][idioma]} `}{tempo}
      </span>
      <span className="linha__sala">{sala}</span>
    </button>
  );
}

export function Grupo<T extends { id: string }>({ titulo, itens, linha }: { titulo: string; itens: T[]; linha: (item: T) => ReactNode }) {
  if (itens.length === 0) return null;
  return (
    <section className="grupo">
      <h2 className="grupo__titulo">{titulo}</h2>
      <ul>{itens.map((item) => <li key={item.id}>{linha(item)}</li>)}</ul>
    </section>
  );
}

export function Lista({ estado }: { estado: EstadoEscritorio }) {
  const t = useTextos();
  const idioma = useLoja((s) => s.idioma);
  const projeto = useLoja((s) => s.projeto);
  const grupos = agrupar(soDoProjeto(estado, projeto));
  const agente = (a: Agente) => <LinhaDeAgente agente={a} />;
  const saida = (s: Saida) => <LinhaDeSaida saida={s} />;
  return (
    <div className="lista">
      <Grupo titulo={t.grupos.precisa} itens={grupos.precisa} linha={agente} />
      <Grupo titulo={t.grupos.trabalhando} itens={grupos.trabalhando} linha={agente} />
      <Grupo titulo={t.grupos.parou} itens={grupos.parou} linha={agente} />
      <Grupo titulo={t.grupos.disponiveis} itens={grupos.disponiveis} linha={agente} />
      <Grupo titulo={APARENCIA.sem_sinal.rotulo[idioma]} itens={grupos.semNoticia} linha={agente} />
      <Grupo titulo={t.grupos.entregues} itens={grupos.entregues} linha={saida} />
      <Grupo titulo={t.grupos.sem_entrega} itens={grupos.semEntrega} linha={saida} />
    </div>
  );
}
