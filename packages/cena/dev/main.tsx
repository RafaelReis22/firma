import { estadoInicial, reduzir } from '@firma/contrato';
import type { EventoEscritorio, PropsCena } from '@firma/contrato';
import fita from '@firma/contrato/fitas/fita-exemplo.jsonl?raw';
import '@fontsource-variable/archivo/wght.css';
import '@fontsource-variable/martian-mono/standard.css';
import { Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Cena } from '../src/index.ts';

// Página isolada da cena. ?t=90 começa a fita em 90 s; &sala=1 e &agente=N abrem numa vista; &calmo e &parada servem para foto.
const q = new URLSearchParams(location.search), eventos = fita.trim().split('\n').map((l) => JSON.parse(l) as EventoEscritorio);
const inicioDaFita = Date.parse(eventos[0]!.em), salto = Number(q.get('t') ?? 0) * 1000, aberta = Date.now();
const agora = () => inicioDaFita + salto + (q.has('parada') ? 0 : Date.now() - aberta);
const livres = Number(q.get('livres') ?? 0); // &livres=6: os seis primeiros ficam disponíveis há cinco minutos, para ver a Convivência
const ate = (ms: number) => {
  const e = eventos.filter((ev) => Date.parse(ev.em) <= ms).reduce(reduzir, estadoInicial('demo')), agentes = Object.fromEntries(Object.entries(e.agentes).map(([id, a], i) => [id, i > 0 && i <= livres ? { ...a, estado: 'ocioso' as const, estadoDesde: new Date(ms - 300_000).toISOString() } : a]));
  return { ...e, agentes };
};

function Pagina() {
  const [estado, setEstado] = useState(() => ate(agora()));
  const [selecionadoId, setSelecionadoId] = useState<string | null>(() => Object.keys(estado.agentes)[Number(q.get('agente') ?? -1)] ?? null);
  const [sala, setSala] = useState<number | null>(q.has('sala') ? Number(q.get('sala')) : null);
  useEffect(() => {
    if (q.has('parada') || livres) return;
    const alarmes = eventos.filter((e) => Date.parse(e.em) > agora()).map((ev) => setTimeout(() => setEstado((e) => reduzir(e, ev)), Date.parse(ev.em) - agora()));
    return () => alarmes.forEach(clearTimeout);
  }, []);
  const vista: PropsCena['vista'] = selecionadoId ? 'mesa' : sala !== null ? 'sala' : 'andar';
  return (
    <Suspense fallback="Abrindo">
      <Cena estado={estado} selecionadoId={selecionadoId} aoSelecionar={setSelecionadoId} vista={vista} salaEmFoco={selecionadoId ? (estado.agentes[selecionadoId]?.sala ?? null) : sala} aoEntrarNaSala={setSala} aberto={null} idioma={q.get('idioma') === 'en' ? 'en' : 'pt'} agora={agora} movimentoReduzido={q.has('calmo')} qualidade="alta" />
    </Suspense>
  );
}
createRoot(document.getElementById('raiz')!).render(<Pagina />);
