/** O bastante do formato zip para levar o plugin: poucos arquivos pequenos, comprimidos, sem depender de programa do sistema. */
import { crc32, deflateRawSync } from 'node:zlib';

export function zipar(arquivos: { nome: string; conteudo: Buffer }[]): Buffer {
  const partes: Buffer[] = [], fichas: Buffer[] = [];
  let onde = 0;
  for (const { nome, conteudo } of arquivos) {
    const n = Buffer.from(nome), corpo = deflateRawSync(conteudo);
    // Mesmos 26 bytes nos dois cabeçalhos: versão 2.0, nome em UTF-8, deflate, data fixa (1980-01-01), somas e tamanhos.
    const comum = Buffer.alloc(26);
    comum.writeUInt16LE(20, 0); comum.writeUInt16LE(0x800, 2); comum.writeUInt16LE(8, 4); comum.writeUInt16LE(33, 8);
    comum.writeUInt32LE(crc32(conteudo), 10); comum.writeUInt32LE(corpo.length, 14); comum.writeUInt32LE(conteudo.length, 18); comum.writeUInt16LE(n.length, 22);
    const local = Buffer.concat([Buffer.from('504b0304', 'hex'), comum, n, corpo]);
    const resto = Buffer.alloc(14); resto.writeUInt32LE((0o100644 << 16) >>> 0, 6); resto.writeUInt32LE(onde, 10);
    fichas.push(Buffer.concat([Buffer.from('504b01021403', 'hex'), comum, resto, n]));
    partes.push(local); onde += local.length;
  }
  const indice = Buffer.concat(fichas), fim = Buffer.alloc(18);
  fim.writeUInt16LE(arquivos.length, 4); fim.writeUInt16LE(arquivos.length, 6); fim.writeUInt32LE(indice.length, 8); fim.writeUInt32LE(onde, 12);
  return Buffer.concat([...partes, indice, Buffer.from('504b0506', 'hex'), fim]);
}
