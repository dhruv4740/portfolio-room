// Procedural combustion engine for the outside city: a firing-pulse model, no audio files.
// One short decaying exhaust pulse per cylinder firing (4 cylinders, so rpm/30 pulses a second) with random amplitude and timing jitter,
// rung through three resonant band-passes (exhaust body, mid, a little rasp) plus low-passed noise for the intake roar.
// Loaded two ways: as an AudioWorklet module (served from this origin, allowed by script-src 'self') and, if that fails, imported
// on the main thread for a ScriptProcessor fallback. Offline tools import EngineDSP directly.
export class EngineDSP {
  constructor(sr = 48000) {
    this.sr = sr; this.phase = 0; this.cyl = 0; this.ex = 0; this.rpm = 800; this.thr = 0; this.rev = 0; this.vol = 1;
    this.rpmS = 800; this.thrS = 0; this.seed = 12345; this.lp = 0; this.lp2 = 0; this.jit = 0;
    this.f = [0, 1, 2].map(() => ({ b0: 0, b2: 0, a1: 0, a2: 0, x1: 0, x2: 0, y1: 0, y2: 0 }));
    this.cg = [1, 0.82, 1.12, 0.9];
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  bp(f, fc, q) { const w = 2 * Math.PI * fc / this.sr, al = Math.sin(w) / (2 * q), a0 = 1 + al; f.b0 = al / a0; f.b2 = -al / a0; f.a1 = -2 * Math.cos(w) / a0; f.a2 = (1 - al) / a0; }
  set(rpm, thr, rev, vol = 1) { this.rpm = rpm; this.thr = thr; this.rev = rev ? 1 : 0; this.vol = vol; }
  process(out, n = out.length) {
    if (this.vol <= 0.0005) { out.fill(0, 0, n); return; }
    const sr = this.sr, k = 1 - Math.exp(-n / sr / 0.05);
    this.rpmS += (this.rpm - this.rpmS) * k; this.thrS += (this.thr - this.thrS) * (1 - Math.exp(-n / sr / 0.06));
    const rp = this.rpmS, th = this.thrS, rn = Math.min(1, Math.max(0, (rp - 700) / 5800)), fire = rp / 30; // firing frequency, 4 cylinders
    const shift = 1 + 0.25 * rn, rev = this.rev;
    this.bp(this.f[0], 105 * shift, 2.2); this.bp(this.f[1], 430 * shift, 3.2); this.bp(this.f[2], 1500 + 500 * rn, 4);
    const decay = Math.exp(-1 / (sr * (0.0016 - 0.0008 * th))), inc = fire / sr, load = 0.35 + 0.65 * th;
    const gb = 5.2 * load, gm = 3.2 * load * (0.7 + 0.5 * rn), gr = (rev ? 0.05 : 0.04 + 0.5 * th * th) * 0.9, lpk = 1 - Math.exp(-2 * Math.PI * (260 + 500 * rn + 300 * th) / sr), gi = (0.05 + 0.2 * th) * (0.25 + 0.75 * rn);
    const [f0, f1, f2] = this.f; let ph = this.phase, ex = this.ex, lp = this.lp, lp2 = this.lp2;
    for (let i = 0; i < n; i++) {
      ph += inc;
      if (ph >= 1 + this.jit) {
        ph -= 1 + this.jit; this.jit = (this.rnd() - 0.5) * 0.14; // timing jitter, up to 7 % of a period
        let a = (0.78 + 0.44 * this.rnd()) * this.cg[this.cyl = (this.cyl + 1) & 3];
        if (th < 0.15) { if (this.rnd() < 0.05 + 0.25 * (1 - rn) * (th < 0.02 ? 1 : 0.2)) a *= 0.25; else if (rn > 0.35 && this.rnd() < 0.05) a *= 2.1; } // misfires at idle, pops on lift-off
        ex += a;
      }
      ex *= decay;
      const nz = this.rnd() * 2 - 1, x = ex * (0.55 + 0.45 * nz * (0.3 + th));
      let y = 0, v;
      v = f0.b0 * x + f0.b2 * f0.x2 - f0.a1 * f0.y1 - f0.a2 * f0.y2; f0.x2 = f0.x1; f0.x1 = x; f0.y2 = f0.y1; f0.y1 = v; y += v * gb;
      v = f1.b0 * x + f1.b2 * f1.x2 - f1.a1 * f1.y1 - f1.a2 * f1.y2; f1.x2 = f1.x1; f1.x1 = x; f1.y2 = f1.y1; f1.y1 = v; y += v * gm;
      v = f2.b0 * x + f2.b2 * f2.x2 - f2.a1 * f2.y1 - f2.a2 * f2.y2; f2.x2 = f2.x1; f2.x1 = x; f2.y2 = f2.y1; f2.y1 = v; y += v * gr * 6;
      lp += (nz * (0.4 + 0.6 * Math.min(1, ex)) - lp) * lpk; lp2 += (lp - lp2) * lpk; y += lp2 * gi * 6;
      const s = Math.tanh(y * 0.9) * this.vol; out[i] = s;
    }
    this.phase = ph; this.ex = ex; this.lp = lp; this.lp2 = lp2;
  }
}
if (typeof AudioWorkletProcessor !== 'undefined') {
  class EngineProcessor extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [['rpm', 800, 0, 9000], ['thr', 0, 0, 1], ['rev', 0, 0, 1], ['vol', 0, 0, 1]].map(([name, defaultValue, minValue, maxValue]) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' }));
    }
    constructor() { super(); this.d = new EngineDSP(sampleRate); }
    process(_in, outs, p) {
      const o = outs[0][0]; this.d.set(p.rpm[0], p.thr[0], p.rev[0] > 0.5, p.vol[0]); this.d.process(o, o.length); return true;
    }
  }
  registerProcessor('outside-engine', EngineProcessor);
}
