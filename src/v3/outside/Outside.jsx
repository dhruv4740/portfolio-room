// "Step outside": a night street below the window with a small car to drive.
// This whole folder is a lazy chunk (Scan.jsx imports it with React.lazy), so the room's startup is unchanged.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createOutside } from './outsideScene.js';
import { experience, projects, projectSlugs } from '../content/index.js';

const TOUCH = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer:coarse)').matches;
const levelNow = () => window.__perfGovernor?.getState?.().level || 'medium';

function useSigns() {
  return useMemo(() => {
    const byId = Object.fromEntries(projects.map((p) => [p.id, p]));
    const one = (id, i) => ({ slug: projectSlugs[id], title: byId[id].name, line: byId[id].summary || byId[id].tagline, level: i < 3 ? 'FEATURED' : 'ALSO BUILT' });
    const blink = { slug: projectSlugs.blink, title: 'Blink.new growth tools', line: experience[0].detail, level: 'FEATURED' };
    return [blink, one('focuslock', 1), one('expense', 2), one('darksentinel', 3), one('basket', 4)];
  }, []);
}

export default function Outside({ onExit }) {
  const signs = useSigns();
  const canvas = useRef(null), api = useRef(null);
  const [mode, setMode] = useState('walk');
  const [near, setNear] = useState(null);
  const [level, setLevel] = useState(levelNow);
  const touch = useMemo(TOUCH, []);

  useEffect(() => {
    const sync = () => setLevel(levelNow());
    window.addEventListener('v3:graphics', sync);
    return () => window.removeEventListener('v3:graphics', sync);
  }, []);

  // One scene per quality level, so Low really has fewer lamps and lights.
  useEffect(() => {
    const scene = createOutside({ canvas: canvas.current, level, signs, onNear: setNear, onMode: setMode });
    api.current = scene; window.__outside = scene;
    return () => { scene.dispose(); if (window.__outside === scene) window.__outside = null; api.current = null; };
  }, [level, signs]);

  const drive = useCallback(() => { api.current?.drive(); }, []);

  useEffect(() => {
    document.body.dataset.outside = '1';
    const KEYS = { ArrowUp: 'go', w: 'go', W: 'go', ArrowDown: 'brake', s: 'brake', S: 'brake', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
    const typing = (t) => t instanceof Element && t.closest('input,textarea,select,[contenteditable]');
    const down = (e) => {
      if (typing(e.target)) return;
      if (e.key === 'Escape') {
        if (document.querySelector('.gfx-panel')) return; // the graphics panel closes itself first
        e.preventDefault(); e.stopImmediatePropagation(); onExit(); return;
      }
      const k = KEYS[e.key];
      if (k) { e.preventDefault(); e.stopImmediatePropagation(); if (api.current) api.current.input[k] = 1; return; }
      if (e.key === 'e' || e.key === 'E' || (e.key === 'Enter' && !(e.target instanceof Element && e.target.closest('button,a')))) {
        e.preventDefault(); e.stopImmediatePropagation(); drive();
      }
    };
    const up = (e) => { const k = KEYS[e.key]; if (k && api.current) api.current.input[k] = 0; };
    const blur = () => { if (api.current) Object.keys(api.current.input).forEach((k) => { api.current.input[k] = 0; }); };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true); window.addEventListener('blur', blur);
    return () => { delete document.body.dataset.outside; window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', blur); };
  }, [onExit, drive]);

  const hold = (k) => ({
    onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); if (api.current) api.current.input[k] = 1; },
    onPointerUp: () => { if (api.current) api.current.input[k] = 0; },
    onPointerCancel: () => { if (api.current) api.current.input[k] = 0; },
    onContextMenu: (e) => e.preventDefault(),
  });

  return (
    <div className="outside-root" data-testid="outside" data-mode={mode} data-level={level}>
      <canvas key={level} ref={canvas} className="outside-canvas" aria-label="A night street with a parked car" />
      <button type="button" className="btn btn-secondary outside-back" data-testid="outside-back" onClick={onExit}>Back inside</button>
      {mode === 'walk' && (
        <div className="outside-drive">
          <p>Your car is parked at the kerb.</p>
          <button type="button" className="btn btn-primary" data-testid="outside-drive" onClick={drive}>Drive</button>
        </div>
      )}
      {mode === 'drive' && !touch && <p className="outside-hint">Arrow keys or WASD to drive</p>}
      {mode === 'drive' && touch && (
        <div className="outside-pad" data-testid="outside-pad">
          <div className="outside-pad-l"><button type="button" className="btn btn-secondary btn-icon" aria-label="Steer left" {...hold('left')}>&lt;</button><button type="button" className="btn btn-secondary btn-icon" aria-label="Steer right" {...hold('right')}>&gt;</button></div>
          <div className="outside-pad-r"><button type="button" className="btn btn-primary" aria-label="Go" {...hold('go')}>Go</button><button type="button" className="btn btn-secondary" aria-label="Brake" {...hold('brake')}>Brake</button></div>
        </div>
      )}
      {near && (
        <aside className="outside-card" data-testid="outside-card" aria-live="polite">
          <p className="outside-card-kicker">{near.level}</p>
          <h2>{near.title}</h2>
          <p className="outside-card-line">{near.line}</p>
          <a className="btn btn-primary" href={`/projects/${near.slug}/`} target="_blank" rel="noreferrer">Open</a>
        </aside>
      )}
      <style>{CSS}</style>
    </div>
  );
}

const CSS = `
body[data-outside] .escape-link { display:none !important; }
.outside-root { position:fixed; inset:0; z-index:calc(var(--z-panel) + 3); background:#000; color:var(--bone,#e8dcc0); font-family:var(--font-display, system-ui, sans-serif); touch-action:none; user-select:none; -webkit-user-select:none; }
.outside-canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
.outside-back { position:absolute; top:12px; left:12px; }
.outside-drive { position:absolute; left:50%; bottom:max(28px, env(safe-area-inset-bottom)); transform:translateX(-50%); display:grid; gap:10px; justify-items:center; text-align:center; font-size:13px; }
.outside-drive p { margin:0; padding:8px 16px; border-radius:999px; background:rgba(13,16,17,.7); }
.outside-hint { position:absolute; left:50%; top:20px; transform:translateX(-50%); margin:0; padding:8px 16px; border-radius:999px; font-size:14px; background:rgba(13,16,17,.6); white-space:nowrap; }
.outside-pad .btn { min-width:var(--btn-h); touch-action:none; }
.outside-pad .btn:not(.btn-icon) { min-width:88px; }
.outside-pad-l { position:absolute; left:14px; bottom:130px; display:flex; gap:12px; }
.outside-pad-r { position:absolute; right:14px; bottom:130px; display:grid; gap:12px; }
.outside-card { position:absolute; left:50%; bottom:24px; transform:translateX(-50%); width:min(380px, calc(100% - 32px)); padding:14px 16px; background:rgba(13,16,17,.9); border:1px solid #555b59; border-radius:20px; }
.outside-card h2 { margin:2px 0 6px; font:600 17px/1.25 system-ui, sans-serif; }
.outside-card-kicker { margin:0; font-size:12px; color:#ffb067; }
.outside-card-line { margin:0 0 10px; font:400 13px/1.4 system-ui, sans-serif; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
@media (max-width:640px) { .outside-back { top:10px; left:10px; } .outside-card { bottom:auto; top:64px; } }
@media (prefers-reduced-motion: no-preference) {
  .outside-root { animation:outside-in .28s ease-out both; }
  .outside-canvas { animation:outside-reveal .9s ease-out both; }
}
@keyframes outside-in { from { opacity:0; } to { opacity:1; } }
@keyframes outside-reveal { 0%,30% { opacity:0; } 100% { opacity:1; } }
`;
