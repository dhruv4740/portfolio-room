// ============================================================================
// perfGovernor.js — adaptive performance governor for the desktop workspace
// scene. Integrated-GPU laptops are the primary target, not an edge case.
//
// Owns three things:
//   1. Render-on-demand scheduling (a dirty flag + a 30Hz frame-budget floor).
//   2. An adaptive pixel-ratio ladder driven by a rolling MEDIAN of measured
//      per-frame render cost, with hysteresis + a cooldown so it cannot
//      oscillate, and re-evaluated continuously for the life of the session
//      (a machine that starts fine and thermal-throttles a minute in must
//      still be caught — the tier is not a one-shot startup latch).
//   3. A startup quality tier derived from cheap, static signals (renderer
//      string, core count, device memory, save-data, coarse pointer), used
//      only to pick a conservative starting pixel ratio and whether shadows
//      exist at all on the lowest tier.
//
// Explicitly OUT of scope here, per the concurrent lighting pass owning
// WorkspaceStage.jsx's renderer-config block: toneMapping, exposure, scene
// background/fog, lights, materials, and shadow *quality*. The only runtime
// levers this module pulls on the renderer are `setPixelRatio` and, on the
// lowest tier only, `shadowMap.enabled` (a wholesale on/off, not a retune).
//
// Debug / forcing hook — pin a tier for testing on a real machine:
//   ?perfTier=high|mid|low in the URL pins a level for the session (Auto off); the settings
//   panel (src/v3/ui/GraphicsSettings.jsx) stores Quality and FPS cap in localStorage.
// ============================================================================

// Frame pacing counts display vsyncs instead of comparing timestamps. A time floor ("at least
// 15.7 ms since the last render") alternates between 1 and 2 vsyncs whenever the callback
// timestamps jitter, or on any display that is not 60/120 Hz (144 Hz renders every 3rd vsync =
// 48 fps). While anything moves we render every vsync up to ~58 Hz worth, i.e. every
// floor(refresh/58) vsyncs: 60 Hz -> 1, 90 Hz -> 1, 120/144/165 Hz -> 2 (60/72/82 fps).
// After IDLE_MS with no input and no motion the interval doubles (30 Hz on a 60 Hz display);
// any input restores it on the next tick.
const IDLE_MS = 500;
const PR_FLOOR = 0.8;

const WINDOW = 40;        // rolling sample window, in *rendered* frames (idle frames are never counted)
const COOLDOWN_MS = 2000; // minimum time between steps
const STEP = 0.15;

const OVERRIDE_KEY = 'v3:perf-tier';   // legacy pin: high | mid | low
export const QUALITY_KEY = 'v3:quality'; // auto | high | medium | low
export const FPS_CAP_KEY = 'v3:fps-cap'; // auto | 60 | 30

// Quality levels, best first. `prCeil` caps the pixel ratio; `fx` are the non-pixel features, all of which
// are cheap to flip at runtime (env is the one exception: it recompiles shaders).
// Ordered by measured cost against visual contribution (see docs/GRAPHICS.md).
export const LEVELS = ['high', 'medium', 'low'];
export const LEVEL_DEFS = {
  high:   { prCeil: 1.25, fx: { contacts: true,  steam: true,  atmos: true,  env: true  } },
  medium: { prCeil: 1.1,  fx: { contacts: true,  steam: false, atmos: true,  env: true  } },
  low:    { prCeil: 0.85, fx: { contacts: false, steam: false, atmos: false, env: false } },
};
const TIER_TO_LEVEL = { high: 'high', mid: 'medium', medium: 'medium', low: 'low' };
const LEVEL_TO_TIER = { high: 'high', medium: 'mid', low: 'low' };

const UP_HOLD_MS = 5000;     // under budget this long before a step up
const DOWN_HOLD_MS = 2000;   // over budget this long before a step down
const UP_FRACTION = 0.6;     // "well under budget": average below this share of the budget
const RECENT_MS = 30000;     // a step down this soon after a step up doubles the next up hold
const MAX_UP_HOLD_MS = 60000;

function readStore(key) { try { return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null; } catch { return null; } }
function writeStore(key, value) { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* private mode */ } }

/** Saved choices. ?perfTier=low|mid|high wins for the session and is never written back. */
export function readSettings() {
  let quality = null;
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('perfTier') : null;
    if (TIER_TO_LEVEL[q]) quality = TIER_TO_LEVEL[q];
  } catch { /* ignore */ }
  if (!quality) {
    const v = readStore(QUALITY_KEY);
    if (v === 'auto' || LEVELS.includes(v)) quality = v;
  }
  if (!quality) { const v = readStore(OVERRIDE_KEY); if (TIER_TO_LEVEL[v]) quality = TIER_TO_LEVEL[v]; }
  const cap = readStore(FPS_CAP_KEY);
  return { quality: quality || 'auto', fpsCap: cap === '60' || cap === '30' ? cap : 'auto' };
}

/**
 * Cheap startup signals -> a starting level for Auto. Renderer string is weighted far above core
 * count: a 12-thread mobile CPU with a modest integrated GPU is exactly what core-count-only
 * heuristics get wrong. Integrated GPUs start Medium, software renderers Low.
 */
function guessLevel(renderer) {
  let rendererString = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    rendererString = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : (gl.getParameter(gl.RENDERER) || '');
  } catch { /* ignore */ }
  const r = String(rendererString).toLowerCase();

  // Software rasterizers normally go to /work before the scene mounts; stay conservative if one slips through.
  if (/swiftshader|llvmpipe|software|basic render/.test(r)) return 'low';

  const isIntegrated = /(intel|iris|uhd graphics|vega|radeon\s*\(tm\)\s*graphics|radeon\s+graphics|apple m\d|apple gpu|mali|adreno|powervr)/.test(r);
  const isDiscrete = /(geforce|rtx|gtx|quadro|radeon\s+rx|radeon\s+pro|firepro)/.test(r);

  const mem = typeof navigator !== 'undefined' && 'deviceMemory' in navigator ? navigator.deviceMemory : null;
  const conn = typeof navigator !== 'undefined' ? navigator.connection : null;
  const saveData = !!(conn && (conn.saveData || /^(slow-)?2g$/.test(conn.effectiveType || '')));
  const coarse = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const small = typeof screen !== 'undefined' && Math.min(screen.width || 9999, screen.height || 9999) < 700;

  if (isDiscrete && !saveData) return small ? 'medium' : 'high';
  if (isIntegrated) return (mem !== null && mem <= 4) || saveData ? 'low' : 'medium';
  if (saveData || coarse || (mem !== null && mem <= 4)) return 'low';
  if (!rendererString || small) return 'medium'; // unknown string: stay conservative, not optimistic
  return cores >= 8 ? 'high' : 'medium';
}

/**
 * @param {THREE.WebGLRenderer} renderer
 * @returns governor handle — see method docs inline.
 */
export function createPerfGovernor(renderer) {
  const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
  const settings = readSettings();
  let quality = settings.quality;      // what the visitor chose: auto | high | medium | low
  let fpsCap = settings.fpsCap;        // auto | 60 | 30
  const autoStart = quality === 'auto' ? guessLevel(renderer) : null;
  let level = quality === 'auto' ? autoStart : quality;
  const tier = LEVEL_TO_TIER[level];   // the level the scene was built at (creation-time sizes only read this)
  const ceilOf = (l) => Math.max(PR_FLOOR, Math.min(dpr, LEVEL_DEFS[l].prCeil));
  let pixelRatio = ceilOf(level);
  renderer.setPixelRatio(pixelRatio);

  let pinned = false;
  let dirty = true;
  let lastRenderAt = -Infinity; // never throttle the very first frame
  let lastActivity = -Infinity;
  let motionProbe = null;
  let busyProbe = null;
  let motionAt = -Infinity;
  let renderCount = 0;
  let lastTick = null;
  const dts = [];
  let vsyncMs = 1000 / 60;
  const touch = () => { lastActivity = performance.now(); };
  const inputEvents = ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'wheel', 'touchstart', 'touchmove'];
  if (typeof window !== 'undefined') for (const e of inputEvents) window.addEventListener(e, touch, { capture: true, passive: true });
  function trackVsync(now) {
    if (lastTick !== null) {
      const dt = now - lastTick;
      if (dt > 3 && dt < 40) { dts.push(dt); if (dts.length > 40) dts.shift(); }
    }
    lastTick = now;
    if (dts.length >= 10) vsyncMs = [...dts].sort((a, b) => a - b)[dts.length >> 2];
  }

  // Vsyncs to wait between renders. Auto renders every vsync (display rate); 60 and 30 skip vsyncs so
  // 120/144 Hz panels still land near the cap (floor(refresh / (cap - 2))).
  const baseInterval = () => {
    const target = fpsCap === '30' ? 28 : fpsCap === '60' ? 58 : Infinity;
    return Math.max(1, Math.floor(1000 / vsyncMs / target));
  };

  const samples = [];
  let debugBudget = null, debugPad = 0;
  const budgetMs = () => (debugBudget ?? (fpsCap === '30' ? 1000 / 30 : 1000 / 60));
  let overSince = null, underSince = null, lastSampleAt = 0;
  let lastStepAt = 0, lastUpAt = -Infinity, upHold = UP_HOLD_MS;
  const listeners = new Set();
  const changes = []; // { t, quality, level, pixelRatio, reason } for the settings panel and for tests
  let lastStats = { tier, pixelRatio, medianMs: null };
  const state = () => ({ quality, level, auto: quality === 'auto', fpsCap, pixelRatio, budgetMs: +budgetMs().toFixed(1), avgMs: lastStats.medianMs, upHoldMs: upHold });
  const note = (reason) => {
    changes.push({ t: Math.round(performance.now()), quality, level, pixelRatio: +pixelRatio.toFixed(2), reason });
    if (changes.length > 40) changes.shift();
    for (const fn of listeners) { try { fn(state(), reason); } catch { /* a listener must not break the loop */ } }
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('v3:graphics'));
  };
  const resetWindow = () => { samples.length = 0; overSince = underSince = null; };

  const api = {
    tier,
    getState: state,
    getChanges: () => changes.slice(),
    levelDef: () => LEVEL_DEFS[level],
    /** fn(state, reason) on every level / pixel-ratio / setting change, and once now. */
    subscribe(fn) { listeners.add(fn); try { fn(state(), 'init'); } catch { /* ignore */ } return () => listeners.delete(fn); },
    /** fn() -> true while a camera flight or held object must not be disturbed by a level change. */
    setBusyProbe(fn) { busyProbe = fn; },

    /** auto | high | medium | low. A fixed level also fixes the pixel ratio and turns the controller off. */
    setQuality(value) {
      if (value !== 'auto' && !LEVELS.includes(value)) return;
      quality = value;
      writeStore(QUALITY_KEY, value);
      writeStore(OVERRIDE_KEY, null);
      level = value === 'auto' ? (autoStart || guessLevel(renderer)) : value;
      pixelRatio = ceilOf(level);
      pinned = false;
      renderer.setPixelRatio(pixelRatio);
      upHold = UP_HOLD_MS; lastStepAt = performance.now(); resetWindow();
      note('setting');
      api.markDirty();
    },
    /** auto | 60 | 30 */
    setFpsCap(value) {
      if (value !== 'auto' && value !== '60' && value !== '30') return;
      fpsCap = value; writeStore(FPS_CAP_KEY, value); resetWindow(); note('fps-cap');
    },
    /** Tests: pretend the frame budget is this many ms (null restores), or add synthetic cost per frame. */
    debugBudget(ms) { debugBudget = ms; resetWindow(); },
    debugCostPad(ms) { debugPad = ms || 0; resetWindow(); },

    // Test-only fixed-resolution measurements must not be silently downscaled.
    pinPixelRatio(value) { pinned = value !== null; if(pinned){pixelRatio=value;renderer.setPixelRatio(value);} samples.length=0; },

    /** Mark the scene dirty. Does not itself schedule a frame — the caller's loop checks isDirty(). */
    markDirty() { dirty = true; },

    /** Whether a frame is pending. False means: stop issuing rAF calls entirely until markDirty() again. */
    isDirty() { return dirty; },

    /**
     * True exactly when the caller should render THIS tick — consumes the
     * dirty flag. False while dirty stays true means "still pending, but
     * throttled to the fps cap" — the caller should requeue, not stop.
     */
    shouldRender(now) {
      if (!dirty) { lastTick = null; return false; }
      trackVsync(now);
      if (motionProbe && motionProbe()) { lastActivity = now; motionAt = now; }
      const base = baseInterval();
      const n = now - lastActivity > IDLE_MS && fpsCap !== '30' ? base * 2 : base; // idle halves the rate, except under the 30 cap
      if (Math.round((now - lastRenderAt) / vsyncMs) < n) return false;
      dirty = false;
      lastRenderAt = now;
      renderCount++;
      return true;
    },

    /** fn() -> true while something other than raw input is moving (tweens, camera, held objects). */
    setMotionProbe(fn) { motionProbe = fn; },
    /** Mark the scene active now (restores full rate on the next tick). */
    touch,
    /** Pacing readout for tests and the HUD. */
    idleForMs() { return performance.now() - lastActivity; },
    getRenderCount() { return renderCount; },
    getPacing() { return { refreshHz: +(1000 / vsyncMs).toFixed(1), vsyncMs: +vsyncMs.toFixed(2), idle: performance.now() - lastActivity > IDLE_MS, base: baseInterval(), sinceMotionMs: Math.round(performance.now() - motionAt) }; },

    /**
     * Feed the measured cost (ms) of the frame just rendered. In Auto, a rolling average over the
     * budget for ~2 s steps down one notch (pixel ratio first, then features); well under budget for
     * ~5 s steps back up, and a step down shortly after a step up lengthens the next hold so it cannot
     * oscillate. Nothing changes during a camera transition.
     */
    recordFrame(cpuMs, now) {
      cpuMs += debugPad;
      if (now - lastSampleAt > 400) resetWindow(); // frames were not continuous (idle): start over
      lastSampleAt = now;
      samples.push(cpuMs);
      if (samples.length > WINDOW) samples.shift();
      if (samples.length < 8) return; // not enough signal yet
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      lastStats = { tier, pixelRatio, medianMs: avg };
      if (pinned || quality !== 'auto') return;
      if (busyProbe && busyProbe()) { resetWindow(); return; }
      const budget = budgetMs();
      if (avg > budget) { overSince ??= now; underSince = null; }
      else if (avg < budget * UP_FRACTION) { underSince ??= now; overSince = null; }
      else { overSince = underSince = null; }
      if (now - lastStepAt < COOLDOWN_MS) return;
      const at = LEVELS.indexOf(level);
      if (overSince !== null && now - overSince >= DOWN_HOLD_MS) {
        let moved = false;
        if (pixelRatio > PR_FLOOR + 1e-3) { pixelRatio = Math.max(PR_FLOOR, +(pixelRatio - STEP).toFixed(3)); moved = true; }
        else if (at < LEVELS.length - 1) { level = LEVELS[at + 1]; pixelRatio = Math.min(pixelRatio, ceilOf(level)); moved = true; }
        if (moved) {
          renderer.setPixelRatio(pixelRatio);
          if (now - lastUpAt < RECENT_MS) upHold = Math.min(MAX_UP_HOLD_MS, upHold * 2);
          lastStepAt = now; resetWindow(); note('down'); api.markDirty();
        } else overSince = null;
      } else if (underSince !== null && now - underSince >= upHold) {
        let moved = false;
        if (at > 0) { level = LEVELS[at - 1]; moved = true; }
        else if (pixelRatio < ceilOf(level) - 1e-3) { pixelRatio = Math.min(ceilOf(level), +(pixelRatio + STEP).toFixed(3)); renderer.setPixelRatio(pixelRatio); moved = true; }
        if (moved) { lastStepAt = now; lastUpAt = now; resetWindow(); note('up'); api.markDirty(); } else underSince = null;
      }
    },

    /** Snapshot for telemetry / debugging: { tier, pixelRatio, medianMs }. */
    getStats() { return lastStats; },

    dispose() { samples.length = 0; listeners.clear(); if (typeof window !== 'undefined') for (const e of inputEvents) window.removeEventListener(e, touch, { capture: true }); },
  };

  // Debug/introspection hook only — not read by any app logic.
  try {
    if (typeof window !== 'undefined') window.__perfGovernor = api;
  } catch { /* ignore */ }

  return api;
}
