// simplifica: node simp.mjs pasta ; lê peças.json [{n,alvo,erro}] com n.pos n.att n.idx (binário)
import fs from 'node:fs'; import { createRequire } from 'node:module';
const r = createRequire(new URL('../../package.json', import.meta.url)); const cli = createRequire(r.resolve('@gltf-transform/cli'));
const { MeshoptSimplifier: S } = await import(cli.resolve('meshoptimizer')); await S.ready;
const d = process.argv[2]; const f = (p, T) => { const b = fs.readFileSync(`${d}/${p}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
for (const p of JSON.parse(fs.readFileSync(`${d}/pecas.json`))) {
  const pos = f(p.n + '.pos', Float32Array), att = f(p.n + '.att', Float32Array), idx = f(p.n + '.idx', Uint32Array), lock = f(p.n + '.trava', Uint8Array);
  const [o, e] = S.simplifyWithAttributes(idx, pos, 3, att, 5, [.4, .4, .4, 1, 1], lock, p.alvo * 3, p.erro, ['LockBorder']);
  fs.writeFileSync(`${d}/${p.n}.sai`, Buffer.from(o.buffer, o.byteOffset, o.byteLength)); console.log(p.n, idx.length / 3, '->', o.length / 3, e.toFixed(4));
}
