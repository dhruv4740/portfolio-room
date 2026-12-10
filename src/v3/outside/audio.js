// Synthesised sound for the outside scene: oscillators and filtered noise only, no files.
// The AudioContext is created by start(), which is called from a user gesture (Step out). nothing exists before that or in the room.
const KEY = 'v3:outside-muted';
const VOL = 0.5;
export const isMuted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

export function createAudio() {
  let ctx = null, master = null, eng = null, squeal = null, nbuf = null, muted = isMuted(), dead = false;
  const dbg = { shutters: 0, engine: 0, squeal: 0, thuds: 0, steps: 0, doors: 0, stepVol: 0, horns: 0, checks: 0, finishes: 0 };
  let lastThud = 0, lastN = -1, lastHorn = 0;
  const g = () => (ctx ? ctx.currentTime : 0);

  function noiseSource(loop) {
    const s = ctx.createBufferSource(); s.buffer = nbuf; s.loop = loop; return s;
  }
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain(); master.gain.value = muted ? 0 : VOL; master.connect(ctx.destination);
    nbuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Engine: two detuned saws and a square an octave down through a low-pass; pitch, cutoff and gain follow speed and throttle.
    const out = ctx.createGain(); out.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; lp.Q.value = 1.2;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; o3.type = 'square';
    const m1 = ctx.createGain(), m2 = ctx.createGain(), m3 = ctx.createGain(); m1.gain.value = 0.5; m2.gain.value = 0.35; m3.gain.value = 0.3;
    o1.connect(m1); o2.connect(m2); o3.connect(m3); m1.connect(lp); m2.connect(lp); m3.connect(lp); lp.connect(out); out.connect(master);
    o1.start(); o2.start(); o3.start();
    eng = { out, lp, o1, o2, o3 };
    // Tyre squeal: looped noise through a narrow band-pass whose centre moves a little with the slide.
    const sg = ctx.createGain(); sg.gain.value = 0;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 9;
    const ns = noiseSource(true); ns.connect(bp); bp.connect(sg); sg.connect(master); ns.start();
    squeal = { sg, bp, ns };
  }
  const burst = (dur, freq, q, gain, type = 'lowpass', sweep = 0) => {
    const t = g(), n = noiseSource(false), f = ctx.createBiquadFilter(), v = ctx.createGain();
    f.type = type; f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, freq * sweep), t + dur); f.Q.value = q;
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(gain, t + 0.004); v.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    n.connect(f); f.connect(v); v.connect(master); n.start(t, Math.random(), dur + 0.05);
  };
  const tone = (f0, f1, dur, gain) => {
    const t = g(), o = ctx.createOscillator(), v = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    v.gain.setValueAtTime(gain, t); v.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(v); v.connect(master); o.start(t); o.stop(t + dur + 0.02);
  };

  return {
    // Must be called from a click or key press. Creates the context the first time and resumes it afterwards.
    start() {
      if (dead) return;
      try { if (!ctx) build(); ctx?.resume?.(); } catch { /* audio not available */ }
    },
    state: () => (ctx ? ctx.state : 'none'),
    setMuted(m) {
      muted = !!m; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* storage blocked */ }
      if (master) { master.gain.cancelScheduledValues(g()); master.gain.setTargetAtTime(muted ? 0 : VOL, g(), 0.02); }
    },
    muted: () => muted,
    // Every frame while driving. sp: speed m/s, top: top speed, throttle 0..1, slip: sideways speed m/s, hb: handbrake, inCar: the player drives (not on foot).
    update({ sp, top, throttle, slip, hb, inCar, live }) {
      if (!ctx || ctx.state !== 'running') return;
      const t = g(), r = Math.min(1, sp / top), on = inCar && live;
      const tgt = on ? 0.05 + 0.1 * throttle + 0.07 * r : 0;
      // Pitch rises with speed through short "gears": it falls back a little at each shift.
      const gear = Math.min(3, Math.floor(r * 4)), gr = r * 4 - gear, rev = 0.18 + 0.82 * (gear === 0 ? Math.min(1, gr * 0.9 + 0.1) : gr), base = 30 + 70 * (0.15 + 0.85 * rev) * (0.6 + 0.4 * (gear + 1) / 4) + 18 * throttle;
      const f = on ? base : 30;
      eng.o1.frequency.setTargetAtTime(f, t, 0.06); eng.o2.frequency.setTargetAtTime(f * 1.007, t, 0.06); eng.o3.frequency.setTargetAtTime(f * 0.5, t, 0.06);
      eng.lp.frequency.setTargetAtTime(260 + 900 * r + 500 * throttle, t, 0.08);
      eng.out.gain.setTargetAtTime(tgt, t, 0.08); dbg.engine = tgt;
      const sq = on && sp > 3 ? Math.min(1, Math.max(0, (Math.abs(slip) - 2.2) / 5) + (hb ? 0.5 : 0)) : 0, sv = sq * 0.11 * Math.min(1, sp / 8);
      squeal.sg.gain.setTargetAtTime(sv, t, 0.05); squeal.bp.frequency.setTargetAtTime(1600 + 700 * Math.min(1, Math.abs(slip) / 8) + 200 * r, t, 0.1); dbg.squeal = sv;
    },
    // Impact thud: speed in m/s along the surface normal.
    thud(speed) {
      if (!ctx || ctx.state !== 'running' || speed < 2) return;
      const now = performance.now(); if (now - lastThud < 140) return; lastThud = now;
      const k = Math.min(1, speed / 16); dbg.thuds++;
      burst(0.28 + 0.2 * k, 500 + 600 * k, 0.7, 0.25 + 0.55 * k, 'lowpass', 0.25); tone(110 + 40 * k, 38, 0.3 + 0.15 * k, 0.3 + 0.5 * k);
    },
    // A light clunk for a knocked prop.
    clunk() { if (!ctx || ctx.state !== 'running') return; dbg.thuds++; burst(0.14, 1400, 2, 0.2, 'bandpass', 0.5); tone(260, 120, 0.12, 0.12); },
    door() {
      if (!ctx || ctx.state !== 'running') return; dbg.doors++;
      burst(0.09, 900, 1.5, 0.28, 'bandpass', 0.6); tone(95, 48, 0.2, 0.4); setTimeout(() => { if (ctx && ctx.state === 'running') burst(0.05, 2400, 3, 0.12, 'bandpass'); }, 70);
    },
    // Camera shutter: two short clicks. Silent when muted.
    shutter() {
      if (!ctx || ctx.state !== 'running' || muted) return; dbg.shutters++;
      burst(0.035, 3200, 1.2, 0.3, 'highpass'); setTimeout(() => { if (ctx && ctx.state === 'running' && !muted) burst(0.06, 1800, 1.5, 0.22, 'bandpass', 0.5); }, 55);
    },
    // A short two-tone car horn (about 0.35 s). Silent when muted, and at most one every 1.2 s.
    horn() {
      if (!ctx || ctx.state !== 'running' || muted) return;
      const now = performance.now(); if (now - lastHorn < 1200) return; lastHorn = now; dbg.horns++;
      const t = g(), v = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500;
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.16, t + 0.02); v.gain.setValueAtTime(0.16, t + 0.3); v.gain.linearRampToValueAtTime(0, t + 0.36);
      for (const f of [420, 530]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + 0.4); }
      lp.connect(v); v.connect(master);
    },
    // A short rising ping when a checkpoint is passed, and a three-note run at the finish. Silent when muted.
    check() {
      if (!ctx || ctx.state !== 'running' || muted) return; dbg.checks++;
      tone(660, 990, 0.14, 0.22); setTimeout(() => { if (ctx && ctx.state === 'running' && !muted) tone(990, 1320, 0.16, 0.18); }, 90);
    },
    finish() {
      if (!ctx || ctx.state !== 'running' || muted) return; dbg.finishes++;
      [523, 659, 784, 1047].forEach((f, n) => setTimeout(() => { if (ctx && ctx.state === 'running' && !muted) tone(f, f * 1.01, 0.28, 0.2); }, n * 110));
    },
    // Called every frame on foot with the actor: a step on each foot contact (twice per clip cycle), quieter when walking.
    foot(actor, moving) {
      if (!ctx || ctx.state !== 'running') return;
      const a = actor?.act?.[actor.clip]; if (!a || !moving || (actor.clip !== 'Walk' && actor.clip !== 'Run')) { lastN = -1; return; }
      const dur = a.getClip().duration, n = Math.floor((a.time / dur) * 2);
      if (lastN !== -1 && n !== lastN) {
        const run = actor.clip === 'Run', v = run ? 0.22 : 0.09; dbg.steps++; dbg.stepVol = v;
        burst(run ? 0.07 : 0.06, 700 + Math.random() * 500, 1.2, v, 'lowpass', 0.4); tone(run ? 120 : 100, 60, 0.06, v * 0.5);
      }
      lastN = n;
    },
    debug() {
      return { state: ctx ? ctx.state : 'none', created: !!ctx, master: master ? master.gain.value : -1, muted, ...dbg };
    },
    dispose() {
      dead = true; const c = ctx; ctx = null;
      if (!c) return;
      try { eng.o1.stop(); eng.o2.stop(); eng.o3.stop(); squeal.ns.stop(); } catch { /* already stopped */ }
      try { master.disconnect(); } catch { /* ignore */ }
      c.close?.().catch(() => {});
    },
  };
}
