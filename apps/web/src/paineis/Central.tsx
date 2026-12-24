import type { EstadoEscritorio } from '@firma/contrato';
import type { Central as Motor, Escolha } from '@firma/cena/central';
import { use, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { interpretar, naoAchei, nomeDoAchado } from '../estado/abrir.ts';
import type { Achado, Leitura } from '../estado/abrir.ts';
import { PRONTOS, falaDaCentral, pessoasDaVista, vistaDaCentral } from '../estado/central.ts';
import type { PedidoNaCentral } from '../estado/central.ts';
import { ContextoDaLoja, useLoja, useTextos } from '../estado/contexto.ts';

const MAX_OPCOES = 6, REPOUSO: PedidoNaCentral = { tipo: 'repouso' };

/** O "Abrir…" em holograma, sobre a mesa da Oficina. Só mostra e leva até o lugar: nada se executa nem se aprova por aqui. */
export function Central({ estado, comCena, comLista, movimentoReduzido }: { estado: EstadoEscritorio; comCena: boolean; comLista: boolean; movimentoReduzido: boolean }) {
  const t = useTextos();
  const loja = use(ContextoDaLoja)!;
  const idioma = useLoja((s) => s.idioma);
  const agora = useLoja((s) => s.agora);
  const pedido = useLoja((s) => s.central) ?? REPOUSO;
  const [texto, setTexto] = useState('');
  const [duvida, setDuvida] = useState<Exclude<Leitura, { tipo: 'achou' }> | null>(null);
  const secao = useRef<HTMLElement>(null), area = useRef<HTMLDivElement>(null), tela = useRef<HTMLCanvasElement>(null), campo = useRef<HTMLInputElement>(null), motor = useRef<Motor | null>(null);

  const vista = useMemo(() => vistaDaCentral(pedido, estado, idioma, comLista), [pedido, estado, idioma, comLista]);
  const pessoas = useMemo(() => pessoasDaVista(vista, estado, idioma), [vista, estado, idioma]);
  // Quem ouve a tela recebe a resposta uma vez por pedido; a duração, que muda a cada segundo, fica só para os olhos.
  const dita = useMemo(() => (duvida ? (duvida.tipo === 'nada' ? naoAchei(idioma) : t.qualDeles) : falaDaCentral(pedido, estado, idioma, loja.getState().relogio())), [duvida, pedido, idioma]);

  const pedir = (achado: PedidoNaCentral) => {
    setDuvida(null);
    loja.getState().abrirCentral(achado);
  };
  const verAgente = (id: string) => (vista.tipo === 'agente' && vista.id === id ? loja.getState().selecionar(id) : pedir({ tipo: estado.agentes[id] ? 'agente' : 'saida', id }));
  const escolher = (e: Escolha) => (e.tipo === 'agente' ? verAgente(e.id) : pedir(e.tipo === 'ficha' ? PRONTOS[e.n]! : { tipo: 'malote' }));

  const atual = useRef({ estado, idioma, vista, escolher });
  useLayoutEffect(() => {
    atual.current = { estado, idioma, vista, escolher };
  });
  useEffect(() => {
    let vivo = true;
    import('@firma/cena/central').then(({ Central: Holograma }) => {
      if (!vivo) return;
      const { estado: e, idioma: i, vista: v } = atual.current;
      motor.current = new Holograma({ area: area.current!, tela: tela.current, movimentoReduzido, aoEscolher: (x) => atual.current.escolher(x) }, { estado: e, idioma: i, agora: loja.getState().relogio() }, v);
    }).catch(console.error); // sem o holograma, a resposta em texto continua valendo
    return () => {
      vivo = false;
      motor.current?.fechar();
      motor.current = null;
    };
  }, [loja, comCena, movimentoReduzido]);

  const pedidoAntes = useRef(pedido);
  useEffect(() => {
    motor.current?.atualizar({ estado, idioma, agora: loja.getState().relogio() });
    motor.current?.mostrar(vista, pedidoAntes.current !== pedido);
    pedidoAntes.current = pedido;
  }, [loja, estado, idioma, vista, pedido]);
  useLayoutEffect(() => {
    const borda = (seletor: string, lado: 'right' | 'bottom') => document.querySelector(seletor)?.getBoundingClientRect()[lado] ?? 0;
    const esquerda = comCena && comLista ? borda('.painel', 'right') : 0;
    secao.current?.style.setProperty('--esquerda', `${esquerda}px`);
    motor.current?.margens(esquerda, comCena ? 0 : borda('.moldura', 'bottom'));
  });

  useEffect(() => {
    (matchMedia('(hover: none)').matches ? secao.current : campo.current)?.focus({ preventScroll: true });
    return () => {
      requestAnimationFrame(() => { if (loja.getState().selecionadoId === null) document.querySelector<HTMLElement>('.botao-central')?.focus({ preventScroll: true }); });
    };
  }, [loja]);
  useEffect(() => {
    const barra = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || (e.target instanceof HTMLElement && e.target.matches('input, textarea, select'))) return;
      e.preventDefault();
      campo.current?.focus();
    };
    document.addEventListener('keydown', barra);
    return () => document.removeEventListener('keydown', barra);
  }, []);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const lido = interpretar(texto, estado);
    if (texto.trim() === '') return;
    if (lido.tipo !== 'achou') return setDuvida(lido);
    setTexto('');
    pedir(lido.achado);
  };
  const sair = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    loja.getState().fecharCentral();
  };

  const botao = (achado: Achado) => <button key={JSON.stringify(achado)} type="button" onClick={() => pedir(achado)}>{nomeDoAchado(achado, estado, idioma)}</button>;
  return (
    <section ref={secao} className={`central${comCena ? '' : ' central--solta'}`} aria-label={t.central} tabIndex={-1} onKeyDown={sair}>
      {!comCena && <canvas ref={tela} aria-hidden="true" />}
      <div ref={area} className="central__area" />
      <div className="central__base">
        <p className="central__fala" aria-hidden="true">{duvida ? dita : falaDaCentral(pedido, estado, idioma, agora)}</p>
        <p className="so-leitor" role="status">{dita}</p>
        {pessoas.length > 0 && (
          <ul className="central__pessoas" aria-label={t.centralPessoas}>
            {pessoas.map((p) => <li key={p.id}><button type="button" onClick={() => verAgente(p.id)}>{p.nome}</button></li>)}
          </ul>
        )}
        <div className={`central__prontos${vista.tipo === 'repouso' && comCena && !comLista && !duvida ? ' central__prontos--na-mesa' : ''}`} role="group" aria-label={duvida?.tipo === 'opcoes' ? t.qualDeles : t.centralProntos}>
          {duvida?.tipo === 'opcoes' ? duvida.opcoes.slice(0, MAX_OPCOES).map(botao) : (
            <>
              {vista.tipo !== 'repouso' && <button type="button" onClick={() => pedir(REPOUSO)}>{t.centralVoltar}</button>}
              {vista.tipo === 'agente' && <button type="button" className="central__forte" onClick={() => loja.getState().selecionar(vista.id)}>{vista.sala === null || !comCena ? t.centralCartao : t.centralIr}</button>}
              {vista.tipo === 'malote' && <button type="button" className="central__forte" onClick={() => pedir({ tipo: 'malote' })}>{vista.montado ? t.centralDesmontar : t.centralMontar}</button>}
              {PRONTOS.filter((p) => p.tipo !== pedido.tipo).map(botao)}
            </>
          )}
        </div>
        <form onSubmit={enviar}>
          <input ref={campo} type="text" aria-label={t.centralPedido} placeholder={t.centralDica} value={texto} maxLength={120} autoComplete="off" spellCheck={false} enterKeyHint="go" onChange={(e) => setTexto(e.target.value)} />
          <button type="button" className="central__sair" onClick={() => loja.getState().fecharCentral()}>{t.centralSair} <kbd aria-hidden="true">Esc</kbd></button>
        </form>
      </div>
    </section>
  );
}
