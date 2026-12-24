import type { Animacao } from '@firma/contrato';
import type { Desenho, Tom } from './papel.ts';

export type { Desenho, Tom };
/** Uma linha de texto em luz. Os textos chegam prontos: aqui ninguém escreve frase de estado. */
export interface Linha { id: string | null; nome: string; texto: string; hora: string | null; tom: Tom }
export interface Lista { titulo: string; vazio: string; linhas: Linha[] }
/** Cartão na beira da mesa. Clicado, a Central avisa com a posição dele na lista. */
export interface Ficha { icone: Desenho; nome: string; texto: string }
export type VistaDaCentral =
  | { tipo: 'repouso'; mesas: Lista | null; saidas: Lista; fichas: Ficha[] }
  /** animacao null: já saiu, então aparece de pé ao lado da mesa. */
  | { tipo: 'agente'; id: string; sala: number | null; animacao: Animacao | null; lugar: string; linha: Linha; estado: string }
  | { tipo: 'predio'; sala: number | null }
  | { tipo: 'lista'; lista: Lista; tom: Tom }
  | { tipo: 'quadro'; colunas: (Lista & { tom: Tom })[] }
  | { tipo: 'arquitetura' }
  | { tipo: 'malote'; montado: boolean };
/** No que a pessoa clicou dentro do holograma. */
export type Escolha = { tipo: 'agente'; id: string } | { tipo: 'ficha'; n: number } | { tipo: 'malote' };
/** O que o próprio holograma resolve, sem avisar a página: trocar a coluna à vista. */
export type Toque = Escolha | { tipo: 'coluna'; giro: number };
