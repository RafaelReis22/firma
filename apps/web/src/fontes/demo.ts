import type { Idioma } from '@firma/contrato';
import en from '../../fitas/demo.en.jsonl?raw';
import pt from '../../fitas/demo.pt.jsonl?raw';
import type { PropsApp } from '../App.tsx';
import { criarFonteFita } from './fonte-fita.ts';
import { lerFita } from './ler-fita.ts';

export function criarDemo(idioma: Idioma): Pick<PropsApp, 'fonte' | 'aoTrocarIdioma'> {
  const fitas = { pt: lerFita(pt), en: lerFita(en) };
  const fonte = criarFonteFita(fitas[idioma]);
  return { fonte, aoTrocarIdioma: (novo) => fonte.trocarFita(fitas[novo]) };
}
