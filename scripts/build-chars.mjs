// Builds the outside scene's character assets from the Quaternius Ultimate Modular Men/Women packs (CC0).
//   node scripts/build-chars.mjs <packs dir containing men/ and women/> [out dir, default public/outside/chars]
// Per character: no normals (the material is flat shaded, which suits the low poly look and saves bytes), the 4 skinned parts become ONE mesh with one primitive, materials baked into COLOR_0, no UVs, no animations.
// Per body type: one clips file (armature only) with the allowlisted clips. Everything is meshopt compressed.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import fs from 'fs';
import zlib from 'zlib';

const SRC = process.argv[2], OUT = process.argv[3] || 'public/outside/chars';
if (!SRC) { console.error('usage: node scripts/build-chars.mjs <packs dir> [out dir]'); process.exit(1); }
// CC0 allowlist only. The women Sci Fi, Witch, Worker, Suit, Soldier packs are CC-BY and Medieval is unconfirmed, so they are never listed here.
const CHARS = [
  ['m-hoodie', 'men/Hoodie Character.glb'], ['m-casual', 'men/Casual Character.glb'], ['m-business', 'men/Business Man.glb'], ['m-worker', 'men/Worker.glb'],
  ['m-punk', 'men/Punk.glb'], ['m-beach', 'men/Beach Character.glb'], ['m-farmer', 'men/Farmer.glb'],
  ['w-anim1', 'women/Animated Woman.glb'], ['w-anim2', 'women/Animated Woman-nIItLV9nxS.glb'], ['w-punk', 'women/Punk.glb'], ['w-adventurer', 'women/Adventurer.glb'],
];
const CLIPS = ['Idle', 'Walk', 'Run', 'Interact', 'Wave', 'HitRecieve', 'Roll']; // allowlist: no weapon, fight or death clips ever ship
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
fs.mkdirSync(OUT, { recursive: true });
const drop = (a) => { a.listChannels().forEach((c) => c.dispose()); a.listSamplers().forEach((q) => q.dispose()); a.dispose(); };
const bare = (a) => a.getName().replace(/^.*\|/, '');

async function character(id, file) {
  const doc = await io.read(`${SRC}/${file}`), root = doc.getRoot(), buf = root.listBuffers()[0];
  const skins = root.listSkins(), skin0 = skins[0], names = skin0.listJoints().map((n) => n.getName());
  const nodes = root.listNodes().filter((n) => n.getMesh() && n.getSkin());
  if (nodes.length !== 4) throw new Error(`${id}: expected 4 skinned parts, got ${nodes.length}`);
  const pos = [], col = [], jnt = [], wgt = [], idx = []; let base = 0; const seen = new Map();
  for (const n of nodes) {
    const jn = n.getSkin().listJoints().map((j) => names.indexOf(j.getName()));
    if (jn.some((v) => v < 0)) throw new Error(`${id}: joint missing from the first skin`);
    for (const p of n.getMesh().listPrimitives()) {
      const c = p.getMaterial().getBaseColorFactor(), P = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), I = p.getIndices(), cnt = P.getCount(), v = [0, 0, 0, 0];
      const remap = new Int32Array(cnt);
      for (let i = 0; i < cnt; i++) {
        const q = P.getElement(i, [0, 0, 0]), jw = J.getElement(i, [0, 0, 0, 0]).map((k) => jn[k]), ww = W.getElement(i, [0, 0, 0, 0]);
        const key = `${n.getName()}|${c.join()}|${q.map((x) => x.toFixed(5)).join()}|${jw.join()}|${ww.map((x) => x.toFixed(4)).join()}`;
        let k = seen.get(key);
        if (k === undefined) { k = seen.size; seen.set(key, k); pos.push(...q); col.push(c[0], c[1], c[2], 1); jnt.push(...jw); wgt.push(...ww); }
        remap[i] = k;
      }
      for (let i = 0; i < I.getCount(); i++) idx.push(remap[I.getScalar(i)]);
      base += cnt;
    }
  }
  const acc = (type, arr, norm) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf).setNormalized(!!norm);
  const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(pos)))
    .setAttribute('COLOR_0', acc('VEC4', new Float32Array(col))).setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(jnt))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(wgt)))
    .setIndices(acc('SCALAR', new Uint32Array(idx)));
  const mat = doc.createMaterial('char').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(1).setMetallicFactor(0);
  prim.setMaterial(mat);
  const mesh = doc.createMesh('char').addPrimitive(prim);
  const host = nodes[0].getParentNode() || root.listScenes()[0];
  const node = doc.createNode('Body').setMesh(mesh).setSkin(skin0).setScale(nodes[0].getScale());
  nodes.forEach((n) => n.dispose());
  for (const s of skins.slice(1)) s.dispose();
  for (const m of root.listMeshes()) if (m !== mesh) m.dispose();
  host.addChild ? host.addChild(node) : host.addChild(node);
  root.listAnimations().forEach(drop);
  await doc.transform(weld(), prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const out = `${OUT}/${id}.glb`; await io.write(out, doc);
  return { out, tris: idx.length / 3, verts: seen.size, src: base };
}

async function clips(id, file) {
  const doc = await io.read(`${SRC}/${file}`), root = doc.getRoot();
  for (const a of root.listAnimations()) if (!CLIPS.includes(bare(a))) drop(a); else a.setName(bare(a));
  for (const n of root.listNodes()) if (n.getMesh()) n.dispose();
  for (const m of root.listMeshes()) m.dispose();
  for (const s of root.listSkins()) s.dispose();
  for (const m of root.listMaterials()) m.dispose();
  await doc.transform(resample(), prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const out = `${OUT}/${id}.glb`; await io.write(out, doc);
  return { out, names: root.listAnimations().map((a) => a.getName()) };
}

const report = [];
for (const [id, f] of CHARS) { const r = await character(id, f); report.push(r.out); console.log(id, `${r.verts} verts (${r.src} before weld), ${r.tris} tris`); }
const cm = await clips('clips-men', 'men/Hoodie Character.glb'), cw = await clips('clips-women', 'women/Animated Woman.glb');
report.push(cm.out, cw.out); console.log('clips', cm.names.join(' '), '|', cw.names.join(' '));
let raw = 0, gz = 0, br = 0;
for (const f of report) {
  const b = fs.readFileSync(f), g = zlib.gzipSync(b, { level: 9 }).length, r = zlib.brotliCompressSync(b).length; raw += b.length; gz += g; br += r;
  console.log(f.split('/').pop().padEnd(18), String(b.length).padStart(8), 'raw', String(g).padStart(8), 'gzip', String(r).padStart(8), 'brotli');
}
console.log('TOTAL', raw, 'raw', gz, 'gzip', br, 'brotli');
