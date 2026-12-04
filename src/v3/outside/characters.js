// Character assets for the outside scene: loads the compressed GLBs in public/outside/chars, clones them with SkeletonUtils and drives their clips.
// Each character is one SkinnedMesh (one draw call) with baked vertex colours. Clips live in one file per body type.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { glow } from './glow.js';

const BASE = '/outside/chars/';
export const PLAYER = 'm-hoodie';
// Which characters each graphics tier loads. The first entry of every list is spawned first.
export const CAST = {
  low: ['m-casual', 'w-anim1', 'm-worker'],
  medium: ['m-casual', 'w-anim1', 'm-worker', 'w-punk', 'm-business', 'm-beach'],
  high: ['m-casual', 'w-anim1', 'm-worker', 'w-punk', 'm-business', 'm-beach', 'w-anim2', 'm-farmer', 'm-punk', 'w-adventurer'],
};
const KEEP = ['Idle', 'Walk', 'Run', 'Interact', 'Wave', 'HitRecieve', 'Roll'];
const cache = new Map(); // url -> promise of a parsed glTF. The scene is rebuilt on a tier change, so each file loads once.
const load = (name) => {
  if (!cache.has(name)) cache.set(name, new Promise((res, rej) => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); l.load(`${BASE}${name}.glb`, res, undefined, rej); }));
  return cache.get(name);
};
const gender = (id) => (id[0] === 'w' ? 'women' : 'men');
const heights = new Map();

export async function loadCast(ids) {
  const want = [...new Set([PLAYER, ...ids])], sets = [...new Set(want.map(gender))];
  const [glbs, clips] = await Promise.all([Promise.all(want.map(load)), Promise.all(sets.map((g) => load(`clips-${g}`)))]);
  const chars = new Map(want.map((id, i) => [id, glbs[i]])), clipSets = {};
  sets.forEach((g, i) => { clipSets[g] = new Map(clips[i].animations.filter((a) => KEEP.includes(a.name)).map((a) => [a.name, a])); });
  return { chars, clips: clipSets };
}

function material(tint) {
  const m = glow(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 0.6);
  if (tint) m.color.set(tint); return m;
}

export class Actor {
  constructor(cast, id, { tint = null, height } = {}) {
    this.id = id; this.holder = new THREE.Group();
    const root = clone(cast.chars.get(id).scene); this.mesh = null;
    root.traverse((o) => { if (o.isSkinnedMesh) { this.mesh = o; o.material = material(tint); } });
    root.updateMatrixWorld(true);
    if (!heights.has(id)) { const b = new THREE.Box3().setFromObject(root, true); heights.set(id, { h: b.max.y - b.min.y, y: b.min.y }); }
    const m = heights.get(id), k = (height || (gender(id) === 'women' ? 1.68 : 1.78)) / m.h;
    root.position.y = -m.y; this.holder.scale.setScalar(k); this.holder.add(root); this.root = root;
    this.mixer = new THREE.AnimationMixer(root); this.act = {};
    const set = cast.clips[gender(id)];
    for (const n of KEEP) { const c = set.get(n); if (!c) continue; const a = this.mixer.clipAction(c); a.setLoop(['Idle', 'Walk', 'Run'].includes(n) ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true; this.act[n] = a; }
    this.w = { Idle: 1, Walk: 0, Run: 0 }; this.busy = 0; this.once = null; this.clip = 'Idle';
    for (const n of ['Idle', 'Walk', 'Run']) { this.act[n].play(); this.act[n].setEffectiveWeight(n === 'Idle' ? 1 : 0); }
    this.mixer.update(Math.random() * 1.5);
  }
  // Plays a one-shot clip (Interact, Wave, HitRecieve, Roll). Returns its length in seconds.
  play(name, rate = 1) {
    const a = this.act[name]; if (!a) return 0;
    if (this.once) this.once.fadeOut(0.1);
    a.reset().setEffectiveTimeScale(rate).setEffectiveWeight(1).fadeIn(0.1).play(); this.once = a; this.clip = name;
    this.busy = a.getClip().duration / rate; return this.busy;
  }
  // Blends Idle, Walk and Run from the ground speed in m/s.
  update(dt, signed) {
    const speed = Math.abs(signed), sg = signed < 0 ? -1 : 1; let t;
    if (this.busy > 0) { this.busy -= dt; t = { Idle: 0, Walk: 0, Run: 0 }; if (this.busy <= 0 && this.once) { this.once.fadeOut(0.2); this.once = null; } }
    else { const idle = Math.min(1, Math.max(0, 1 - (speed - 0.1) / 0.6)), run = Math.min(1, Math.max(0, (speed - 3.0) / 0.9)); t = { Idle: idle, Run: run, Walk: Math.max(0, 1 - idle - run) }; this.clip = run > 0.5 ? 'Run' : idle > 0.5 ? 'Idle' : 'Walk'; }
    const k = Math.min(1, dt * 10);
    for (const n of ['Idle', 'Walk', 'Run']) { this.w[n] += (t[n] - this.w[n]) * k; this.act[n].setEffectiveWeight(this.w[n]); }
    // The clips are in place; their feet move at 1.25 m/s (Walk) and 3.06 m/s (Run) at timeScale 1, so these rates keep the feet on the ground.
    this.act.Walk.timeScale = sg * Math.min(2.6, Math.max(0.5, speed / 1.25)); this.act.Run.timeScale = Math.min(1.9, Math.max(0.8, speed / 3.06));
    this.mixer.update(dt);
  }
  dispose() { this.mixer.stopAllAction(); this.mesh?.material.dispose(); this.mesh?.skeleton?.dispose(); }
}
