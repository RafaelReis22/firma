/**
 * O que sai da nuvem sai fechado: só o computador de quem usa tem a chave que abre.
 * O ponto de encontro no meio do caminho vê quantidade, hora e tamanho. Nada mais.
 */
import { createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

/** Começo fixo de toda chave X25519 no formato que o Node lê. O resto são os 32 bytes da chave. */
const CAPA_PUBLICA = Buffer.from('302a300506032b656e032100', 'hex'), CAPA_PRIVADA = Buffer.from('302e020100300506032b656e04220420', 'hex');
const lerPublica = (chave: Buffer) => createPublicKey({ key: Buffer.concat([CAPA_PUBLICA, chave]), format: 'der', type: 'spki' });
const lerPrivada = (chave: Buffer) => createPrivateKey({ key: Buffer.concat([CAPA_PRIVADA, chave]), format: 'der', type: 'pkcs8' });
const derivar = (segredo: Buffer, efemera: Buffer, publica: Buffer) => Buffer.from(hkdfSync('sha256', segredo, Buffer.concat([efemera, publica]), 'firma-nuvem-1', 32));
const cruaDe = (chave: ReturnType<typeof createPublicKey>) => chave.export({ format: 'der', type: 'spki' }).subarray(CAPA_PUBLICA.length);

export interface Pacote {
  v: 1;
  /** Sempre começa com PREFIXO: um aviso da nuvem nunca se passa por sessão deste computador. */
  sessao: string;
  /** Quem está na mesa agora. Quem sumiu da lista já saiu, mesmo que o aviso de saída tenha se perdido. */
  presentes: string[];
  /** Eventos do contrato, do mais antigo ao mais novo. Quem abre confere um por um com lerEvento(). */
  eventos: unknown[];
}
export const PREFIXO = 'nuvem-';
/** Teto do pacote fechado, em caracteres. O ponto de encontro recusa maior. */
export const MAX_CORPO = 48_000;
const MAX_ABERTO = 2_000_000;

export function criarChaves(): { publica: string; privada: string } {
  const par = generateKeyPairSync('x25519');
  return { publica: cruaDe(par.publicKey).toString('base64url'), privada: par.privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(CAPA_PRIVADA.length).toString('base64url') };
}
export const criarToken = (): string => randomBytes(32).toString('base64url');
/** O serviço guarda só isto: quem olhar a configuração dele não consegue mandar nem ler. */
export const resumo = (token: string): string => createHash('sha256').update(token).digest('hex');
/** Endereço da sessão no mural. Não dá para voltar dele para a sessão. */
export const salaDe = (envio: string, sessao: string): string => createHash('sha256').update(`${envio}:${sessao}`).digest('hex').slice(0, 32);

/** Cada pacote usa uma chave descartável. A sala entra na conta: um pacote trocado de lugar não abre. */
export function fechar(publica: string, sala: string, pacote: Pacote): string {
  const destino = Buffer.from(publica, 'base64url'), par = generateKeyPairSync('x25519'), efemera = cruaDe(par.publicKey), iv = randomBytes(12);
  const cifra = createCipheriv('aes-256-gcm', derivar(diffieHellman({ privateKey: par.privateKey, publicKey: lerPublica(destino) }), efemera, destino), iv).setAAD(Buffer.from(sala));
  const corpo = Buffer.concat([cifra.update(deflateRawSync(JSON.stringify(pacote))), cifra.final()]);
  return Buffer.concat([efemera, iv, cifra.getAuthTag(), corpo]).toString('base64url');
}

/** null = não é nosso, veio mexido ou é grande demais. */
export function abrir(privada: string, sala: string, fechado: string): Pacote | null {
  try {
    const tudo = Buffer.from(fechado, 'base64url'), efemera = tudo.subarray(0, 32), minha = lerPrivada(Buffer.from(privada, 'base64url'));
    const chave = derivar(diffieHellman({ privateKey: minha, publicKey: lerPublica(efemera) }), efemera, cruaDe(createPublicKey(minha)));
    const cifra = createDecipheriv('aes-256-gcm', chave, tudo.subarray(32, 44), { authTagLength: 16 }).setAAD(Buffer.from(sala)).setAuthTag(tudo.subarray(44, 60));
    const p = JSON.parse(inflateRawSync(Buffer.concat([cifra.update(tudo.subarray(60)), cifra.final()]), { maxOutputLength: MAX_ABERTO }).toString()) as Pacote;
    const certo = p?.v === 1 && typeof p.sessao === 'string' && p.sessao.startsWith(PREFIXO) && Array.isArray(p.presentes) && Array.isArray(p.eventos);
    return certo ? p : null;
  } catch { return null; }
}
