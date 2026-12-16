// Offline render of the outside-city engine to WAV (no browser). Usage: node scripts/render-engine.mjs <outDir> [current|v1|v2|v3|all]
// Writes engine-idle / engine-cruise-3rd / engine-full-throttle-gears / engine-lift-off .wav (44.1 kHz mono 16-bit, 8 s each).
// The DSP below is a parameterised copy of EngineDSP.process in src/v3/outside/engine-worklet.js; the "current" set holds that file's
// shipped constants and is checked sample-for-sample against the real EngineDSP before rendering. Gear and rpm come from gearbox.js.
import { EngineDSP } from '../src/v3/outside/engine-worklet.js';
import { createGearbox } from '../src/v3/outside/gearbox.js';
import fs from 'node:fs';
import path from 'node:path';

// cyl: cylinders (pulses a second = rpm * cyl / 120). cg: per-cylinder amplitude pattern (firing order feel). form: [freq, Q, gain] x3 for
// exhaust body / mid / rasp (freq shifts with rpm as in the worklet). noise: intake roar gain mult. nzMix: noise inside the pulse.
// pulse: decay-time mult (longer = rounder, burblier). jit: timing jitter fraction. mis: idle misfire odds mult. lpHz: exhaust low-pass on the sum (0 = none).
export const SETS = {
  current: { cyl: 4, cg: [1, 0.82, 1.12, 0.9], form: [[105, 2.2, 5.2], [430, 3.2, 3.2], [1500, 4, 1]], raspSweep: 500, noise: 1, nzMix: 0.45, pulse: 1, jit: 0.14, mis: 1, lpHz: 0, drive: 0.9 },
  v1: { cyl: 8, cg: [1, 0.8, 1.15, 0.85, 1.05, 0.78, 1.12, 0.9], form: [[78, 2.0, 6.4], [310, 2.8, 3.6], [1100, 3.5, 1.6]], raspSweep: 350, noise: 0.8, nzMix: 0.4, pulse: 1.6, jit: 0.2, mis: 1.6, lpHz: 2600, drive: 1.0 },
  v2: { cyl: 4, cg: [1, 0.9, 1.1, 0.95], form: [[125, 2.4, 3.8], [560, 3.0, 3.4], [2100, 3.0, 3.6]], raspSweep: 900, noise: 1.9, nzMix: 0.75, pulse: 0.7, jit: 0.2, mis: 1, lpHz: 0, drive: 1.1 },
  v3: { cyl: 4, cg: [1, 0.85, 1.08, 0.92], form: [[95, 1.8, 5.4], [330, 2.4, 2.4], [1100, 3, 0.8]], raspSweep: 200, noise: 0.6, nzMix: 0.25, pulse: 1.25, jit: 0.1, mis: 0.7, lpHz: 1100, drive: 0.8 },
};
const SR = 44100, DUR = 8;

class ParamDSP extends EngineDSP {
  constructor(sr, P) { super(sr); this.P = P; this.cg = P.cg.slice(); this.cmask = P.cg.length; this.cyl = 0; this.olp = 0; }
  process(out, n = out.length) {
    const P = this.P;
    if (this.vol <= 0.0005) { out.fill(0, 0, n); return; }
    const sr = this.sr, k = 1 - Math.exp(-n / sr / 0.05);
    this.rpmS += (this.rpm - this.rpmS) * k; this.thrS += (this.thr - this.thrS) * (1 - Math.exp(-n / sr / 0.06));
    const rp = this.rpmS, th = this.thrS, rn = Math.min(1, Math.max(0, (rp - 700) / 5800)), fire = rp * P.cyl / 120;
    const shift = 1 + 0.25 * rn, rev = this.rev, F = P.form;
    this.bp(this.f[0], F[0][0] * shift, F[0][1]); this.bp(this.f[1], F[1][0] * shift, F[1][1]); this.bp(this.f[2], F[2][0] + P.raspSweep * rn, F[2][1]);
    const decay = Math.exp(-1 / (sr * (0.0016 - 0.0008 * th) * P.pulse)), inc = fire / sr, load = 0.35 + 0.65 * th;
    const gb = F[0][2] * load, gm = F[1][2] * load * (0.7 + 0.5 * rn), gr = (rev ? 0.05 : 0.04 + 0.5 * th * th) * 0.9 * F[2][2];
    const lpk = 1 - Math.exp(-2 * Math.PI * (260 + 500 * rn + 300 * th) / sr), gi = (0.05 + 0.2 * th) * (0.25 + 0.75 * rn) * P.noise;
    const olk = P.lpHz ? 1 - Math.exp(-2 * Math.PI * P.lpHz / sr) : 0;
    const [f0, f1, f2] = this.f; let ph = this.phase, ex = this.ex, lp = this.lp, lp2 = this.lp2, olp = this.olp;
    for (let i = 0; i < n; i++) {
      ph += inc;
      if (ph >= 1 + this.jit) {
        ph -= 1 + this.jit; this.jit = (this.rnd() - 0.5) * P.jit;
        let a = (0.78 + 0.44 * this.rnd()) * this.cg[this.cyl = (this.cyl + 1) % this.cmask];
        if (th < 0.15) { if (this.rnd() < (0.05 + 0.25 * (1 - rn) * (th < 0.02 ? 1 : 0.2)) * P.mis) a *= 0.25; else if (rn > 0.35 && this.rnd() < 0.05) a *= 2.1; }
        ex += a;
      }
      ex *= decay;
      const nz = this.rnd() * 2 - 1, x = ex * ((1 - P.nzMix) + P.nzMix * nz * (0.3 + th));
      let y = 0, v;
      v = f0.b0 * x + f0.b2 * f0.x2 - f0.a1 * f0.y1 - f0.a2 * f0.y2; f0.x2 = f0.x1; f0.x1 = x; f0.y2 = f0.y1; f0.y1 = v; y += v * gb;
      v = f1.b0 * x + f1.b2 * f1.x2 - f1.a1 * f1.y1 - f1.a2 * f1.y2; f1.x2 = f1.x1; f1.x1 = x; f1.y2 = f1.y1; f1.y1 = v; y += v * gm;
      v = f2.b0 * x + f2.b2 * f2.x2 - f2.a1 * f2.y1 - f2.a2 * f2.y2; f2.x2 = f2.x1; f2.x1 = x; f2.y2 = f2.y1; f2.y1 = v; y += v * gr * 6;
      lp += (nz * (0.4 + 0.6 * Math.min(1, ex)) - lp) * lpk; lp2 += (lp - lp2) * lpk; y += lp2 * gi * 6;
      if (olk) { olp += (y - olp) * olk; y = olp; }
      out[i] = Math.tanh(y * P.drive) * this.vol;
    }
    this.phase = ph; this.ex = ex; this.lp = lp; this.lp2 = lp2; this.olp = olp;
  }
}

// Per-frame drive: returns [rpm, thr] for each clip, stepping the real gearbox at 60 Hz.
function clipTrack(name) {
  const gb = createGearbox(), dt = 1 / 60, N = Math.round(DUR * 60), tr = [];
  let sp = 0;
  for (let i = 0; i < N; i++) {
    const t = i * dt; let thr = 0, s;
    if (name === 'idle') { sp = 0; thr = 0; }
    else if (name === 'cruise-3rd') { gb.lock(3); sp = 11; thr = 0.3; }
    else if (name === 'full-throttle-gears') { thr = 1; sp = Math.min(24, sp + dt * 4.2 * (1 - sp / 28)); }
    else { // lift-off: hard in 3rd, then off the throttle at 3 s while the car coasts down
      gb.lock(3); thr = t < 3 ? 1 : 0; sp = t < 3 ? Math.min(14, 8 + t * 3) : Math.max(5, 14 - (t - 3) * 1.6);
    }
    s = gb.step(dt, sp, thr, false); tr.push([s.rpm, s.thr]);
  }
  return tr;
}
export function render(P, name) {
  const d = P === 'real' ? new EngineDSP(SR) : new ParamDSP(SR, P), tr = clipTrack(name), blk = Math.round(SR / 60), out = new Float32Array(SR * DUR), buf = new Float32Array(blk);
  for (let o = 0, i = 0; o < out.length; o += blk, i++) {
    const n = Math.min(blk, out.length - o), [rpm, thr] = tr[Math.min(i, tr.length - 1)];
    d.set(rpm, thr, false, 1); d.process(buf, n); out.set(buf.subarray(0, n), o);
  }
  return out;
}
function wav(f) {
  const b = Buffer.alloc(44 + f.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + f.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(f.length * 2, 40);
  for (let i = 0; i < f.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f[i])) * 32767), 44 + i * 2);
  return b;
}
const CLIPS = ['idle', 'cruise-3rd', 'full-throttle-gears', 'lift-off'];
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))) {
  const dir = process.argv[2], which = process.argv[3] || 'all';
  if (!dir) { console.error('usage: node scripts/render-engine.mjs <outDir> [current|v1|v2|v3|all]'); process.exit(1); }
  let maxDiff = 0; const a = render('real', 'full-throttle-gears'), b = render(SETS.current, 'full-throttle-gears');
  for (let i = 0; i < a.length; i++) maxDiff = Math.max(maxDiff, Math.abs(a[i] - b[i]));
  console.log('parameterised current vs shipped EngineDSP, max abs diff:', maxDiff);
  for (const k of which === 'all' ? ['current', 'v1', 'v2', 'v3'] : [which]) {
    fs.mkdirSync(path.join(dir, k), { recursive: true });
    for (const c of CLIPS) {
      const f = render(SETS[k], c); let pk = 0, ss = 0; for (const v of f) { pk = Math.max(pk, Math.abs(v)); ss += v * v; }
      fs.writeFileSync(path.join(dir, k, `engine-${c}.wav`), wav(f));
      console.log(k, c, (f.length / SR).toFixed(1) + 's', 'peak', pk.toFixed(3), 'rms', Math.sqrt(ss / f.length).toFixed(3));
    }
  }
}
