/** Do caderno ao pacote. Puro: a hora vem de fora. Usa o mesmo tradutor que lê o disco do computador. */
import type { EventoEscritorio } from '@firma/contrato';
import { criarNormalizador } from '@firma/servidor/normalizador';
import type { Pacote } from '@firma/servidor/cofre';
import { PREFIXO } from '@firma/servidor/cofre';

const MAX_RECENTES = 100;
/** Conversa sem projeto abre na pasta de casa da máquina. O nome dessa pasta não diz nada a ninguém. */
const PASTA_DE_CASA = /^\/(home\/[\w-]+|root)\/?$/;

export function criarRemessa(sessao: string) {
  const n = criarNormalizador(), id = `${PREFIXO}${sessao}`;
  let ultimo = 0, relogioEm = 0, semProjeto = false, recentes: EventoEscritorio[] = [];
  /** O que não pode faltar de quem está na mesa, por mais antigo que seja: quem é e como se chama. */
  const presentes = new Map<string, EventoEscritorio[]>();
  const ativos = new Set<string>();

  /** O número do evento sai da hora: se o mensageiro cair e reler o caderno, o que já foi entregue sai com o mesmo número. */
  const guardar = (eventos: EventoEscritorio[], em: number): void => {
    for (const cru of eventos) {
      ultimo = Math.max(ultimo + 1, em * 10);
      const ev = { ...cru, seq: ultimo, ...(cru.tipo === 'agente.entrou' && semProjeto ? { dados: { ...cru.dados, projeto: 'Conversa na nuvem' } } : {}) } as EventoEscritorio;
      if (ev.tipo === 'agente.entrou') presentes.set(ev.agenteId, [ev]);
      else if (ev.tipo === 'agente.ficha') presentes.get(ev.agenteId)?.push(ev);
      else if (ev.tipo === 'agente.saiu') { presentes.delete(ev.agenteId); ativos.delete(ev.agenteId); }
      else if (ev.tipo === 'agente.estado' && ev.dados.estado === 'ocioso') ativos.delete(ev.agenteId);
      else if (ev.tipo === 'agente.estado' || ev.tipo === 'agente.pediu') ativos.add(ev.agenteId);
      recentes = [...recentes, ev].slice(-MAX_RECENTES);
    }
  };
  const relogio = (em: number): void => {
    // Relendo o caderno: refaz os segundos que passaram entre uma anotação e outra, até meio minuto.
    for (let t = Math.max(relogioEm + 1000, em - 30_000); relogioEm > 0 && t < em; t += 1000) guardar(n.relogio(t), t);
    guardar(n.relogio(em), em); relogioEm = em;
  };
  return {
    receber(p: Record<string, unknown>, em: number): void {
      if (relogioEm > 0 && em > relogioEm) relogio(em);
      if (typeof p.cwd === 'string' && presentes.size === 0) semProjeto = PASTA_DE_CASA.test(p.cwd);
      guardar(n.gancho({ ...p, session_id: id }, em), em); relogioEm = Math.max(relogioEm, em);
    },
    relogio,
    ultimo: () => ultimo,
    /** Alguém no meio de uma tarefa? */
    trabalhando: () => ativos.size > 0,
    vazia: () => presentes.size === 0,
    pacote(): Pacote {
      const primeiro = recentes[0]?.seq ?? 0, antigos = [...presentes.values()].flat().filter((ev) => ev.seq < primeiro);
      return { v: 1, sessao: id, presentes: [...presentes.keys()], eventos: [...antigos.sort((a, b) => a.seq - b.seq), ...recentes] };
    },
  };
}
