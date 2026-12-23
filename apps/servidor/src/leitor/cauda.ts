import { closeSync, openSync, readSync, statSync } from 'node:fs';

/** Ao ligar, o que passou disto é história velha. */
const PEDACO = 256 * 1024;
const MAX_LINHA = 1024 * 1024;
const QUEBRA = 0x0a;

export type Cauda = ReturnType<typeof criarCauda>;

/** Acompanha um arquivo que só cresce e devolve as linhas inteiras novas a cada leitura. */
export function criarCauda(caminho: string) {
  let posicao = -1, resto: Buffer = Buffer.alloc(0), pulando = false, puladas = 0;
  const separar = (dados: Buffer, linhas: string[]) => {
    let inicio = 0;
    for (let fim = dados.indexOf(QUEBRA); fim >= 0; fim = dados.indexOf(QUEBRA, inicio)) {
      if (pulando) pulando = false;
      else if (fim - inicio > MAX_LINHA) puladas++;
      else if (fim > inicio) linhas.push(dados.toString('utf8', inicio, fim));
      inicio = fim + 1;
    }
    resto = Buffer.from(dados.subarray(inicio));
    if (!pulando && resto.length > MAX_LINHA) { pulando = true; puladas++; }
    if (pulando) resto = Buffer.alloc(0);
  };
  return {
    puladas: () => puladas,
    ler(): string[] {
      const linhas: string[] = [];
      let tamanho: number;
      try { tamanho = statSync(caminho).size; } catch { return linhas; }
      if (posicao < 0 || tamanho < posicao) {
        // Um byte antes: se for quebra de linha, a primeira linha do pedaço já é inteira.
        posicao = Math.max(0, tamanho - PEDACO - 1);
        pulando = posicao > 0; resto = Buffer.alloc(0);
      }
      if (tamanho === posicao) return linhas;
      let arquivo: number;
      try { arquivo = openSync(caminho, 'r'); } catch { return linhas; }
      try {
        const pedaco = Buffer.alloc(PEDACO);
        for (let n = readSync(arquivo, pedaco, 0, PEDACO, posicao); n > 0; n = readSync(arquivo, pedaco, 0, PEDACO, posicao)) {
          posicao += n;
          separar(Buffer.concat([resto, pedaco.subarray(0, n)]), linhas);
        }
      } finally { closeSync(arquivo); }
      return linhas;
    },
  };
}
