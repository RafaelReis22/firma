import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import type { PropsApp } from './App.tsx';
import { criarFonteSse } from './fontes/fonte-sse.ts';
import { idiomaInicial } from './idiomas/idioma.ts';
import './estilos/index.css';

const idioma = idiomaInicial();

/** Em desenvolvimento, `?fita` toca a fita de exemplo como se fosse ao vivo, sem servidor. */
async function aoVivo(): Promise<PropsApp> {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('fita')) {
    const [{ criarFonteFita }, { lerFita }, { default: fita }] = await Promise.all([import('./fontes/fonte-fita.ts'), import('./fontes/ler-fita.ts'), import('@firma/contrato/fitas/fita-exemplo.jsonl?raw')]);
    return { fonte: criarFonteFita(lerFita(fita), { modo: 'ao_vivo' }), idioma, listaAberta: true };
  }
  return { fonte: criarFonteSse(), idioma, listaAberta: true };
}

async function demonstracao(): Promise<PropsApp> {
  const { criarDemo } = await import('./fontes/demo.ts');
  return { ...criarDemo(idioma), idioma, listaAberta: false };
}

const props = __DEMO__ ? await demonstracao() : await aoVivo();
createRoot(document.getElementById('raiz')!).render(<App {...props} />);
