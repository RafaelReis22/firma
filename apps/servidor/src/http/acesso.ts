/** Quem pode falar com o servidor (BASE §11). Cookie não separa porta: quem barra outra página do Mac é o Origin. */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { PORTAS } from '@firma/contrato';

const HOST = `127.0.0.1:${PORTAS.servidor}`;
const NOME = 'firma';

const igual = (a: string, b: string): boolean => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export type Acesso = ReturnType<typeof criarAcesso>;

export function criarAcesso(opcoes: {
  /** Em desenvolvimento a página vem do Vite, em PORTAS.web, e o Origin dela também vale. */
  dev: boolean;
  /** Chamado com o primeiro código e a cada código novo. */
  aoTrocarCodigo: (codigo: string) => void;
}) {
  const origens = [HOST, ...(opcoes.dev ? [`127.0.0.1:${PORTAS.web}`] : [])].map((h) => `http://${h}`);
  const segredo = randomBytes(32).toString('base64url');
  let codigo = '';
  const trocar = () => { codigo = randomBytes(16).toString('hex'); opcoes.aoTrocarCodigo(codigo); };
  trocar();

  return {
    origemAceita(metodo: string, h: IncomingHttpHeaders): boolean {
      if (h.host !== HOST) return false;
      const site = h['sec-fetch-site'];
      if (site !== undefined && site !== 'same-origin' && site !== 'none') return false;
      return h.origin === undefined ? metodo === 'GET' || metodo === 'HEAD' : origens.includes(h.origin);
    },
    autorizado(h: IncomingHttpHeaders): boolean {
      return (h.cookie ?? '').split(';').some((par) => {
        const [nome, valor] = par.trim().split('=');
        return nome === NOME && igual(valor ?? '', segredo);
      });
    },
    /** Gasta o código e devolve o cookie, ou null se o código não vale. */
    trocarPorCookie(tentativa: unknown): string | null {
      if (typeof tentativa !== 'string' || !igual(tentativa, codigo)) return null;
      trocar();
      return `${NOME}=${segredo}; HttpOnly; SameSite=Strict; Path=/`;
    },
  };
}
