import type { Comando, RespostaComando, ResultadoTarefa } from '@firma/contrato';

/** null = não houve resposta que se entenda: o pedido pode ou não ter chegado. */
export async function enviarComando(comando: Comando): Promise<RespostaComando | null> {
  try {
    const resposta = await fetch('/api/comandos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(comando) });
    const corpo = (await resposta.json()) as RespostaComando;
    return typeof corpo?.aceito === 'boolean' ? corpo : null;
  } catch {
    return null;
  }
}

export async function buscarResultado(agenteId: string, sinal: AbortSignal): Promise<ResultadoTarefa | 'perdida' | null> {
  try {
    const resposta = await fetch(`/api/tarefas/${encodeURIComponent(agenteId)}`, { signal: sinal });
    if (resposta.status === 404) return 'perdida';
    return resposta.ok ? ((await resposta.json()) as ResultadoTarefa) : null;
  } catch {
    return null;
  }
}
