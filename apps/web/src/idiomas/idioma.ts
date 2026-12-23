import type { Idioma } from '@firma/contrato';

const CHAVE = 'firma.idioma';

/** Armazenamento bloqueado pelo navegador não pode impedir a tela de abrir. */
export function idiomaInicial(preferidos: readonly string[] = navigator.languages): Idioma {
  try {
    const salvo = localStorage.getItem(CHAVE);
    if (salvo === 'pt' || salvo === 'en') return salvo;
  } catch { /* segue pelo navegador */ }
  return (preferidos[0] ?? 'pt').toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export function guardarIdioma(idioma: Idioma): void {
  try {
    localStorage.setItem(CHAVE, idioma);
  } catch { /* vale só para esta visita */ }
}
