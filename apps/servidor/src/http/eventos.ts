import { PassThrough } from 'node:stream';
import type { Escritorio } from '../escritorio/escritorio.ts';

const PING_MS = 15_000;
/** Aba que parou de ler. Desligada, ela reconecta sozinha e recebe o instantâneo. */
const MAX_PARADO = 1024 * 1024;

/** Corpo do SSE: o instantâneo e, dali em diante, cada evento. Montado sem espera no meio: nada se perde entre os dois. */
export function transmitir(escritorio: Escritorio): PassThrough {
  const saida = new PassThrough();
  const mandar = (bloco: string) => {
    if (saida.writableLength + saida.readableLength > MAX_PARADO) saida.destroy();
    else saida.write(`${bloco}\n\n`);
  };
  mandar(`event: instantaneo\ndata: ${JSON.stringify(escritorio.estado())}`);
  const parar = escritorio.ouvir((evento) => mandar(`event: evento\ndata: ${JSON.stringify(evento)}`));
  const ping = setInterval(() => mandar(': ping'), PING_MS);
  saida.on('close', () => { parar(); clearInterval(ping); });
  return saida;
}
