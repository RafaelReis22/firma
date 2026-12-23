import type { Idioma } from '@firma/contrato';

const formato = (idioma: Idioma, segundos: boolean) =>
  new Intl.DateTimeFormat(idioma === 'pt' ? 'pt-BR' : 'en-US', { hour: '2-digit', minute: '2-digit', ...(segundos ? { second: '2-digit' } : {}), hourCycle: 'h23' });

const COMPLETA = { pt: formato('pt', true), en: formato('en', true) };
const CURTA = { pt: formato('pt', false), en: formato('en', false) };

export const hora = (em: string, idioma: Idioma) => COMPLETA[idioma].format(new Date(em));
export const horaCurta = (em: string, idioma: Idioma) => CURTA[idioma].format(new Date(em));

export const dolares = (valor: number, idioma: Idioma) => new Intl.NumberFormat(idioma === 'pt' ? 'pt-BR' : 'en-US', { style: 'currency', currency: 'USD' }).format(valor);
