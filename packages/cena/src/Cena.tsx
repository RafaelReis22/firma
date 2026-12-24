import type { PropsCena } from '@firma/contrato';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { use, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { PerspectiveCamera } from 'three';
import './cena.css';
import { Andar } from './motor/andar.ts';
import { carregar, modeloDe } from './motor/recursos.ts';
import type { Recursos } from './motor/recursos.ts';

const escuro = matchMedia('(prefers-color-scheme: dark)');
type Modo = 'mover' | 'girar';

function Motor({ recursos, etiquetas, props, modo }: { recursos: Recursos; etiquetas: RefObject<HTMLDivElement | null>; props: PropsCena; modo: Modo }) {
  const { gl, scene, camera, size } = useThree();
  const andar = useRef<Andar | null>(null);
  const [, quebrar] = useState<null>(null);
  useLayoutEffect(() => {
    const novo = new Andar(gl, scene, camera as PerspectiveCamera, etiquetas.current!, recursos, escuro.matches);
    const trocar = () => { novo.tema(escuro.matches).catch(console.error); };
    andar.current = novo;
    if (import.meta.env.DEV) Object.assign(globalThis, { __andar: novo });
    trocar();
    escuro.addEventListener('change', trocar);
    // Gente que não baixou deixaria o escritório vazio: quem usa a cena recebe o erro e mostra a lista.
    const chegou = () => { if (recursos.erro !== undefined) quebrar(() => { throw recursos.erro; }); else novo.chegou(); }, surdo = recursos.ouvir(chegou);
    if (recursos.erro !== undefined) chegou();
    return () => { surdo(); escuro.removeEventListener('change', trocar); novo.destruir(); andar.current = null; };
  }, [gl, scene, camera, etiquetas, recursos]);
  useLayoutEffect(() => { andar.current?.atualizar(props); });
  useEffect(() => { andar.current?.medir(); }, [size.width, size.height]);
  useEffect(() => { andar.current?.olho.modo(modo); }, [modo]);
  useFrame((_, dt) => { andar.current?.quadro(dt); }, 1); // prioridade 1: quem desenha é o motor
  return null;
}

/** O escritório em 3D. Só recebe PropsCena: não conhece rede nem comandos. */
export function Cena(props: PropsCena) {
  const recursos = use(carregar(escuro.matches, Object.values(props.estado.agentes).map(modeloDe), Object.values(props.estado.agentes).flatMap((a) => (a.sala === null ? [] : [a.sala]))));
  const etiquetas = useRef<HTMLDivElement>(null);
  const [modo, setModo] = useState<Modo>('mover');
  const pt = props.idioma === 'pt';
  return (
    <div className="cena">
      <Canvas flat={false} dpr={props.qualidade === 'alta' ? [1, 2] : 1} gl={{ antialias: props.qualidade === 'alta', alpha: true }} camera={{ fov: 26, near: 1, far: 320, position: [16, 46, 42] }}>
        <Motor recursos={recursos} etiquetas={etiquetas} props={props} modo={modo} />
      </Canvas>
      <div className="cena__etiquetas" ref={etiquetas} />
      <div className="cena__modos" role="group" aria-label={pt ? 'O que arrastar faz' : 'What dragging does'}>
        {(['mover', 'girar'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={modo === m} onClick={() => setModo(m)}>
            {m === 'mover' ? (pt ? 'Mover' : 'Move') : pt ? 'Girar' : 'Rotate'}
          </button>
        ))}
      </div>
    </div>
  );
}
