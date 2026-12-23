import { MAX_TEXTO_TAREFA } from '@firma/contrato';
import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useLoja } from '../estado/contexto.ts';
import { dolares } from '../idiomas/hora.ts';
import { enviarComando } from './api.ts';
import { TEXTOS_DE_COMANDO } from './textos.ts';
import { montarTarefa, problemaDoTexto } from './validar.ts';

/** O mesmo de `--max-budget-usd` no servidor (BASE §10). */
const TETO_USD = 0.5;
const AVISAR_TAMANHO_EM = MAX_TEXTO_TAREFA - 200;

export default function DarTarefa() {
  const idioma = useLoja((s) => s.idioma);
  const projetos = useLoja((s) => s.estado?.projetos);
  const selecionar = useLoja((s) => s.selecionar);
  const t = TEXTOS_DE_COMANDO[idioma];
  const caixa = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const [projetoId, setProjetoId] = useState('');
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  /** Não nulo = na conferência. O mesmo id repetido não roda a tarefa duas vezes. */
  const [comandoId, setComandoId] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const id = useId();

  const projeto = projetos?.find((p) => p.id === projetoId) ?? projetos?.[0];
  if (!projetos || !projeto) return null;

  const conferir = (e: FormEvent) => {
    e.preventDefault();
    const problema = problemaDoTexto(texto);
    setErro(problema && t.problema[problema]);
    if (problema) return campo.current?.focus();
    setComandoId(crypto.randomUUID());
  };
  const voltar = () => {
    setComandoId(null);
    setErro(null);
  };
  const confirmar = async () => {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    const resposta = await enviarComando(montarTarefa(comandoId!, projeto.id, texto));
    setEnviando(false);
    if (resposta?.aceito) {
      setTexto('');
      setComandoId(null);
      caixa.current?.close();
      if (resposta.agenteId) selecionar(resposta.agenteId);
      return;
    }
    setErro(resposta ? t.erro[resposta.erro.codigo] : t.semResposta);
    // Recusada de vez: o servidor repetiria a mesma recusa para o mesmo id. Sem resposta, o id fica, para não rodar duas vezes.
    if (resposta) setComandoId(crypto.randomUUID());
  };

  const numero = (n: number) => n.toLocaleString(idioma === 'pt' ? 'pt-BR' : 'en-US');
  return (
    <>
      <button type="button" className="botao botao--claro" onClick={() => caixa.current?.showModal()}>{t.darTarefa}</button>
      <dialog ref={caixa} className="tarefa" aria-labelledby={`${id}t`} onClose={voltar}>
        {comandoId === null ? (
          <form onSubmit={conferir} noValidate>
            <h2 className="tarefa__titulo" id={`${id}t`}>{t.darTarefa}</h2>
            <label className="tarefa__rotulo" htmlFor={`${id}p`}>{t.projeto}</label>
            <select className="filtro" id={`${id}p`} value={projeto.id} onChange={(e) => setProjetoId(e.target.value)}>
              {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
            <label className="tarefa__rotulo" htmlFor={`${id}x`}>{t.tarefa}</label>
            <textarea ref={campo} className="tarefa__texto" id={`${id}x`} rows={5} value={texto} placeholder={t.exemplo} autoFocus aria-invalid={erro !== null} aria-describedby={`${id}a ${id}e`} onChange={(e) => setTexto(e.target.value)} />
            <p className="tarefa__ajuda" id={`${id}a`}>{texto.length > AVISAR_TAMANHO_EM ? t.caracteres(numero(texto.length), numero(MAX_TEXTO_TAREFA)) : t.soLe}</p>
            <p className="tarefa__erro" id={`${id}e`} role="alert">{erro}</p>
            <div className="tarefa__acoes">
              <button type="button" className="botao" onClick={() => caixa.current?.close()}>{t.cancelar}</button>
              <button type="submit" className="botao botao--forte">{t.conferir}</button>
            </div>
          </form>
        ) : (
          <div>
            <h2 className="tarefa__titulo" id={`${id}t`}>{t.confira}</h2>
            <dl className="tarefa__resumo">
              <div className="campo"><dt>{t.projeto}</dt><dd>{projeto.nome}</dd></div>
              <div className="campo"><dt>{t.tarefa}</dt><dd className="tarefa__pedido">{texto.trim()}</dd></div>
              <div className="campo"><dt>{t.acesso}</dt><dd>{t.somenteLeitura}</dd></div>
              <div className="campo"><dt>{t.teto}</dt><dd>{dolares(TETO_USD, idioma)}</dd></div>
            </dl>
            <p className="tarefa__erro" role="alert">{erro}</p>
            <div className="tarefa__acoes">
              <button type="button" className="botao" onClick={voltar}>{t.voltar}</button>
              <button type="button" className="botao botao--forte" onClick={confirmar} aria-disabled={enviando} autoFocus>{enviando ? t.enviando : t.darTarefa}</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
