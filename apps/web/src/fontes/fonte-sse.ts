import { VERSAO_CONTRATO, lerEvento } from '@firma/contrato';
import type { EstadoEscritorio, FonteDeEventos } from '@firma/contrato';

type AbrirFluxo = (url: string) => EventSource;

const FECHADO = 2;

function lerJson(texto: unknown): unknown {
  try {
    return typeof texto === 'string' ? JSON.parse(texto) : null;
  } catch {
    return null;
  }
}

function lerInstantaneo(texto: unknown): EstadoEscritorio | null {
  const valor = lerJson(texto) as Partial<EstadoEscritorio> | null;
  if (valor?.v !== VERSAO_CONTRATO || typeof valor.agentes !== 'object' || !Array.isArray(valor.saidas)) return null;
  return valor as EstadoEscritorio;
}

/** O navegador reconecta sozinho quando a rede cai; quando o servidor recusa, ele desiste e quem insiste somos nós. */
export function criarFonteSse({
  url = '/api/eventos',
  abrirFluxo = (u: string) => new EventSource(u),
  agora = Date.now,
  esperaMs = 3000,
}: { url?: string; abrirFluxo?: AbrirFluxo; agora?: () => number; esperaMs?: number } = {}): FonteDeEventos {
  return {
    agora: () => agora(),
    iniciar(ouvinte) {
      let fluxo: EventSource | null = null;
      let espera: ReturnType<typeof setTimeout> | undefined;

      const conectar = () => {
        const atual = abrirFluxo(url);
        fluxo = atual;
        atual.addEventListener('instantaneo', (m) => {
          const estado = lerInstantaneo((m as MessageEvent).data);
          if (!estado) return ouvinte.aoConexao('sem_conexao');
          ouvinte.aoInstantaneo(estado);
          ouvinte.aoConexao('conectado');
        });
        atual.addEventListener('evento', (m) => {
          const evento = lerEvento(lerJson((m as MessageEvent).data));
          if (evento) ouvinte.aoEvento(evento);
        });
        atual.addEventListener('error', () => {
          ouvinte.aoConexao('sem_conexao');
          if (atual.readyState !== FECHADO) return;
          atual.close();
          clearTimeout(espera);
          espera = setTimeout(conectar, esperaMs);
        });
      };

      ouvinte.aoConexao('conectando');
      conectar();
      return () => {
        clearTimeout(espera);
        fluxo?.close();
      };
    },
  };
}
