import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { lerArquivo, lerListaDoComando, lerObjeto, lerRegistro, listarRegistros } from './formato.ts';
import type { Registro } from './formato.ts';

const INTERVALO_DO_COMANDO_MS = 5000;
/** Um arquivo pego no meio da gravação não é motivo para trocar de fonte. */
const TOLERANCIA_MS = 2000;

/** `claude agents --json`: devolve os mesmos campos do registro, mas custa 0,6 s. Só para quando o disco não serve. */
export function criarReserva(agora: () => number): () => Registro[] {
  let lista: Registro[] = [], rodando = false, ultimaVez = -Infinity;
  return () => {
    if (!rodando && agora() - ultimaVez >= INTERVALO_DO_COMANDO_MS) {
      rodando = true; ultimaVez = agora();
      // Na pasta do usuário: dentro de um repositório, o Claude Code leria a configuração dele.
      execFile('claude', ['agents', '--json'], { cwd: homedir(), timeout: 10_000, maxBuffer: 4 * 1024 * 1024 }, (erro, saida) => { rodando = false; if (!erro) lista = lerListaDoComando(saida) ?? lista; });
    }
    return lista;
  };
}

export type Registros = ReturnType<typeof criarRegistros>;

/** As sessões abertas agora, uma por sessaoId. */
export function criarRegistros(opcoes: { pasta: string; vivo: (pid: number, iniciadaEm: number | null) => boolean; agora: () => number; reserva: () => Registro[] }) {
  const { vivo } = opcoes;
  let lidos = new Map<string, Registro>(), semLerDesde = 0, basica = false;
  return {
    /** Leitura básica: sem o registro do disco, a situação chega com até 5 s de atraso. */
    basica: () => basica,
    ler(): Registro[] {
      const arquivos = listarRegistros(opcoes.pasta), novos = new Map<string, Registro>(), porSessao = new Map<string, Registro>();
      let estranhos = 0;
      for (const { pid, caminho } of arquivos ?? []) {
        // Pego no meio de uma gravação, o arquivo não se lê: vale o que ele dizia antes.
        const r = lerRegistro(lerObjeto(lerArquivo(caminho)), pid) ?? lidos.get(caminho);
        if (!vivo(pid, r?.iniciadaEm ?? null)) continue;
        if (r) novos.set(caminho, r); else estranhos++;
      }
      lidos = novos;
      if (arquivos !== null && (estranhos === 0 || novos.size > 0)) semLerDesde = 0; else semLerDesde ||= opcoes.agora();
      basica = semLerDesde > 0 && opcoes.agora() - semLerDesde > TOLERANCIA_MS;
      const lista = basica ? opcoes.reserva().filter((r) => r.pid === null || vivo(r.pid, r.iniciadaEm)) : [...novos.values()];
      for (const r of lista) if (r.situacaoEm >= (porSessao.get(r.sessaoId)?.situacaoEm ?? 0)) porSessao.set(r.sessaoId, r);
      return [...porSessao.values()];
    },
  };
}
