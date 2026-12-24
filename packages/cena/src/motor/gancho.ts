import * as THREE from 'three';
import type { Pessoa } from './gente.ts';
import type { FichaDaOficina } from './recursos.ts';
import { malha } from './superficie.ts';
import type { Forma } from './superficie.ts';
import { sorte, um } from './vida.ts';

// Gancho, o ajudante da Oficina: um braço que corre num trilho, com lanterna e três dedos. Percorre a bancada, ilumina a peça de quem está lá, busca ferramenta no painel,
// às vezes põe no lugar errado e corrige, e quando está à toa olha para quem passa. É ambiente: nada aqui fala do trabalho dos agentes.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Passo = (dt: number) => boolean;
interface Postura { x?: number; p?: THREE.Vector3; l?: THREE.Vector3; garra?: number; arco?: number }
/** x: carro no trilho; p: punho; l: para onde a lanterna olha; garra: 0 fechada, 1 aberta. */
interface Pose { x: number; p: THREE.Vector3; l: THREE.Vector3; garra: number }
export interface Gancho { passo: (dt: number) => void; /** Some enquanto a sala ainda está subindo. */ mostrar: (sim: boolean) => void; readonly ocupado: boolean; readonly mao: THREE.Vector3 }
const L1 = .68, L2 = .60, PONTA = .185, TAMPO = .952, limite = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)); // braço, antebraço, do punho ao meio dos dedos, altura da bancada
const suave = (t: number) => t * t * t * (t * (6 * t - 15) + 10), BAIXO = V(0, -1, 0);
const CASA = .98, FIM = [-3.6, 1.95] as const, PAINEL = V(1.40, 1.74, -3.452); // onde ele descansa, até onde o trilho vai e o gancho da chave
const VER = [V(-1.62, 1.25, -3.10), V(-1.13, 1.10, -3.20), V(.62, 1.02, -3.28), V(1.42, 1.04, -2.98), V(-3.62, 1.0, -3.10)]; // o que ele gosta de conferir na bancada

interface Pecas { g: THREE.Group; partes: Record<string, Forma>; corpo: THREE.Material; pivos: FichaDaOficina['pivos']; gente: ReadonlyMap<string, Pessoa>; robo: { x: number; z: number }; canto: THREE.Vector3 }
export function criarGancho({ g, partes, corpo, pivos, gente, robo, canto }: Pecas): Gancho {
  const [ty, tz] = pivos.trilho!, grupo = (pai: THREE.Object3D, nome: string | null, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); if (nome) o.add(malha(partes[nome]!, corpo)); pai.add(o); return o; };
  const carro = grupo(g, 'robo_carro', CASA, tz, -ty), giro = grupo(carro, 'robo_ombro', 0, -.135), braco = grupo(giro, 'robo_braco', 0, -.080), ante = grupo(braco, 'robo_antebraco', 0, -L1), mao = grupo(ante, 'robo_mao', 0, -L2);
  const dedos = [0, 1, 2].map((i) => { const base = grupo(mao, null, 0, -.110); base.rotation.y = i * Math.PI * 2 / 3; return grupo(base, 'robo_dedo', 0, 0, .034); });
  const chave = grupo(g, 'robo_chave'); chave.position.copy(PAINEL);
  // ---------- lanterna: facho, bulbo e a mancha quente onde ele aponta
  const degrade = (f: (k: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = c.height = 128; f(c.getContext('2d')!); return new THREE.CanvasTexture(c); }, soma = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false } as const;
  const facho = new THREE.Mesh(new THREE.CylinderGeometry(.026, .17, .62, 28, 1, true).translate(0, -.31, 0), new THREE.MeshBasicMaterial({ ...soma, side: THREE.DoubleSide, opacity: .17, map: degrade((k) => { const d = k.createLinearGradient(0, 0, 0, 128); d.addColorStop(0, '#ffd9a0'); d.addColorStop(1, '#000'); k.fillStyle = d; k.fillRect(0, 0, 128, 128); }) })); facho.position.set(0, -.097, .074); facho.renderOrder = 6; mao.add(facho);
  const redonda = degrade((k) => { const d = k.createRadialGradient(64, 64, 2, 64, 64, 64); d.addColorStop(0, '#ffd39a'); d.addColorStop(.45, '#8a5c2c'); d.addColorStop(1, '#000'); k.fillStyle = d; k.fillRect(0, 0, 128, 128); });
  const mancha = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...soma, map: redonda })), bulbo = new THREE.Sprite(new THREE.SpriteMaterial({ ...soma, map: redonda, opacity: .8 })); mancha.renderOrder = 5; bulbo.scale.setScalar(.15); bulbo.position.set(0, -.10, .074); g.add(mancha); mao.add(bulbo);

  // ---------- placa de máquina com o nome dele, na carcaça do carro e nos dois lados do braço
  const placa = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 112; const k = c.getContext('2d')!; k.fillStyle = '#c9ccd1'; k.beginPath(); k.roundRect(2, 2, 508, 108, 18); k.fill(); k.strokeStyle = '#4a4e57'; k.lineWidth = 5; k.beginPath(); k.roundRect(12, 12, 488, 88, 12); k.stroke(); k.fillStyle = '#23262c'; for (const x of [32, 480]) { k.beginPath(); k.arc(x, 56, 7, 0, 7); k.fill(); } k.font = "800 62px 'Archivo Variable',Archivo,sans-serif"; k.textAlign = 'center'; k.textBaseline = 'middle'; k.letterSpacing = '10px'; k.fillText('GANCHO', 261, 60); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshLambertMaterial({ map: t, transparent: true }); })();
  const por = (pai: THREE.Object3D, w: number, x: number, y: number, z: number, ry: number, rz: number) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 112 / 512), placa); o.position.set(x, y, z); o.rotation.set(0, ry, rz, 'YXZ'); pai.add(o); return o; };
  por(carro, .15, 0, -.070, .0765, 0, 0); por(carro, .15, 0, -.070, -.0765, Math.PI, 0); por(braco, .21, .0318, -.34, 0, Math.PI / 2, Math.PI / 2); por(braco, .21, -.0318, -.34, 0, -Math.PI / 2, -Math.PI / 2);

  // ---------- estado: o que ele quer (q) e onde está de verdade (a), que segue com mola e por isso balança um pouco ao parar
  const pousado = (): Pose => ({ x: CASA, p: V(CASA + .06, 1.60, -2.82), l: V(CASA + .1, 1.0, -2.6), garra: .35 }), q = pousado(), a = pousado(), v = { x: 0, p: V(), l: V() };
  let t = 0, fila: Passo[] = [], pausa = 3, leva = false, onde: 'painel' | 'bancada' = 'painel', chaveAte = 0, rumo = Math.PI, rola = 0, querRola = 0; const punho = (alvo: THREE.Vector3, dir: THREE.Vector3) => alvo.clone().addScaledVector(dir, -PONTA);
  const mover = (para: Postura, dura?: number): Passo => { let k = 0, de: Pose | undefined, d = dura ?? 1; return (dt) => { // sai devagar, chega devagar, recua um nada antes de partir
    if (!de) { de = { x: q.x, p: q.p.clone(), l: q.l.clone(), garra: q.garra }; if (dura === undefined) d = limite(.45 + 1.05 * Math.max(Math.abs((para.x ?? q.x) - q.x), (para.p ?? q.p).distanceTo(q.p)), .5, 3.4); }
    k = Math.min(1, k + dt / d); const s = suave(k), antes = s - .045 * Math.sin(Math.PI * Math.min(1, k * 3)) * (k < 1 / 3 ? 1 : 0); if (para.x !== undefined) q.x = de.x + (para.x - de.x) * antes;
    if (para.p) { q.p.lerpVectors(de.p, para.p, antes); q.p.y += (para.arco ?? 0) * Math.sin(Math.PI * s); } if (para.l) q.l.lerpVectors(de.l, para.l, suave(Math.min(1, k * 1.45))); if (para.garra !== undefined) q.garra = de.garra + (para.garra - de.garra) * s; return k === 1; // o olhar chega antes da mão
  }; };
  const esperar = (s: number): Passo => (dt) => (s -= dt) <= 0, faz = (f: () => void): Passo => () => { f(); return true; }, garra = (n: number, s = .35) => mover({ garra: n }, s);
  const gesto = (tipo: 'sim' | 'nao' | 'curioso', dura = 1.1): Passo => { let k = 0, base: THREE.Vector3 | undefined; return (dt) => { base ??= q.l.clone(); k = Math.min(1, k + dt / dura); const w = Math.sin(Math.PI * k), o = Math.sin(k * Math.PI * (tipo === 'nao' ? 5 : 4)); q.l.copy(base); if (tipo === 'nao') q.l.x += .24 * w * o; else if (tipo === 'sim') q.l.y += .20 * w * o; querRola = tipo === 'curioso' ? .55 * w : 0; if (k === 1) { q.l.copy(base); querRola = 0; } return k === 1; }; };

  const naBancada = () => [...gente.values()].flatMap((p) => { const o = p.aqui?.faz === 'bancada' && !p.fila.length ? p.aqui.alvo?.clone().sub(canto) : undefined; return o && o.z < -2.5 ? [{ p, o }] : []; });
  type NaBancada = ReturnType<typeof naBancada>[number];
  const alto = (x: number) => ({ x: limite(x, ...FIM), p: V(limite(x, ...FIM) + .05, 1.86, -2.84), garra: .3, arco: .15 }); // postura de viagem: passa por cima das cabeças
  function acompanhar({ o }: NaBancada): Passo[] { // chega pelo lado, ilumina a peça e acena que viu
    const x = limite(o.x + .56, ...FIM); return [mover({ ...alto(x), l: o }), mover({ p: V(o.x + .33, 1.50, -2.98), l: o, garra: .22 }), gesto('curioso', 1.6), esperar(sorte(4, 9)), mover({ p: V(o.x + .28, 1.38, -2.92), l: o }), esperar(sorte(3, 7)), gesto('sim'), esperar(sorte(1, 3))];
  }
  const PAREDE = V(0, 0, -1);
  function pegar(de: THREE.Vector3, dir: THREE.Vector3): Passo[] { return [mover({ p: punho(de, dir).add(dir === BAIXO ? V(0, .16, 0) : V(0, .02, .16)), l: de.clone(), garra: 1 }), mover({ p: punho(de, dir), l: de.clone().add(dir) }, .7), garra(.12), faz(() => { leva = true; }), esperar(.15), mover({ p: punho(de, dir).add(dir === BAIXO ? V(0, .20, 0) : V(0, .05, .20)), l: de.clone().add(dir) }, .8)]; }
  function largar(em: THREE.Vector3, dir: THREE.Vector3, lugar: 'painel' | 'bancada'): Passo[] { return [mover({ p: punho(em, dir).add(dir === BAIXO ? V(0, .14, 0) : V(0, .02, .14)), l: em.clone().add(dir), arco: .10 }), mover({ p: punho(em, dir), l: em.clone().add(dir) }, .7), faz(() => { leva = false; onde = lugar; chave.position.copy(em); chave.rotation.set(dir === BAIXO ? Math.PI / 2 : 0, 0, 0); }), garra(1, .4), mover({ p: punho(em, dir).add(dir === BAIXO ? V(0, .18, 0) : V(0, .03, .20)), l: em.clone() }, .7)]; }
  function entregar({ p, o }: NaBancada): Passo[] { // busca a chave no painel e põe ao lado da peça; uma vez em três erra o lugar, percebe e corrige
    const perto = o.x > -1 ? V(.21, TAMPO + .006, -2.90) : V(-2.06, TAMPO + .006, -2.90), longe = perto.clone().add(V(o.x > -1 ? .31 : .24, 0, .02)), erra = Math.random() < .4;
    const corrige = [mover({ p: V(longe.x + .05, 1.45, -2.86), l: longe.clone(), garra: .6 }, .7), esperar(.5), mover({ l: o.clone() }, .5), esperar(.45), mover({ l: longe.clone() }, .4), gesto('nao', 1.2), ...pegar(longe, BAIXO), ...largar(perto, BAIXO, 'bancada')];
    return [mover({ ...alto(PAINEL.x - .10), l: PAINEL.clone() }), ...pegar(PAINEL, PAREDE), mover({ ...alto(o.x + .62), l: o.clone(), garra: .12 }), ...largar(erra ? longe : perto, BAIXO, 'bancada'), ...(erra ? corrige : []), mover({ p: V(perto.x + .22, 1.52, -2.90), l: V(p.g.position.x - canto.x, 1.55, p.g.position.z - canto.z), garra: .3 }), gesto('sim'), faz(() => { chaveAte = t + sorte(25, 45); }), esperar(1.2)];
  }
  function guardar(): Passo[] { const de = chave.position.clone(); return [mover({ ...alto(de.x + .18), l: de }), ...pegar(de, BAIXO), mover({ ...alto(PAINEL.x - .10), l: PAINEL.clone(), garra: .12 }), ...largar(PAINEL, PAREDE, 'painel'), gesto('sim', .8)]; }
  function conferir(): Passo[] { const o = um(VER)!.clone(); return [mover({ ...alto(o.x + .22), l: o }), mover({ p: V(o.x + .20, 1.52, -2.84), l: o, garra: .3 }), gesto('curioso', 1.7), esperar(sorte(1, 3)), mover({ p: V(o.x + .02, 1.46, -2.80), l: o }), esperar(sorte(1, 2.5)), ...(Math.random() < .5 ? [gesto('sim')] : [])]; }
  const voltar = () => [mover({ ...alto(CASA), l: V(CASA, 1.1, -2.7) }), mover({ p: pousado().p, garra: .35 })];
  function decidir() {
    const l = naBancada(), p = um(l); if (onde === 'bancada' && t > chaveAte) { fila = [...guardar(), ...voltar()]; pausa = sorte(3, 8); return; }
    const r = Math.random(); fila = p && r < .45 && onde === 'painel' ? [...entregar(p), ...(Math.random() < .5 ? acompanhar(p) : []), ...voltar()] : p && r < .85 ? [...acompanhar(p), ...voltar()] : [...conferir(), ...voltar()]; pausa = sorte(6, 15);
  }
  function espiar(): void { // à toa, olha para quem passa por perto; se não há ninguém, olha em volta devagar
    let melhor: THREE.Vector3 | null = null, perto = 5.2; for (const o of [...gente.values()].filter((o) => o.g.visible).map((o) => V(o.g.position.x - canto.x, o.aqui?.mesa ? 1.15 : 1.55, o.g.position.z - canto.z)).concat(V(robo.x - canto.x, .5, robo.z - canto.z))) { const d = o.distanceTo(a.p); if (d < perto) { perto = d; melhor = o; } }
    const alvo = melhor ?? V(CASA + 1.6 * Math.sin(t * .31), 1.0 + .3 * Math.sin(t * .47), -1.6 + .6 * Math.cos(t * .23)); q.l.lerp(alvo, .06); q.p.set(CASA + .06 + .05 * Math.sin(t * .8), 1.60 + .018 * Math.sin(t * 1.15), -2.80 + .03 * Math.sin(t * .53)); querRola = melhor && perto < 2.6 ? .28 * Math.sin(t * .7) : 0;
  }

  const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), dir = V(), ombro = V(), ponta = V(), raio = V();
  function montar(): void { // põe as juntas onde a mão precisa estar
    carro.position.x = a.x; ombro.set(a.x, tz - .215, -ty); const dx = a.p.x - ombro.x, dz = a.p.z - ombro.z, h = Math.max(.16, Math.hypot(dx, dz)), alvoRumo = Math.atan2(dx, dz); rumo += Math.atan2(Math.sin(alvoRumo - rumo), Math.cos(alvoRumo - rumo)) * .35; giro.rotation.y = rumo;
    const y = a.p.y - ombro.y, r = limite(Math.hypot(h, y), .16, L1 + L2 - .012), al = Math.atan2(h, -y), a1 = al + Math.acos(limite((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1)), b = Math.atan2(r * Math.sin(al) - L1 * Math.sin(a1), r * Math.cos(al) - L1 * Math.cos(a1)); braco.rotation.x = -a1; ante.rotation.x = a1 - b;
    carro.updateWorldMatrix(true, true); mao.getWorldPosition(ponta); g.worldToLocal(ponta); dir.copy(a.l).sub(ponta); if (dir.lengthSq() < 1e-4) dir.copy(BAIXO); dir.normalize(); if (dir.y > .55) { dir.y = .55; dir.normalize(); }
    Q1.setFromUnitVectors(BAIXO, dir); Q2.setFromAxisAngle(dir, rola); Q1.premultiply(Q2); ante.getWorldQuaternion(Q2).invert(); mao.quaternion.copy(Q2.multiply(Q1)); for (const d of dedos) d.rotation.x = .30 - .95 * a.garra;
    if (leva) { mao.updateWorldMatrix(false, false); chave.position.copy(g.worldToLocal(mao.localToWorld(V(0, -PONTA, 0)))); chave.quaternion.copy(Q1).multiply(Q2.setFromAxisAngle(V(1, 0, 0), Math.PI / 2)); }
    const k = (TAMPO + .004 - ponta.y) / (dir.y || -1e-3); raio.copy(ponta).addScaledVector(dir, k); const naMesa = dir.y < -.12 && k > 0 && k < 1.5 && raio.z < -2.74 && raio.z > -3.48 && raio.x > -4.1 && raio.x < 1.8; mancha.visible = naMesa; facho.scale.y = naMesa ? Math.min(1, Math.max(.05, k - .08) / .62) : 1; if (naMesa) { mancha.position.copy(raio); mancha.scale.setScalar(.34 + .62 * k); mancha.material.opacity = limite(1.25 - k * .8, .25, .9); }
  }
  function mola(dt: number): void { const w = 11, z = .62; for (let n = 0; n < 2; n++) { const d = dt / 2; v.x += (w * w * (q.x - a.x) - 2 * .9 * w * v.x) * d; a.x += v.x * d; for (const [k, zz] of [['p', z], ['l', .8]] as const) { v[k].addScaledVector(q[k].clone().sub(a[k]), w * w * d).multiplyScalar(Math.max(0, 1 - 2 * zz * w * d)); a[k].addScaledVector(v[k], d); } } a.garra += (q.garra - a.garra) * (1 - Math.exp(-dt * 16)); rola += (querRola - rola) * (1 - Math.exp(-dt * 6)); }
  function passo(dt: number): void { t += dt; if (fila.length) { if (fila[0]!(dt)) fila.shift(); } else { espiar(); if ((pausa -= dt) <= 0) decidir(); } if (dt) mola(Math.min(dt, .05)); montar(); }
  rumo = Math.PI; montar();
  return { passo, mostrar: (sim) => { carro.visible = chave.visible = sim; if (!sim) mancha.visible = false; }, get ocupado() { return fila.length > 0; }, get mao() { return a.p; } };
}
