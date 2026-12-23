import type { EstadoEscritorio } from '@firma/contrato';
import { useLoja, useTextos } from '../estado/contexto.ts';
import { projetosDe } from '../estado/grupos.ts';
import { Daily } from './Daily.tsx';
import { Lista } from './Lista.tsx';

function FiltroDeProjeto({ projetos }: { projetos: string[] }) {
  const t = useTextos();
  const projeto = useLoja((s) => s.projeto);
  const filtrar = useLoja((s) => s.filtrarProjeto);
  return (
    <select className="filtro" aria-label={t.projeto} value={projeto ?? ''} onChange={(e) => filtrar(e.target.value || null)}>
      <option value="">{t.todosOsProjetos}</option>
      {projetos.map((p) => <option key={p}>{p}</option>)}
    </select>
  );
}

function Abas() {
  const t = useTextos();
  const aba = useLoja((s) => s.aba);
  const mostrarAba = useLoja((s) => s.mostrarAba);
  return (
    <div className="abas">
      {(['agentes', 'daily'] as const).map((a) => <button key={a} type="button" aria-pressed={a === aba} onClick={() => mostrarAba(a)}>{t[a]}</button>)}
    </div>
  );
}

export function Painel({ estado }: { estado: EstadoEscritorio }) {
  const t = useTextos();
  const projeto = useLoja((s) => s.projeto);
  const aba = useLoja((s) => s.aba);
  const projetos = projetosDe(estado);
  const filtravel = aba === 'agentes' && (projetos.length > 1 || projeto !== null);
  return (
    <nav className="painel" id="painel" aria-label={t.painel}>
      <div className="painel__topo">
        <Abas />
        {filtravel && <FiltroDeProjeto projetos={projeto === null || projetos.includes(projeto) ? projetos : [projeto, ...projetos]} />}
      </div>
      {aba === 'daily' ? <Daily estado={estado} /> : <div className="painel__rolagem"><Lista estado={estado} /></div>}
    </nav>
  );
}
