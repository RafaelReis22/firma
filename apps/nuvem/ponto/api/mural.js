/**
 * O ponto de encontro. A nuvem deixa um pacote fechado, o computador vem buscar.
 * Não tem a chave que abre, não guarda histórico e não anota nada: só o último pacote de cada sessão, por até 2 horas.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { getCache } from '@vercel/functions';
import { criarMural } from '../mural.js';
// Criado por `npm run nuvem`. São resumos: quem os lê não consegue mandar nem buscar nada.
import quem from '../quem.js';

const confere = (pedido, esperado) => {
  const token = /^Bearer ([\w-]{20,100})$/.exec(pedido.headers.get('authorization') ?? '')?.[1], alvo = Buffer.from(esperado, 'hex');
  return token !== undefined && alvo.length === 32 && timingSafeEqual(createHash('sha256').update(token).digest(), alvo);
};
const mural = criarMural({ guarda: () => getCache({ namespace: 'firma-nuvem' }), agora: Date.now, confere: (pedido, papel) => confere(pedido, quem[papel]) });

export const GET = mural.GET, POST = mural.POST;
