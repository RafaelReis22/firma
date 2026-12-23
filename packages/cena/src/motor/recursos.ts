import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import dados from '../../assets/andar.json';
import fonte from '../../assets/patrick-hand.woff2?url';
import { sorteDe } from './plano.ts';
import { fundir } from './superficie.ts';
import type { Forma } from './superficie.ts';

// Tudo vai junto no build: a cena não busca nada de outro endereço.
const urls = import.meta.glob<string>('../../assets/*.{glb,webp}', { eager: true, query: '?url', import: 'default' });
const url = (nome: string): string => {
  const u = urls[`../../assets/${nome}`];
  if (!u) throw new Error(`falta o arquivo ${nome}`);
  return u;
};

const PREDIO = ['equipe', 'direcao', 'reuniao', 'predio', 'anexo', 'terreno'] as const, LAZER = ['convivencia', 'academia'] as const;
export const MODULOS = [...PREDIO, ...LAZER] as const;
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
export type Caixa = [centro: [number, number, number], tamanho: [number, number, number], giro?: number];
export interface FichaDoModulo { postos: [number, number][]; linhas: Record<string, Caixa[]>; telas: Record<string, TelaDoPosto[]>; xicaras?: Record<string, [x: number, y: number, z: number, giro: number, cor: string]>; escala: number; escalaNoite: number }
export interface LugarDeDescanso { onde: string; sala: number | null; x: number; y: number; giro: number; pose: Clipe; alto?: number; rota: [number, number][]; roda?: string; faz?: 'jogo' | 'xadrez' | 'cafe'; lado?: 0 | 1; passagem?: boolean }
interface Dados { equipe: FichaDoModulo; direcao: FichaDoModulo; reuniao: FichaDoModulo; convivencia: FichaDoModulo; academia: FichaDoModulo; predio: FichaDoModulo & { portas: { frente: number[]; tras: number[] } }; anexo: FichaDoModulo; terreno: FichaDoModulo & { pecas: Record<string, [number, number, number, number][]> }; lugares: LugarDeDescanso[] }
export const FICHAS = dados as unknown as Dados;

type Ouvinte = () => void;
export type Luzes = Partial<Record<Modulo, THREE.Texture>>;
export interface Recursos {
  /** As salas de lazer chegam depois. */
  partes: Record<(typeof PREDIO)[number], Record<string, Forma>> & Partial<Record<(typeof LAZER)[number], Record<string, Forma>>>;
  luzes: Luzes;
  luzDeNoite: boolean;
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
export async function luzes(noite: boolean, quais: readonly Modulo[] = MODULOS): Promise<Luzes> {
  const l = await Promise.all(quais.map((m) => imagem(`luz-${m}${noite ? '-noite' : ''}.webp`, { canal: 1 })));
  return Object.fromEntries(quais.map((m, i) => [m, l[i]!]));
}

/** O corpo de cada agente sai do id. Na Direção é sempre o primeiro da lista. */
export const modeloDe = (a: { id: string; sala: number | null }): number => (a.sala === 0 ? 0 : 1 + (sorteDe(a.id) % (PESSOAS.length - 1)));

let promessa: Promise<Recursos> | null = null;
/**
 * Em três levas, para a cena aparecer antes de tudo chegar: o prédio com a luz do tema, que esta promessa espera;
 * depois os corpos de `presentes`; por fim, os outros corpos, as salas de lazer e os movimentos de descanso.
 */
export function carregar(noite: boolean, presentes: readonly number[]): Promise<Recursos> {
  promessa ??= (async () => {
    const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), modelo = (n: string) => gl.loadAsync(url(n));
    const partes = async (m: Modulo) => Object.fromEntries((await modelo(`${m}.glb`)).scene.children.map((o) => [o.name, fundir(o)]));
    const letra = new FontFace('Patrick Hand', `url(${fonte})`).load().then((f) => { document.fonts.add(f); }).catch(() => {});
    const [mods, mapas, piso, carvalho, trama] = await Promise.all([
      Promise.all(PREDIO.map(partes)), luzes(noite, PREDIO), imagem('piso.webp', { repete: true }), imagem('carvalho.webp', { repete: true }), imagem('trama.webp', { repete: true }), letra,
    ]);
    const ouvintes = new Set<Ouvinte>(), avisar = (erro?: unknown) => { rec.erro ??= erro; for (const f of ouvintes) f(); };
    const rec: Recursos = {
      partes: Object.fromEntries(PREDIO.map((m, i) => [m, mods[i]!])) as Recursos['partes'], luzes: mapas, luzDeNoite: noite, piso, carvalho, trama, corpos: PESSOAS.map(() => null), clipes: {}, completo: false, erro: undefined,
      ouvir(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    };
    const clipes = (l: readonly Clipe[]) => Promise.all(l.map(async (c) => { rec.clipes[c] = (await modelo(`${c}.glb`)).animations; }));
    const deTrabalho = clipes(DE_TRABALHO), corpo = async (n: number) => {
      const [c] = await Promise.all([modelo(`${PESSOAS[n]!.id}.glb`), deTrabalho]); c.scene.traverse((o) => { o.frustumCulled = false; }); rec.corpos[n] = c.scene; avisar();
    };
    const lazer = async (m: Modulo) => { const [p, l] = await Promise.all([partes(m), luzes(noite, [m])]); (rec.partes as Record<string, unknown>)[m] = p; Object.assign(rec.luzes, l); avisar(); };
    (async () => {
      await Promise.all([...new Set(presentes)].map(corpo));
      await Promise.all(PESSOAS.map((_, n) => n).filter((n) => !presentes.includes(n)).map(corpo));
      // Sem as salas de lazer ninguém descansa, mas o escritório continua valendo.
      Promise.all([...LAZER.map(lazer), clipes(CLIPES.filter((c) => !DE_TRABALHO.includes(c)))]).then(() => { rec.completo = true; avisar(); }, console.warn);
    })().catch(avisar);
    return rec;
  })();
  return promessa;
}
