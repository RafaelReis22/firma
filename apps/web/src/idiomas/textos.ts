import type { Idioma } from '@firma/contrato';

/** Só textos da interface. Frase de estado, nome, cargo e duração saem do contrato. */
const pt = {
  aoVivo: 'ao vivo',
  demonstracao: 'demonstração',
  conectando: 'conectando',
  semConexao: 'sem conexão',
  trabalhando: (n: number) => `${n} trabalhando`,
  semMesa: (n: number) => `+${n} sem mesa`,
  trocarIdioma: 'Switch to English',

  avisoSemConexao: (s: string) => `Sem conexão há ${s} s. Isto é o último estado recebido.`,
  nuncaConectou: 'O escritório não respondeu. Rode npm start e abra o endereço que aparece no terminal.',
  recomeca: 'Fim do expediente. A demonstração já recomeça.',

  precisaDeVoce: 'Precisa de você',
  posicao: (n: number, total: number) => `${n} de ${total}`,

  painel: 'Agentes e daily',
  lista: 'Lista',
  agentes: 'Agentes',
  projeto: 'Projeto',
  todosOsProjetos: 'Todos os projetos',
  grupos: {
    precisa: 'Precisa de você',
    trabalhando: 'Trabalhando',
    disponiveis: 'Disponíveis',
    entregues: 'Entregues',
    sem_entrega: 'Saíram sem entregar',
  },
  entregouEm: (d: string) => `em ${d}`,
  nadaAinda: 'Nada ainda',

  cartao: 'Cartão de ponto',
  fechar: 'Fechar cartão',
  chamadoPor: 'Chamado por',
  sala: 'Sala',
  projetoDoAgente: 'Projeto',
  modelo: 'Modelo',
  gasto: 'Gasto',
  entrou: 'Entrou',
  irParaSala: (sala: string) => `Ver a sala ${sala}`,
  hora: 'Hora',
  oQueFez: 'O que fez',
  tempo: 'Tempo',
  saiuAs: 'Saiu às',

  daily: 'Daily',
  passagens: 'Passagens de trabalho',
  chamou: (chefe: string, n: number) => `${chefe} chamou ${n} agentes`,

  abrir: 'Abrir…',
  abrirRotulo: 'Abrir agente, sala, projeto ou daily',
  verAndar: 'Ver o andar',
  qualDeles: 'Qual deles?',

  vazioTitulo: 'Ninguém na firma.',
  vazioComo: 'Abra o Claude Code neste Mac e ele aparece aqui.',
  vazioNuvem: 'Os agentes que você dispara pelo aplicativo do Claude, na nuvem, ainda não aparecem aqui.',

  capaTitulo: 'Veja seus agentes de código trabalhando',
  dadosFicticios: 'dados fictícios',
  capaTexto: 'Cada pessoa é um agente do Claude Code. Luz acesa: está trabalhando. Luz âmbar: precisa de você.',
  abraNoComputador: 'Abra no computador para entrar no escritório.',
  verLista: 'Ver a lista',
};

export type Textos = typeof pt;

const en: Textos = {
  aoVivo: 'live',
  demonstracao: 'demo',
  conectando: 'connecting',
  semConexao: 'offline',
  trabalhando: (n) => `${n} working`,
  semMesa: (n) => `+${n} without a desk`,
  trocarIdioma: 'Mudar para português',

  avisoSemConexao: (s) => `Offline for ${s} s. This is the last state received.`,
  nuncaConectou: 'The office did not answer. Run npm start and open the address shown in the terminal.',
  recomeca: 'Day is over. The demo is about to start again.',

  precisaDeVoce: 'Needs you',
  posicao: (n, total) => `${n} of ${total}`,

  painel: 'Agents and daily',
  lista: 'List',
  agentes: 'Agents',
  projeto: 'Project',
  todosOsProjetos: 'All projects',
  grupos: {
    precisa: 'Needs you',
    trabalhando: 'Working',
    disponiveis: 'Available',
    entregues: 'Delivered',
    sem_entrega: 'Left without delivering',
  },
  entregouEm: (d) => `in ${d}`,
  nadaAinda: 'Nothing yet',

  cartao: 'Time card',
  fechar: 'Close card',
  chamadoPor: 'Called by',
  sala: 'Room',
  projetoDoAgente: 'Project',
  modelo: 'Model',
  gasto: 'Cost',
  entrou: 'Clocked in',
  irParaSala: (sala) => `See the ${sala} room`,
  hora: 'Time',
  oQueFez: 'What it did',
  tempo: 'Took',
  saiuAs: 'Left at',

  daily: 'Daily',
  passagens: 'Work handoffs',
  chamou: (chefe, n) => `${chefe} called ${n} agents`,

  abrir: 'Open…',
  abrirRotulo: 'Open an agent, room, project or daily',
  verAndar: 'See the whole floor',
  qualDeles: 'Which one?',

  vazioTitulo: 'Nobody is in.',
  vazioComo: 'Open Claude Code on this Mac and it shows up here.',
  vazioNuvem: 'Agents you start from the Claude app, in the cloud, do not show up here yet.',

  capaTitulo: 'Watch your coding agents at work',
  dadosFicticios: 'made-up data',
  capaTexto: 'Each person is a Claude Code agent. Lamp on: working. Amber lamp: needs you.',
  abraNoComputador: 'Open it on a computer to walk into the office.',
  verLista: 'See the list',
};

export const TEXTOS: Record<Idioma, Textos> = { pt, en };
