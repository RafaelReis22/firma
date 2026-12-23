import { ESCRITORIO, VERSAO_CONTRATO, estadoInicial, reduzir } from '@firma/contrato';
import type { DadosEntrou, EstadoEscritorio, EventoEscritorio, FonteDeEventos, Leitura } from '@firma/contrato';

const INICIO = Date.parse('2026-12-22T12:00:00.000Z');

/** Fonte manual: o teste manda evento e adianta o relógio. */
export function fonteDeTeste(inicial: EstadoEscritorio = estadoInicial('ao_vivo')) {
  let ouvinte: Parameters<FonteDeEventos['iniciar']>[0] | null = null;
  let agora = INICIO;
  let seq = inicial.seq;
  const mandar = (agenteId: string, tipo: EventoEscritorio['tipo'], dados: object) =>
    ouvinte!.aoEvento({ v: VERSAO_CONTRATO, seq: ++seq, em: new Date(agora).toISOString(), sessaoId: agenteId.split(':')[0]!, agenteId, tipo, dados } as EventoEscritorio);
  return {
    fonte: {
      agora: () => agora,
      iniciar(o) {
        ouvinte = o;
        o.aoInstantaneo(inicial);
        o.aoConexao('conectado');
        return () => { ouvinte = null; };
      },
    } satisfies FonteDeEventos,
    andar: (ms: number) => { agora += ms; },
    conexao: (s: 'conectando' | 'conectado' | 'sem_conexao') => ouvinte!.aoConexao(s),
    entrou: (id: string, titulo: string | null, resto: Partial<DadosEntrou> = {}) => mandar(id, 'agente.entrou', {
      papel: id.includes(':') ? 'subagente' : 'principal', origem: 'observado', paiId: id.includes(':') ? id.split(':')[0] : null, tipoAgente: 'general-purpose',
      projeto: 'loja', titulo, departamento: id.includes(':') ? 'frontend' : 'direcao', cargo: null, ...resto,
    }),
    estado: (id: string, estado: string, alvo: string | null = null, detalhe: string | null = null) => mandar(id, 'agente.estado', { estado, ferramenta: null, alvo, detalhe }),
    pediu: (id: string, alvo: string) => mandar(id, 'agente.pediu', { pedidoId: `p-${id}`, motivo: 'permissao', ferramenta: 'Bash', alvo, respondivel: false }),
    leitura: (leitura: Leitura) => mandar(ESCRITORIO, 'escritorio.leitura', { leitura }),
    saiu: (id: string, motivo = 'terminou') => mandar(id, 'agente.saiu', { motivo }),
  };
}

export const aplicar = (eventos: EventoEscritorio[], modo: EstadoEscritorio['modo'] = 'ao_vivo') => eventos.reduce(reduzir, estadoInicial(modo));
