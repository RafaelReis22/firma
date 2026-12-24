import type { EstadoEscritorio } from '@firma/contrato';
import { use, useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { interpretar, naoAchei, nomeDoAchado, responder } from '../estado/abrir.ts';
import type { Achado, Leitura } from '../estado/abrir.ts';
import { ContextoDaLoja, useLoja, useTextos } from '../estado/contexto.ts';
import type { Loja } from '../estado/loja.ts';
import { atalhoLivre } from './atalhos.ts';

const MAX_OPCOES = 6;

/** Leva a tela até o que foi achado; a câmera fica com a cena. */
function mostrar(achado: Achado, s: Loja) {
  switch (achado.tipo) {
    case 'agente':
      s.selecionar(achado.id);
      return s.abrirNaMesa({ tipo: 'agente', id: achado.id });
    case 'arquivo': return s.selecionar(achado.ids[0]!);
    case 'saida': return s.selecionar(achado.id);
    case 'sala':
      s.filtrarProjeto(null);
      s.entrarNaSala(achado.sala);
      return s.abrirNaMesa({ tipo: 'sala', sala: achado.sala });
    case 'projeto':
      s.filtrarProjeto(null);
      s.selecionar(null);
      return s.abrirNaMesa({ tipo: 'projeto', projeto: achado.projeto });
    case 'precisa':
      s.selecionar(null);
      return s.irAoProximo();
    case 'predio': return s.verAndar();
    case 'arquitetura': case 'malote': return s.abrirCentral(achado);
    case 'rodando': case 'tarefas': case 'entregas':
      s.selecionar(null);
      return s.mostrarAba('agentes');
    case 'daily': case 'falta': case 'passagens':
      s.selecionar(null);
      s.mostrarAba('daily');
      return s.abrirNaMesa({ tipo: 'daily' });
  }
}

export function Abrir({ estado }: { estado: EstadoEscritorio }) {
  const t = useTextos();
  const loja = use(ContextoDaLoja)!;
  const idioma = useLoja((s) => s.idioma);
  const agora = useLoja((s) => s.agora);
  const [texto, setTexto] = useState('');
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const ouvir = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || !atalhoLivre(e)) return;
      e.preventDefault();
      campo.current?.focus();
      campo.current?.select();
    };
    document.addEventListener('keydown', ouvir);
    return () => document.removeEventListener('keydown', ouvir);
  }, []);

  const escolher = (achado: Achado) => {
    setLeitura({ tipo: 'achou', achado });
    mostrar(achado, loja.getState());
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (texto.trim() === '') return setLeitura(null);
    const lido = interpretar(texto, estado);
    if (lido.tipo === 'achou') return escolher(lido.achado);
    setLeitura(lido);
  };
  const sair = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    setTexto('');
    setLeitura(null);
    loja.getState().abrirNaMesa(null);
    if (texto === '') campo.current?.blur();
    else campo.current?.focus();
  };

  return (
    <search className="abrir" onKeyDown={sair}>
      <form onSubmit={enviar}>
        <input ref={campo} type="text" aria-label={t.abrirRotulo} placeholder={t.abrir} value={texto} maxLength={120} autoComplete="off" spellCheck={false} aria-keyshortcuts="/" onChange={(e) => setTexto(e.target.value)} />
        {texto === '' && <kbd aria-hidden="true">/</kbd>}
      </form>
      <div role="status">
        {leitura?.tipo === 'achou' && <p>{responder(leitura.achado, estado, idioma, agora)}</p>}
        {leitura?.tipo === 'nada' && <p>{naoAchei(idioma)}</p>}
        {leitura?.tipo === 'opcoes' && <p>{t.qualDeles}</p>}
      </div>
      {leitura?.tipo === 'opcoes' && (
        <ul>
          {leitura.opcoes.slice(0, MAX_OPCOES).map((o) => <li key={JSON.stringify(o)}><button type="button" onClick={() => escolher(o)}>{nomeDoAchado(o, estado, idioma)}</button></li>)}
        </ul>
      )}
    </search>
  );
}
