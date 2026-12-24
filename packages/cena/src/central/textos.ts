import type { Idioma } from '@firma/contrato';

/** Textos que só existem dentro do holograma. Nome, estado e departamento saem do contrato. */
const pt = {
  acesa: (n: number) => `${n} trabalhando`,
  chama: (n: number) => (n === 1 ? '1 precisa de você' : `${n} precisam de você`),
  quieta: (n: number) => `${n} em pausa`,
  saiu: (n: number) => (n === 1 ? '1 entregou' : `${n} entregaram`),
  time: (acesos: number, total: number) => (total === 1 ? (acesos ? 'trabalhando' : 'em pausa') : `${acesos} de ${total} trabalhando`),
  ha: (min: number) => `há ${min} min`,
  mais: (n: number) => `e mais ${n}`,
  salas: { recepcao: 'Recepção', academia: 'Academia', oficina: 'Oficina', reuniao: 'Reunião', convivencia: 'Convivência' } as Record<string, string>,
  sessoes: 'Sessões principais',
  partes: [['Claude Code', 'no seu computador, grava em ~/.claude'], ['Leitor', 'só lê, nunca escreve'], ['Servidor local', 'limpa e junta os eventos'], ['Tela', 'o escritório ao vivo, em 3D']] as [string, string][],
  malote: { casco: 'casco', bandeja: 'compartimento de papel', placa: 'placa', bateria: 'bateria', rodas: 'rodas' },
  leva: 'Leva papel de mesa em mesa.', levando: 'Levando papel agora', naBase: 'Na base, na Oficina',
};
export type TextosDeLuz = typeof pt;
const en: TextosDeLuz = {
  acesa: (n) => `${n} working`,
  chama: (n) => (n === 1 ? '1 needs you' : `${n} need you`),
  quieta: (n) => `${n} paused`,
  saiu: (n) => `${n} delivered`,
  time: (acesos, total) => (total === 1 ? (acesos ? 'working' : 'paused') : `${acesos} of ${total} working`),
  ha: (min) => `${min} min ago`,
  mais: (n) => `and ${n} more`,
  salas: { recepcao: 'Reception', academia: 'Gym', oficina: 'Workshop', reuniao: 'Meeting room', convivencia: 'Lounge' },
  sessoes: 'Main sessions',
  partes: [['Claude Code', 'on your computer, writes to ~/.claude'], ['Reader', 'only reads, never writes'], ['Local server', 'cleans and merges events'], ['Screen', 'the live office, in 3D']],
  malote: { casco: 'shell', bandeja: 'paper tray', placa: 'board', bateria: 'battery', rodas: 'wheels' },
  leva: 'Carries paper from desk to desk.', levando: 'Carrying paper now', naBase: 'At its base, in the Workshop',
};
export const TEXTOS_DE_LUZ: Record<Idioma, TextosDeLuz> = { pt, en };
