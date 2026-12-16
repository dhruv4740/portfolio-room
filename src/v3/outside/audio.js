// Synthesised sound for the outside scene: a procedural engine (engine-worklet.js), oscillators and filtered noise only, no files.
// The AudioContext is created by start(), which is called from a user gesture (Step out). nothing exists before that or in the room.
import { createGearbox } from './gearbox.js';
const KEY = 'v3:outside-muted';
const VOL = 0.5;
export const isMuted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

export function createAudio() {
  let ctx = null, master = null, eng = null, squeal = null, nbuf = null, muted = isMuted(), dead = false;
  const dbg = { engine: 0, engineKind: 'none', rpm: 800, gear: 1, squeal: 0, thuds: 0, steps: 0, doors: 0, stepVol: 0, horns: 0, checks: 0, finishes: 0 };
  let lastThud = 0, lastN = -1, lastHorn = 0, lastUp = performance.now(); const gear = createGearbox();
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
    // Engine: a firing-pulse model (engine-worklet.js, loaded through a Vite-hashed URL) in an AudioWorklet; rpm comes from a gearbox. A ScriptProcessor runs the same code if the worklet cannot load.
    const out = ctx.createGain(); out.gain.value = 0; out.connect(master); eng = { out, node: null, dsp: null, sp: null, p: { rpm: 800, thr: 0, rev: 0, vol: 0 } };
    const url = new URL('./engine-worklet.js', import.meta.url).href, c0 = ctx;
    (async () => {
      try {
        await c0.audioWorklet.addModule(url); if (ctx !== c0) return;
        const n = new AudioWorkletNode(c0, 'outside-engine', { numberOfInputs: 0, outputChannelCount: [1] }); n.connect(out); eng.node = n; dbg.engineKind = 'worklet';
      } catch {
        try {
          const m = await import(/* @vite-ignore */ url); if (ctx !== c0) return;
          const dsp = new m.EngineDSP(c0.sampleRate), sp = c0.createScriptProcessor(1024, 0, 1);
          sp.onaudioprocess = (e) => { dsp.set(eng.p.rpm, eng.p.thr, eng.p.rev > 0.5, eng.p.vol); dsp.process(e.outputBuffer.getChannelData(0)); };
          sp.connect(out); eng.sp = sp; eng.dsp = dsp; dbg.engineKind = 'scriptprocessor';
        } catch { dbg.engineKind = 'none'; }
      }
    })();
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
    update({ sp, top, throttle, slip, hb, inCar, live, rev }) {
      if (!ctx || ctx.state !== 'running') return;
      const t = g(), now = performance.now(), dt = Math.min(0.1, Math.max(0.001, (now - lastUp) / 1000)); lastUp = now;
      const r = Math.min(1, sp / top), on = inCar && live;
      const tgt = on ? 0.05 + 0.1 * throttle + 0.07 * r : 0;
      const gs = gear.step(dt, on ? sp : 0, on ? throttle : 0, !!rev), P = eng.p; P.rpm = gs.rpm; P.thr = gs.thr; P.rev = rev ? 1 : 0; P.vol = on ? 1 : 0; dbg.rpm = gs.rpm; dbg.gear = gs.gear;
      if (eng.node) { const q = eng.node.parameters; q.get('rpm').value = P.rpm; q.get('thr').value = P.thr; q.get('rev').value = P.rev; q.get('vol').value = P.vol; }
      eng.out.gain.setTargetAtTime(on ? 2 * (0.28 + 0.1 * throttle + 0.08 * r) : 0, t, 0.08); dbg.engine = tgt;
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
    // A short thunk (low body knock plus a muffled slap) and, 70 ms later, the latch click.
    door() {
      if (!ctx || ctx.state !== 'running') return; dbg.doors++;
      burst(0.11, 380, 0.8, 0.3, 'lowpass', 0.5); tone(120, 52, 0.16, 0.45); burst(0.05, 1800, 1.2, 0.08, 'bandpass', 0.7);
      setTimeout(() => { if (ctx && ctx.state === 'running') { burst(0.012, 3200, 4, 0.18, 'highpass'); tone(1900, 1300, 0.02, 0.08); } }, 70);
    },
    // A car horn (about 0.4 s): two detuned square tones near 400 and 500 Hz through a band-pass. Silent when muted, and at most one every 1.2 s.
    horn() {
      if (!ctx || ctx.state !== 'running' || muted) return;
      const now = performance.now(); if (now - lastHorn < 1200) return; lastHorn = now; dbg.horns++;
      const t = g(), v = ctx.createGain(), bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 780; bp.Q.value = 0.8; lp.type = 'lowpass'; lp.frequency.value = 2400;
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.5, t + 0.015); v.gain.setValueAtTime(0.5, t + 0.34); v.gain.linearRampToValueAtTime(0, t + 0.4);
      for (const f of [398, 403, 497, 503]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; const m = ctx.createGain(); m.gain.value = 0.25; o.connect(m); m.connect(bp); o.start(t); o.stop(t + 0.45); }
      bp.connect(lp); lp.connect(v); v.connect(master);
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
      try { eng.node?.disconnect(); if (eng.sp) eng.sp.onaudioprocess = null; eng.sp?.disconnect(); squeal.ns.stop(); } catch { /* already stopped */ }
      try { master.disconnect(); } catch { /* ignore */ }
      c.close?.().catch(() => {});
    },
  };
}
