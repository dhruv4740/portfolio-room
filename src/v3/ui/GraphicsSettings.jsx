// Gear button (top-right of the room) and a compact Quality / FPS panel. The perf governor owns the
// state (src/v3/desktop/perfGovernor.js, exposed as window.__perfGovernor); this only reads and sets it.
import { useCallback, useEffect, useRef, useState } from 'react';

const FPS_KEY = 'v3:fps-hud';
const QUALITY = [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']];
const CAPS = [['auto', 'Auto'], ['60', '60'], ['30', '30']];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function readState() {
  const g = typeof window !== 'undefined' ? window.__perfGovernor : null;
  return g ? g.getState() : null;
}

export default function GraphicsSettings({ hidden = false }) {
  const [open, setOpen] = useState(false);
  const [st, setSt] = useState(readState);
  const [showFps, setShowFps] = useState(() => { try { return localStorage.getItem(FPS_KEY) === '1'; } catch { return false; } });
  const gear = useRef(null);
  const panel = useRef(null);

  // The governor is created with the 3D stage, which can mount after this does.
  useEffect(() => {
    const sync = () => setSt(readState());
    const onFps = (e) => setShowFps(!!e.detail);
    window.addEventListener('v3:graphics', sync);
    window.addEventListener('v3:fps-hud', onFps);
    const wait = setInterval(() => { if (window.__perfGovernor) { sync(); clearInterval(wait); } }, 400);
    sync();
    return () => { window.removeEventListener('v3:graphics', sync); window.removeEventListener('v3:fps-hud', onFps); clearInterval(wait); };
  }, []);

  const close = useCallback(() => { setOpen(false); gear.current?.focus(); }, []);

  useEffect(() => {
    if (!open) return undefined;
    // Escape closes the panel only; the room underneath keeps its state (same pattern as the About panel).
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopImmediatePropagation(); close();
    };
    const onDown = (e) => { if (!panel.current?.contains(e.target) && !gear.current?.contains(e.target)) setOpen(false); };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown, true);
    setTimeout(() => panel.current?.querySelector('button[aria-pressed="true"]')?.focus(), 0);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', onDown, true); };
  }, [open, close]);

  useEffect(() => { if (hidden) setOpen(false); }, [hidden]);
  if (hidden) return null;

  const gov = window.__perfGovernor;
  const setQuality = (v) => { gov?.setQuality(v); setSt(readState()); };
  const setCap = (v) => { gov?.setFpsCap(v); setSt(readState()); };
  const toggleFps = () => {
    const next = !showFps;
    try { next ? localStorage.setItem(FPS_KEY, '1') : localStorage.removeItem(FPS_KEY); } catch { /* ignore */ }
    setShowFps(next);
    window.dispatchEvent(new CustomEvent('v3:fps-hud', { detail: next }));
  };
  const quality = st?.quality ?? 'auto';
  const status = quality === 'auto' ? `Auto · ${cap(st?.level ?? 'medium')}` : cap(quality);

  return (
    <div className="gfx-root">
      <button ref={gear} type="button" className="gfx-gear" aria-label="Graphics settings" aria-haspopup="dialog" aria-expanded={open}
        data-testid="gfx-gear" onClick={() => setOpen((v) => !v)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
        </svg>
      </button>
      {open && (
        <div ref={panel} className="gfx-panel" role="dialog" aria-label="Graphics settings" data-testid="gfx-panel">
          <p className="gfx-title mono">GRAPHICS</p>
          <div className="gfx-row">
            <p className="gfx-label mono" id="gfx-q">QUALITY <span data-testid="gfx-status">{status}</span></p>
            <div className="gfx-seg" role="group" aria-labelledby="gfx-q">
              {QUALITY.map(([v, label]) => (
                <button key={v} type="button" className="mono" aria-pressed={quality === v} onClick={() => setQuality(v)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="gfx-row">
            <p className="gfx-label mono" id="gfx-f">FPS CAP</p>
            <div className="gfx-seg" role="group" aria-labelledby="gfx-f">
              {CAPS.map(([v, label]) => (
                <button key={v} type="button" className="mono" aria-pressed={(st?.fpsCap ?? 'auto') === v} onClick={() => setCap(v)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="gfx-row gfx-row-inline">
            <p className="gfx-label mono">SHOW FPS</p>
            <button type="button" className="gfx-switch mono" role="switch" aria-checked={showFps} onClick={toggleFps}>{showFps ? 'On' : 'Off'}</button>
          </div>
        </div>
      )}
      <style>{css}</style>
    </div>
  );
}

const css = `
.gfx-root { position:fixed; top:12px; right:12px; z-index:calc(var(--z-panel) + 6); font-family:var(--font-mono); }
.gfx-gear { width:38px; height:38px; display:grid; place-items:center; color:#b7b9b2; background:rgba(13,16,17,.72); border:1px solid #3a3f3d; border-radius:6px; cursor:pointer; backdrop-filter:blur(6px); }
.gfx-gear:hover, .gfx-gear[aria-expanded="true"] { color:var(--bone); border-color:var(--signal); }
.gfx-gear:focus-visible, .gfx-panel button:focus-visible { outline:2px solid var(--signal); outline-offset:2px; }
.gfx-panel { position:absolute; top:46px; right:0; width:min(264px, calc(100vw - 24px)); padding:14px 14px 12px; border:1px solid #555b59; border-left:2px solid var(--signal); background:rgba(13,16,17,.92); color:var(--bone); backdrop-filter:blur(8px); }
.gfx-title { margin:0 0 10px; color:#b7b9b2; font-size:11px; letter-spacing:.18em; }
.gfx-row { margin-top:10px; }
.gfx-label { margin:0 0 6px; display:flex; justify-content:space-between; gap:8px; color:#9ea39f; font-size:10px; letter-spacing:.14em; text-transform:uppercase; }
.gfx-label span { color:var(--bone); }
.gfx-seg { display:flex; gap:4px; }
.gfx-seg button, .gfx-switch { flex:1; min-height:32px; padding:0 6px; color:#b7b9b2; background:transparent; border:1px solid #3a3f3d; font-size:11px; letter-spacing:.08em; text-transform:uppercase; cursor:pointer; }
.gfx-seg button:hover, .gfx-switch:hover { color:var(--bone); border-color:#6b706e; }
.gfx-seg button[aria-pressed="true"], .gfx-switch[aria-checked="true"] { color:#0A0A0B; background:var(--bone); border-color:var(--bone); }
.gfx-row-inline { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.gfx-row-inline .gfx-label { margin:0; }
.gfx-row-inline .gfx-switch { flex:0 0 64px; }
@media (max-width:640px) { .gfx-root { top:10px; right:10px; } }
@media (prefers-reduced-motion: no-preference) { .gfx-panel { animation:launchpad-in .25s var(--ease) both; } }
`;
