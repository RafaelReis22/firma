import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import dados from '../../assets/andar.json';
import fonte from '../../assets/patrick-hand.woff2?url';
import { ARRANJOS, SALAS_DO_PREDIO, arranjoDe, sorteDe } from './plano.ts';
import type { Arranjo } from './plano.ts';
import { fundir } from './superficie.ts';
import type { Forma } from './superficie.ts';

// Tudo vai junto no build: a cena não busca nada de outro endereço.
const urls = import.meta.glob<string>('../../assets/*.{glb,webp}', { eager: true, query: '?url', import: 'default' });
const url = (nome: string): string => {
  const u = urls[`../../assets/${nome}`];
  if (!u) throw new Error(`falta o arquivo ${nome}`);
  return u;
};

const PREDIO = ['predio', 'recepcao', 'terreno', 'direcao'] as const, LAZER = ['oficina', 'convivencia', 'academia'] as const;
export const MODULOS = [...PREDIO, ...ARRANJOS, 'cantos', 'reuniao', 'anexo', ...LAZER] as const;
export type Modulo = (typeof MODULOS)[number];
export const PESSOAS = [
  { id: 'caio', andar: 0.9, carregando: 0.65 }, // de camisa: é quem fica na Direção
  { id: 'ana', andar: 0.86, carregando: 0.62 },
  { id: 'davi', andar: 0.97, carregando: 0.69 },
  { id: 'lia', andar: 0.81, carregando: 0.58 },
  { id: 'bruno', andar: 0.96, carregando: 0.69 },
  { id: 'nina', andar: 0.88, carregando: 0.63 },
] as const; // velocidade em m/s em que o pé não escorrega
export const CLIPES = ['digitando', 'sentado', 'em-pe', 'telefone', 'andar', 'andar-carregando', 'sentar', 'levantar', 'sentado-falando', 'em-pe-falando', 'ouvindo', 'pebolim', 'correr', 'pedalar', 'halter', 'barra', 'alongar'] as const;
export type Clipe = (typeof CLIPES)[number];
/** O que alguém precisa para entrar, sentar, trabalhar e sair. Os outros só servem a quem está descansando. */
const DE_TRABALHO: readonly Clipe[] = ['digitando', 'sentado', 'em-pe', 'andar', 'andar-carregando', 'sentar', 'levantar'];

export interface TelaDoPosto { nome: string; tipo: 'centro' | 'codigo' | 'pe' | 'note'; w: number; h: number }
/** Posto: centro da mesa e para onde ela vira, em graus. Giro 0: quem senta olha para -x. */
export type PostoNaFicha = [x: number, y: number, giro?: number];
export interface FichaDoModulo {
  postos: PostoNaFicha[]; telas: Record<string, TelaDoPosto[]>; xicaras?: Record<string, [x: number, y: number, z: number, giro: number, cor: string]>;
  /** Caminho de cada porta (1: do fundo, -1: da frente) até o lado de cada cadeira. */
  rotas?: Record<'1' | '-1', [number, number][][]>;
  escala: number; escalaNoite: number; escalaMesas?: number;
}
export interface FichaDaOficina extends FichaDoModulo { pivos: Record<string, [number, number, number]>; mesa: { x: number; y: number; tampo: number; raio: number; vidro: number } }
/** sala: 6 Convivência, 7 Academia, 8 Oficina; null: medidas do prédio (recepção e calçada). alvo: a peça em que as mãos mexem. */
export interface LugarDeDescanso { onde: string; sala: 6 | 7 | 8 | null; x: number; y: number; giro: number; pose: Clipe; alto?: number; rota: [number, number][]; roda?: string; faz?: 'jogo' | 'xadrez' | 'cafe' | 'bancada'; lado?: 0 | 1; passagem?: boolean; alvo?: [number, number, number] }
type Dados = Record<Exclude<Modulo, 'predio' | 'terreno' | 'oficina'>, FichaDoModulo> & { oficina: FichaDaOficina; predio: FichaDoModulo & { portas: { sala: number[]; entrada: number } }; terreno: FichaDoModulo & { pecas: Record<string, [number, number, number, number][]> }; lugares: LugarDeDescanso[] };
export const FICHAS = dados as unknown as Dados;

type Ouvinte = () => void;
export type Luzes = Partial<Record<Modulo, THREE.Texture>>;
export interface Recursos {
  /** O que ainda não chegou fica de fora. */
  partes: Partial<Record<Modulo, Record<string, Forma>>>;
  luzes: Luzes;
  luzDeNoite: boolean;
  /** Mapa só das luminárias das mesas. Vale de dia e de noite. */
  mesas: Luzes;
  piso: THREE.Texture; carvalho: THREE.Texture; trama: THREE.Texture;
  /** null: ainda não chegou. */
  corpos: (THREE.Object3D | null)[];
  clipes: Partial<Record<Clipe, THREE.AnimationClip[]>>;
  completo: boolean;
  erro: unknown;
  /** Chama a cada corpo e a cada sala que chega, no fim e se alguém não baixar. */
  ouvir: (f: Ouvinte) => () => void;
}

export async function imagem(nome: string, { canal = 0, repete = false } = {}): Promise<THREE.Texture> {
  const r = await fetch(url(nome));
  if (!r.ok) throw new Error(`não abriu ${nome}`);
  const t = new THREE.Texture(await createImageBitmap(await r.blob()));
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.channel = canal;
  if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
/** Um arquivo de modelo só. Quem já baixou tudo usa a cópia do navegador. */
export const modelo = (nome: string) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url(nome));
export async function luzes(noite: boolean, quais: readonly Modulo[] = MODULOS): Promise<Luzes> {
  const l = await Promise.all(quais.map((m) => imagem(`luz-${m}${noite ? '-noite' : ''}.webp`, { canal: 1 })));
  return Object.fromEntries(quais.map((m, i) => [m, l[i]!]));
}

/** O corpo de cada agente sai do id. Na Direção é sempre o primeiro da lista. */
export const modeloDe = (a: { id: string; sala: number | null }): number => (a.sala === 0 ? 0 : 1 + (sorteDe(a.id) % (PESSOAS.length - 1)));

/** O que entra na primeira leva: o prédio e os arranjos das salas com gente, no máximo dois, para abrir com até 5 MB. */
export function primeiraLeva(salas: readonly number[]): Modulo[] {
  const deEquipe = [...new Set(salas)].filter((n) => n > 0).sort((a, b) => a - b), arranjos = [...new Set(deEquipe.map(arranjoDe))].slice(0, 2) as Arranjo[];
  return [...PREDIO, ...arranjos, ...(deEquipe.some((n) => n > SALAS_DO_PREDIO) ? (['anexo'] as const) : [])];
}

let promessa: Promise<Recursos> | null = null;
/**
 * Em levas, para a cena aparecer antes de tudo chegar: o prédio e as salas com gente, que esta promessa espera; depois os corpos de `presentes`;
 * em seguida o resto das salas de equipe e a reunião; por fim, os outros corpos, a Oficina, as salas de lazer e os movimentos de descanso.
 */
export function carregar(noite: boolean, presentes: readonly number[], salas: readonly number[]): Promise<Recursos> {
  promessa ??= (async () => {
    const letra = new FontFace('Patrick Hand', `url(${fonte})`).load().then((f) => { document.fonts.add(f); }).catch(() => {});
    const ouvintes = new Set<Ouvinte>(), avisar = (erro?: unknown) => { rec.erro ??= erro; for (const f of ouvintes) f(); };
    const [piso, carvalho, trama] = await Promise.all([imagem('piso.webp', { repete: true }), imagem('carvalho.webp', { repete: true }), imagem('trama.webp', { repete: true })]);
    const rec: Recursos = {
      partes: {}, luzes: {}, mesas: {}, luzDeNoite: noite, piso, carvalho, trama, corpos: PESSOAS.map(() => null), clipes: {}, completo: false, erro: undefined,
      ouvir(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    };
    const sala = async (m: Modulo) => {
      const [glb, l, mesas] = await Promise.all([modelo(`${m}.glb`), luzes(noite, [m]), FICHAS[m].escalaMesas ? imagem(`luz-${m}-mesas.webp`, { canal: 1 }) : null]);
      rec.partes[m] = Object.fromEntries(glb.scene.children.map((o) => [o.name, fundir(o, m === 'terreno')])); Object.assign(rec.luzes, l); if (mesas) rec.mesas[m] = mesas;
    };
    const chega = async (m: Modulo) => { await sala(m); avisar(); }, primeira = primeiraLeva(salas), faltam = MODULOS.filter((m) => !primeira.includes(m)), lazer: readonly Modulo[] = LAZER;
    await Promise.all([...primeira.map(sala), letra]);
    const clipes = (l: readonly Clipe[]) => Promise.all(l.map(async (c) => { rec.clipes[c] = (await modelo(`${c}.glb`)).animations; }));
    const deTrabalho = clipes(DE_TRABALHO), corpo = async (n: number) => {
      const [c] = await Promise.all([modelo(`${PESSOAS[n]!.id}.glb`), deTrabalho]); c.scene.traverse((o) => { o.frustumCulled = false; }); rec.corpos[n] = c.scene; avisar();
    };
    (async () => {
      await Promise.all([...new Set(presentes)].map(corpo));
      await Promise.all(faltam.filter((m) => !lazer.includes(m)).map(chega));
      await Promise.all(PESSOAS.map((_, n) => n).filter((n) => !presentes.includes(n)).map(corpo));
      // Sem as salas de lazer ninguém descansa, mas o escritório continua valendo.
      Promise.all([...LAZER.map(chega), clipes(CLIPES.filter((c) => !DE_TRABALHO.includes(c)))]).then(() => { rec.completo = true; avisar(); }, console.warn);
    })().catch(avisar);
    return rec;
  })();
  return promessa;
}
