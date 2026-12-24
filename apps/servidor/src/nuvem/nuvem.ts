/**
 * Busca no ponto de encontro os avisos dos agentes da nuvem. É o computador que vai buscar: nenhuma porta se abre nele.
 * Tudo que chega é tratado como hostil: tem de abrir com a nossa chave e passar por lerEvento(), evento por evento.
 */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { grupoDe, lerEvento, VERSAO_CONTRATO } from '@firma/contrato';
import type { Agente, EstadoEscritorio, EventoEscritorio } from '@firma/contrato';
import { abrir, PREFIXO } from './cofre.ts';

export interface ConfigDaNuvem { endereco: string; leitura: string; privada: string }
export const ARQUIVO_DA_NUVEM = join(homedir(), '.firma', 'nuvem.json');
/** null = nuvem desligada, que é o normal de quem não rodou `npm run nuvem`. */
export function lerConfigDaNuvem(arquivo = ARQUIVO_DA_NUVEM): ConfigDaNuvem | null {
  try {
    const c = JSON.parse(readFileSync(arquivo, 'utf8')) as Partial<ConfigDaNuvem>;
    return typeof c.endereco === 'string' && /^https:\/\/[\w.-]+$/.test(c.endereco) && typeof c.leitura === 'string' && typeof c.privada === 'string' ? { endereco: c.endereco, leitura: c.leitura, privada: c.privada } : null;
  } catch { return null; }
}

/** Com alguém trabalhando, busca seguido. Sem ninguém, quase não gasta. */
export const RITMO = { agitado: 3000, calmo: 10_000, vazio: 15_000 };
/** O mensageiro dá sinal a cada minuto enquanto alguém trabalha. Passou disto, não se afirma mais nada. */
const CALADA_MS = 5 * 60_000;
/** Parada, ele repete a cada 4 min até a máquina da nuvem dormir. Depois disto a pessoa vai embora. */
const FOI_EMBORA_MS = 35 * 60_000;
const SESSAO = new RegExp(`^${PREFIXO}[\\w-]{1,64}$`), MAX_EVENTOS = 400, MAX_RESPOSTA = 3_000_000;

interface Sala { n: number; em: number; sessao: string; ultimo: number; calada: boolean; /** O que cada um fazia, para voltar a mostrar quando a sessão der sinal de novo. */ ultimos: Map<string, EventoEscritorio> }
interface Opcoes { config: ConfigDaNuvem; estado: () => EstadoEscritorio; aplicar: (eventos: EventoEscritorio[]) => void; agora: () => number; buscar?: typeof fetch; dizer?: (frase: string) => void }

export function criarNuvem({ config, estado, aplicar, agora, buscar = fetch, dizer = console.log }: Opcoes) {
  const salas = new Map<string, Sala>();
  let falhou = false, mexeuEm = agora(), respondeuEm = agora();

  const daSessao = (sessao: string): Agente[] => Object.values(estado().agentes).filter((a) => a.sessaoId === sessao);
  const feito = (a: { id: string; sessaoId: string }, tipo: 'agente.estado' | 'agente.saiu', dados: object): EventoEscritorio => ({ v: VERSAO_CONTRATO, seq: 0, em: new Date(agora()).toISOString(), sessaoId: a.sessaoId, agenteId: a.id, tipo, dados }) as EventoEscritorio;
  const calar = (s: Sala): void => {
    if (s.calada) return;
    s.calada = true;
    aplicar(daSessao(s.sessao).filter((a) => grupoDe(a) === 'trabalhando').map((a) => feito(a, 'agente.estado', { estado: 'sem_sinal', ferramenta: null, alvo: null, detalhe: null })));
  };
  const despedir = (sala: string, s: Sala): void => { salas.delete(sala); aplicar(daSessao(s.sessao).filter((a) => a.papel === 'principal').map((a) => feito(a, 'agente.saiu', { motivo: 'fechou' }))); };

  function receber(sala: string, n: number, em: number, corpo: string): void {
    const p = abrir(config.privada, sala, corpo);
    if (p === null || !SESSAO.test(p.sessao) || p.eventos.length > MAX_EVENTOS) return;
    const antes = salas.get(sala), s: Sala = antes ?? { n, em, sessao: p.sessao, ultimo: 0, calada: false, ultimos: new Map() };
    if (s.sessao !== p.sessao) return;
    const bons = p.eventos.map(lerEvento).filter((ev): ev is EventoEscritorio => ev !== null && ev.sessaoId === p.sessao && ev.tipo !== 'escritorio.leitura' && !(ev.tipo === 'agente.entrou' && ev.dados.origem !== 'observado'));
    const novos = bons.filter((ev) => ev.seq > s.ultimo).sort((a, b) => a.seq - b.seq);
    for (const ev of bons) if (ev.tipo === 'agente.estado' || ev.tipo === 'agente.pediu') s.ultimos.set(ev.agenteId, ev);
    // Voltou a dar sinal sem novidade: devolve o que cada um fazia antes do silêncio.
    if (s.calada) { s.calada = false; novos.unshift(...daSessao(s.sessao).filter((a) => a.estado === 'sem_sinal' && s.ultimos.has(a.id)).map((a) => s.ultimos.get(a.id)!)); }
    s.n = n; s.em = em; s.ultimo = Math.max(s.ultimo, ...novos.map((ev) => ev.seq));
    salas.set(sala, s);
    if (novos.length > 0) mexeuEm = agora();
    aplicar(novos);
    const presentes = new Set(p.presentes), sobraram = daSessao(s.sessao).filter((a) => !presentes.has(a.id));
    if (sobraram.length > 0) aplicar(sobraram.map((a) => feito(a, 'agente.saiu', { motivo: 'terminou' })));
    for (const id of s.ultimos.keys()) if (!presentes.has(id)) s.ultimos.delete(id);
  }

  async function passada(): Promise<void> {
    const tenho = [...salas].filter(([, s]) => !s.calada).map(([sala, s]) => `${sala}.${s.n}`).join(',');
    try {
      const r = await buscar(`${config.endereco}/api/mural?tenho=${tenho}`, { headers: { authorization: `Bearer ${config.leitura}` }, redirect: 'error', signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(String(r.status));
      const texto = await r.text();
      if (texto.length > MAX_RESPOSTA) throw new Error('grande');
      const m = JSON.parse(texto) as { agora: number; salas: { sala: string; n: number; em: number; corpo?: string }[] }, vistas = new Set<string>();
      for (const { sala, n, em, corpo } of m.salas) {
        vistas.add(sala);
        // As duas horas são do ponto de encontro: relógio errado na nuvem ou aqui não muda a conta.
        const idade = m.agora - em, s = salas.get(sala);
        if (idade > FOI_EMBORA_MS) { if (s) despedir(sala, s); continue; }
        if (typeof corpo === 'string') receber(sala, n, em, corpo); else if (s) s.em = em;
        const agoraEla = salas.get(sala);
        if (agoraEla && idade > CALADA_MS) calar(agoraEla);
      }
      for (const [sala, s] of salas) if (!vistas.has(sala)) despedir(sala, s);
      if (falhou) dizer('A nuvem voltou a responder.');
      falhou = false; respondeuEm = agora();
    } catch (erro) {
      const recusou = erro instanceof Error && erro.message === '401';
      if (!falhou) dizer(recusou ? 'O ponto de encontro da nuvem não reconhece este computador. Rode "npm run nuvem" de novo.' : 'Não consegui falar com o ponto de encontro da nuvem. Continuo tentando; os agentes daqui não dependem dele.');
      falhou = true;
      if (agora() - respondeuEm > CALADA_MS) for (const s of salas.values()) calar(s);
    }
  }

  const ritmo = (): number => (falhou || salas.size === 0 ? RITMO.vazio : agora() - mexeuEm < 120_000 ? RITMO.agitado : RITMO.calmo);
  let relogio: ReturnType<typeof setTimeout> | null = null, ligada = false;
  const girar = async (): Promise<void> => { await passada(); if (ligada) relogio = setTimeout(() => void girar(), ritmo()); };
  return {
    passada, ritmo,
    ligar(): void { ligada = true; void girar(); },
    desligar(): void { ligada = false; if (relogio) clearTimeout(relogio); },
  };
}
