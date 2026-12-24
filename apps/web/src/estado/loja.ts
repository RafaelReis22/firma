import { reduzir } from '@firma/contrato';
import type { EstadoEscritorio, FonteDeEventos, Idioma, PropsCena } from '@firma/contrato';
import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { PedidoNaCentral } from './central.ts';
import { filaDeQuemPrecisa, proximoDaFila } from './fila.ts';

export type Conexao = Parameters<Parameters<FonteDeEventos['iniciar']>[0]['aoConexao']>[0];
export type Aba = 'agentes' | 'daily';
/** 'auto' segue a regra de abertura (uma sala ocupada: entra nela) até o usuário escolher. */
export type Foco = 'auto' | 'andar' | number;

export interface Loja {
  /** null até o primeiro instantâneo: ainda não se sabe quem está. */
  estado: EstadoEscritorio | null;
  conexao: Conexao;
  /** Relógio da fonte, a cada segundo. Para quando a conexão cai: duração de estado velho não cresce. */
  agora: number;
  /** O mesmo relógio, contínuo, para a cena. */
  relogio: () => number;
  semConexaoDesde: number | null;
  semConexaoHa: string | null;
  idioma: Idioma;
  projeto: string | null;
  listaAberta: boolean;
  aba: Aba;
  selecionadoId: string | null;
  foco: Foco;
  aberto: PropsCena['aberto'];
  /** O que a Central mostra; null: fechada. */
  central: PedidoNaCentral | null;

  selecionar: (id: string | null) => void;
  irAoProximo: () => void;
  entrarNaSala: (sala: number) => void;
  verAndar: () => void;
  abrirNaMesa: (aberto: PropsCena['aberto']) => void;
  /** Pedir o robô de novo monta e desmonta. */
  abrirCentral: (pedido?: PedidoNaCentral) => void;
  fecharCentral: () => void;
  alternarLista: () => void;
  mostrarAba: (aba: Aba) => void;
  filtrarProjeto: (projeto: string | null) => void;
  trocarIdioma: (idioma: Idioma) => void;
}

const segundos = (ms: number) => `${Math.max(0, Math.floor(ms / 1000))}`;

export function criarLoja(fonte: FonteDeEventos, inicial: { idioma: Idioma; listaAberta: boolean }): StoreApi<Loja> & { ligar: () => () => void } {
  const loja = createStore<Loja>()((por, ler) => ({
    estado: null,
    conexao: 'conectando',
    agora: fonte.agora(),
    relogio: () => ler().semConexaoDesde ?? fonte.agora(),
    semConexaoDesde: null,
    semConexaoHa: null,
    ...inicial,
    projeto: null,
    aba: 'agentes',
    selecionadoId: null,
    foco: 'auto',
    aberto: null,
    central: null,

    selecionar: (id) => por((s) => {
      const agente = id === null ? undefined : s.estado?.agentes[id];
      const escondido = s.projeto !== null && agente !== undefined && agente.projeto !== s.projeto;
      return { selecionadoId: id, aberto: null, central: null, ...(escondido ? { projeto: null } : {}) };
    }),
    irAoProximo: () => {
      const { estado, selecionadoId, selecionar } = ler();
      const proximo = estado && proximoDaFila(filaDeQuemPrecisa(estado), selecionadoId);
      if (proximo) selecionar(proximo.id);
    },
    entrarNaSala: (sala) => por({ foco: sala, selecionadoId: null, aberto: null, central: null }),
    verAndar: () => por({ foco: 'andar', selecionadoId: null, aberto: null, central: null }),
    abrirNaMesa: (aberto) => por({ aberto }),
    abrirCentral: (pedido = { tipo: 'repouso' }) => por(({ central }) => ({ central: pedido.tipo === 'malote' && pedido.montado === undefined && central?.tipo === 'malote' ? { tipo: 'malote', montado: !central.montado } : pedido })),
    fecharCentral: () => por({ central: null }),
    alternarLista: () => por((s) => ({ listaAberta: !s.listaAberta })),
    mostrarAba: (aba) => por({ aba, listaAberta: true }),
    filtrarProjeto: (projeto) => por({ projeto }),
    trocarIdioma: (idioma) => por({ idioma }),
  }));

  const bater = () => {
    const { semConexaoDesde } = loja.getState();
    loja.setState(semConexaoDesde === null ? { agora: fonte.agora() } : { semConexaoHa: segundos(fonte.agora() - semConexaoDesde) });
  };

  return Object.assign(loja, {
    ligar() {
      const parar = fonte.iniciar({
        aoInstantaneo: (estado) => loja.setState({ estado, agora: fonte.agora() }),
        aoEvento: (evento) => loja.setState((s) => (s.estado ? { estado: reduzir(s.estado, evento), agora: fonte.agora() } : s)),
        aoConexao: (conexao) => loja.setState((s) => {
          if (conexao === 'conectado') return { conexao, semConexaoDesde: null, semConexaoHa: null, agora: fonte.agora() };
          if (conexao === 'sem_conexao' && s.semConexaoDesde === null) return { conexao, semConexaoDesde: fonte.agora(), semConexaoHa: '0' };
          return { conexao };
        }),
      });
      const tique = setInterval(bater, 1000);
      return () => {
        clearInterval(tique);
        parar();
      };
    },
  });
}
