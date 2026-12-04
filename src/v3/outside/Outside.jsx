// "Step outside": a night city below the window with a small car to drive.
// This whole folder is a lazy chunk (Scan.jsx imports it with React.lazy), so the room's startup is unchanged.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createOutside } from './outsideScene.js';
import { drawMini, drawFull, mapToWorld, mapTransform } from './minimap.js';
import { DISTRICTS, XE, ZE } from './city.js';
import { experience, projects, projectSlugs } from '../content/index.js';

const TOUCH = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer:coarse)').matches;
const PREVIEWS = ['focuslock', 'expense', 'darksentinel'];
const introSeen = () => { try { return sessionStorage.getItem('v3:outside-intro') === '1'; } catch { return false; } };
const levelNow = () => window.__perfGovernor?.getState?.().level || 'medium';

function useSigns() {
  return useMemo(() => {
    const byId = Object.fromEntries(projects.map((p) => [p.id, p]));
    const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
    const one = (id, i) => { const p = byId[id], l = p.links || {}; return { id, slug: projectSlugs[id], title: p.name, line: p.summary || p.tagline, level: i < 3 ? 'FEATURED' : 'ALSO BUILT', facts: list(p.caseStudy?.result).slice(0, 3), image: PREVIEWS.includes(id) ? `/previews/${id}.jpg` : '', links: [l.live && l.live.startsWith('http') ? [l.live, 'Live demo'] : null, l.github ? [l.github, 'GitHub'] : null, l.demo ? [l.demo, 'Demo video'] : null].filter(Boolean) }; };
    const blink = { id: 'blink', slug: projectSlugs.blink, title: 'Blink.new growth tools', line: experience[0].detail, level: 'FEATURED', facts: list(experience[0].caseStudy?.summary).slice(0, 3), image: '', links: [] };
    return [blink, one('focuslock', 1), one('expense', 2), one('darksentinel', 3), one('basket', 4)];
  }, []);
}

const turnText = (t) => (t.type === 'arrive' ? (t.dist < 10 ? 'Arrive now' : `Arrive in ${t.dist} m`) : `Turn ${t.type} ${t.dist < 10 ? 'now' : `in ${t.dist} m`}`);
function TurnIcon({ type }) {
  const d = type === 'left' ? 'M16 20V10H7M11 5L6 10l5 5' : type === 'right' ? 'M8 20V10h9M13 5l5 5-5 5' : 'M12 21V6M6 11l6-6 6 6';
  return <svg className="outside-turn-i" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export default function Outside({ onExit }) {
  const signs = useSigns();
  const canvas = useRef(null), api = useRef(null);
  const [mode, setMode] = useState('walk');
  const [near, setNear] = useState(null);
  const [level, setLevel] = useState(levelNow);
  const touch = useMemo(TOUCH, []);
  const [speed, setSpeed] = useState(0);
  const [route, setRoute] = useState(null);
  const [toast, setToast] = useState(null);
  const [hint, setHint] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [keysHint, setKeysHint] = useState(true);
  const [intro, setIntro] = useState(() => !introSeen());
  const [panel, setPanel] = useState(null);
  const [found, setFound] = useState(0);
  const foundSet = useRef(new Set()), nearRef = useRef(null), introRef = useRef(false), panelRef = useRef(null);
  const mini = useRef(null), full = useRef(null), firstDest = useRef(null);
  const modeRef = useRef(mode), mapRef = useRef(false), toastT = useRef(0), hintShown = useRef(false);
  modeRef.current = mode; mapRef.current = mapOpen; introRef.current = intro; panelRef.current = panel; nearRef.current = near;

  const showToast = useCallback((text) => {
    clearTimeout(toastT.current); setToast({ text, id: Date.now() });
    toastT.current = setTimeout(() => setToast(null), 2500);
  }, []);

  useEffect(() => {
    const sync = () => setLevel(levelNow());
    window.addEventListener('v3:graphics', sync);
    return () => window.removeEventListener('v3:graphics', sync);
  }, []);

  // The first time a district is reached it counts as found.
  const onNear = useCallback((s) => {
    setNear(s);
    if (!s || foundSet.current.has(s.slug)) return;
    foundSet.current.add(s.slug); setFound(foundSet.current.size);
    showToast(foundSet.current.size >= DISTRICTS.length ? 'All found. Open the map to see them again.' : `Found ${s.title}`);
  }, [showToast]);

  // One scene per quality level, so Low really has fewer lamps and lights.
  useEffect(() => {
    const scene = createOutside({ canvas: canvas.current, level, signs, onNear: onNear, onMode: setMode, onSpeed: setSpeed, onRoute: setRoute });
    api.current = scene; window.__outside = scene;
    return () => { scene.dispose(); if (window.__outside === scene) window.__outside = null; api.current = null; };
  }, [level, signs, showToast, onNear]);

  useEffect(() => { api.current?.setPaused(mapOpen || !!panel || intro); }, [mapOpen, panel, intro, level]);
  useEffect(() => { if (mapOpen) firstDest.current?.focus(); }, [mapOpen]);
  useEffect(() => () => clearTimeout(toastT.current), []);

  useEffect(() => { if (mode !== 'drive') return undefined; const t = setTimeout(() => setKeysHint(false), 5000); return () => clearTimeout(t); }, [mode]);

  // The one-time hint for the map, shown the first time the car is driven.
  useEffect(() => {
    if (mode !== 'drive' || hintShown.current) return undefined;
    let seen = false; try { seen = localStorage.getItem('v3:outside-map-hint') === '1'; localStorage.setItem('v3:outside-map-hint', '1'); } catch { /* storage blocked */ }
    hintShown.current = true; if (seen) return undefined;
    setHint(true); const t = setTimeout(() => setHint(false), 6000); return () => clearTimeout(t);
  }, [mode]);

  // The minimap and the open map redraw at about 15 fps, not every frame.
  useEffect(() => {
    const id = setInterval(() => {
      const a = api.current; if (!a || modeRef.current !== 'drive') return;
      const info = a.routeInfo();
      if (mini.current) drawMini(mini.current, a.state, info);
      if (mapRef.current && full.current) drawFull(full.current, a.state, info);
    }, 66);
    return () => clearInterval(id);
  }, [level]);

  const goTo = (k) => api.current?.setWaypoint(0, 0, k);
  const mapClick = (e) => {
    const c = full.current, a = api.current; if (!c || !a) return;
    const rc = c.getBoundingClientRect(), k = c.width / rc.width, px = (e.clientX - rc.left) * k, py = (e.clientY - rc.top) * k, { s, ox, oz } = mapTransform(c);
    for (const D of DISTRICTS) if (Math.hypot(ox + D.cx * s - px, oz + D.cz * s - py) < 18 * k) { goTo(D.k); return; }
    const w = mapToWorld(c, px, py);
    if (Math.abs(w.x) <= XE + 10 && Math.abs(w.z) <= ZE + 10) a.setWaypoint(w.x, w.z);
  };

  const drive = useCallback(() => { api.current?.drive(); }, []);
  const startDriving = useCallback(() => { try { sessionStorage.setItem('v3:outside-intro', '1'); } catch { /* storage blocked */ } setIntro(false); drive(); }, [drive]);
  const openProject = useCallback(() => { const s = nearRef.current; if (s && modeRef.current === 'drive') { if (api.current) Object.keys(api.current.input).forEach((k) => { api.current.input[k] = 0; }); setPanel(s); } }, []);

  useEffect(() => {
    document.body.dataset.outside = '1';
    const KEYS = { ArrowUp: 'go', w: 'go', W: 'go', ArrowDown: 'brake', s: 'brake', S: 'brake', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
    const typing = (t) => t instanceof Element && t.closest('input,textarea,select,[contenteditable]');
    const down = (e) => {
      if (typing(e.target)) return;
      if (introRef.current && (e.key === 'Enter' || e.key === ' ' || e.key === 'e' || e.key === 'E')) { e.preventDefault(); e.stopImmediatePropagation(); startDriving(); return; }
      if (e.key === 'Escape') {
        if (document.querySelector('.gfx-panel')) return; // the graphics panel closes itself first
        e.preventDefault(); e.stopImmediatePropagation();
        if (panelRef.current) { setPanel(null); return; }
        if (mapRef.current) { setMapOpen(false); return; } // the map closes before the scene does
        onExit(); return;
      }
      if (panelRef.current) { // the project panel pauses the game, and E closes it again
        if (e.key === 'e' || e.key === 'E') { e.preventDefault(); e.stopImmediatePropagation(); setPanel(null); }
        return;
      }
      if (introRef.current) return;
      if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !e.altKey && modeRef.current === 'drive') { e.preventDefault(); e.stopImmediatePropagation(); setMapOpen((v) => !v); return; }
      const k = KEYS[e.key];
      if (k) { e.preventDefault(); e.stopImmediatePropagation(); if (api.current && !mapRef.current) api.current.input[k] = 1; return; }
      if (e.key === 'e' || e.key === 'E' || (e.key === 'Enter' && !(e.target instanceof Element && e.target.closest('button,a')))) {
        e.preventDefault(); e.stopImmediatePropagation(); if (!mapRef.current) { if (nearRef.current) openProject(); else drive(); }
      }
    };
    const up = (e) => { const k = KEYS[e.key]; if (k && api.current) api.current.input[k] = 0; };
    const blur = () => { if (api.current) Object.keys(api.current.input).forEach((k) => { api.current.input[k] = 0; }); };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true); window.addEventListener('blur', blur);
    return () => { delete document.body.dataset.outside; window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', blur); };
  }, [onExit, drive, startDriving, openProject]);

  const hold = (k) => ({
    onPointerDown: (e) => { e.preventDefault(); try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* synthetic or already released pointer */ } if (api.current) api.current.input[k] = 1; },
    onPointerUp: () => { if (api.current) api.current.input[k] = 0; },
    onPointerCancel: () => { if (api.current) api.current.input[k] = 0; },
    onContextMenu: (e) => e.preventDefault(),
  });

  return (
    <div className="outside-root" data-testid="outside" data-mode={mode} data-level={level}>
      <canvas key={level} ref={canvas} className="outside-canvas" aria-label="A night city with a car to drive" />
      <button type="button" className="btn btn-secondary outside-back" data-testid="outside-back" onClick={onExit}>Back inside</button>
      {intro && (
        <div className="outside-intro" role="dialog" aria-label="Welcome" data-testid="outside-intro">
          <div className="outside-panel-card outside-intro-card">
            <h2>Welcome to my city</h2>
            <p className="outside-intro-goal">Find my {DISTRICTS.length} projects. They are marked on your map.</p>
            <dl className="outside-keys">
              {touch ? (<>
                <dt>On-screen pads</dt><dd>Drive</dd>
                <dt>Tap the minimap</dt><dd>Open the map</dd>
                <dt>Tap Open</dt><dd>See a project</dd>
              </>) : (<>
                <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows</dt><dd>Drive</dd>
                <dt><kbd>M</kbd></dt><dd>Open the map</dd>
                <dt><kbd>E</kbd></dt><dd>Open a project</dd>
              </>)}
            </dl>
            <button type="button" className="btn btn-primary" data-testid="outside-intro-start" autoFocus onClick={startDriving}>Start driving</button>
          </div>
        </div>
      )}
      {mode === 'walk' && !intro && (
        <div className="outside-drive">
          <p>Your car is parked at the kerb.</p>
          <button type="button" className="btn btn-primary" data-testid="outside-drive" onClick={drive}>Drive</button>
        </div>
      )}
      {mode === 'drive' && !touch && keysHint && <p className="outside-hint">Arrow keys or WASD to drive</p>}
      {mode === 'drive' && (
        <>
          <button type="button" className="outside-mini" data-testid="outside-minimap" aria-label="Open the city map" onClick={() => setMapOpen(true)}>
            <canvas ref={mini} width="340" height="340" />
          </button>
          {route && <p className="outside-route" data-testid="outside-route">{route.name ? `${route.name}, ` : ''}{route.remaining} m</p>}
          {route?.turn && <p className="outside-turn" data-testid="outside-turn"><TurnIcon type={route.turn.type} />{turnText(route.turn)}</p>}
          <p className="outside-found" data-testid="outside-found">Projects found {found}/{DISTRICTS.length}</p>
          <p className="outside-speed" data-testid="outside-speed"><b>{speed}</b> km/h</p>
          <div className="outside-toasts" aria-live="polite">
            {toast && <p key={toast.id} className="outside-toast" data-testid="outside-toast">{toast.text}</p>}
            {hint && <p className="outside-toast outside-toast-hint" data-testid="outside-map-hint">{touch ? 'Tap the map' : 'Press M for the map'}</p>}
          </div>
        </>
      )}
      {mapOpen && (
        <div className="outside-map" role="dialog" aria-label="City map" data-testid="outside-map">
          <div className="outside-map-body">
            <canvas ref={full} className="outside-map-canvas" width="1200" height="915" data-testid="outside-map-canvas" onClick={mapClick} />
            <div className="outside-map-side">
              <h2>Districts</h2>
              <ul>
                {signs.slice(0, DISTRICTS.length).map((s, k) => (
                  <li key={s.slug}><button type="button" ref={k === 0 ? firstDest : null} className="btn btn-secondary" data-testid={`map-dest-${k}`} onClick={() => goTo(k)}><span className="outside-num">{k + 1}</span>{s.title}</button></li>
                ))}
              </ul>
              <p className="outside-map-note" data-testid="outside-map-note">{route ? `Route set, ${route.remaining} m` : `Pick a district, or ${touch ? 'tap' : 'click'} a road to set a waypoint`}</p>
              <div className="outside-map-actions">
                <button type="button" className="btn btn-secondary" disabled={!route} onClick={() => api.current?.clearWaypoint()}>Clear route</button>
                <button type="button" className="btn btn-primary" data-testid="outside-map-close" onClick={() => setMapOpen(false)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {mode === 'drive' && touch && (
        <div className="outside-pad" data-testid="outside-pad">
          <div className="outside-pad-l"><button type="button" className="btn btn-secondary btn-icon" aria-label="Steer left" {...hold('left')}>&lt;</button><button type="button" className="btn btn-secondary btn-icon" aria-label="Steer right" {...hold('right')}>&gt;</button></div>
          <div className="outside-pad-r"><button type="button" className="btn btn-primary" aria-label="Go" {...hold('go')}>Go</button><button type="button" className="btn btn-secondary" aria-label="Brake" {...hold('brake')}>Brake</button></div>
        </div>
      )}
      {near && !panel && mode === 'drive' && !mapOpen && !intro && (
        <div className="outside-prompt" data-testid="outside-prompt" aria-live="polite">
          {touch
            ? <button type="button" className="btn btn-primary" data-testid="outside-open" onClick={openProject}>Open {near.title}</button>
            : <p>Press <kbd>E</kbd> to open {near.title}</p>}
        </div>
      )}
      {panel && (
        <div className="outside-intro" role="dialog" aria-label={panel.title} data-testid="outside-panel">
          <div className="outside-panel-card">
            <p className="outside-card-kicker">{panel.level}</p>
            <h2>{panel.title}</h2>
            <p className="outside-card-line">{panel.line}</p>
            {panel.image && <img className="outside-panel-img" src={panel.image} alt={`${panel.title} screenshots`} onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
            {panel.facts.length > 0 && <ul className="outside-facts">{panel.facts.map((f) => <li key={f}>{f}</li>)}</ul>}
            <div className="outside-panel-links">
              {panel.links.map(([href, label]) => <a key={label} className="btn btn-secondary" href={href} target="_blank" rel="noreferrer">{label}</a>)}
              <button type="button" className="btn btn-primary" data-testid="outside-panel-close" autoFocus onClick={() => setPanel(null)}>Close</button>
            </div>
            <a className="outside-fullpage" data-testid="outside-fullpage" href={`/projects/${panel.slug}/`} target="_blank" rel="noreferrer">Full page</a>
          </div>
        </div>
      )}
      <style>{CSS}</style>
    </div>
  );
}

const CSS = `
body[data-outside] .escape-link { display:none !important; }
@media (pointer:coarse) { body[data-outside] #ask-pill-root, body[data-outside] #ask-wrap { display:none !important; } }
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
.outside-card-kicker { margin:0; font-size:12px; color:#ffb067; }
.outside-card-line { margin:0 0 10px; font:400 14px/1.45 system-ui, sans-serif; }
.outside-found { position:absolute; top:62px; left:12px; margin:0; padding:6px 14px; border-radius:999px; font-size:13px; background:rgba(13,16,17,.75); border:1px solid #555b59; font-variant-numeric:tabular-nums; }
.outside-prompt { position:absolute; left:50%; bottom:max(28px, env(safe-area-inset-bottom)); transform:translateX(-50%); z-index:2; }
.outside-prompt p { margin:0; padding:9px 18px; border-radius:999px; font-size:14px; background:rgba(13,16,17,.85); border:1px solid #FF5F1F; white-space:nowrap; }
kbd { display:inline-block; min-width:22px; padding:1px 6px; margin-right:3px; border:1px solid #777; border-radius:6px; font:600 12px/18px system-ui, sans-serif; text-align:center; background:rgba(255,255,255,.08); }
.outside-intro { position:absolute; inset:0; z-index:6; display:grid; place-items:center; padding:16px; background:rgba(5,8,16,.7); overflow:auto; touch-action:pan-y; }
.outside-panel-card { width:min(520px, 100%); max-height:100%; overflow:auto; padding:18px 20px; background:rgba(13,16,17,.94); border:1px solid #555b59; border-radius:20px; user-select:text; -webkit-user-select:text; }
.outside-panel-card h2 { margin:2px 0 8px; font:600 22px/1.25 system-ui, sans-serif; }
.outside-intro-goal { margin:0 0 14px; font:400 15px/1.45 system-ui, sans-serif; }
.outside-keys { display:grid; grid-template-columns:auto 1fr; gap:8px 18px; margin:0 0 18px; font:400 14px/1.4 system-ui, sans-serif; }
.outside-keys dt { color:#ffb067; } .outside-keys dd { margin:0; }
.outside-panel-img { display:block; width:100%; height:auto; max-height:210px; object-fit:cover; object-position:top; border-radius:12px; margin:0 0 12px; border:1px solid #555b59; }
.outside-facts { margin:0 0 14px; padding-left:18px; display:grid; gap:6px; font:400 14px/1.45 system-ui, sans-serif; }
.outside-panel-links { display:flex; flex-wrap:wrap; gap:10px; align-items:center; }
.outside-panel-links .btn:last-child { margin-left:auto; }
.outside-fullpage { display:inline-block; margin-top:12px; font:400 12px/1.2 system-ui, sans-serif; color:#aab; }
.outside-mini { position:absolute; top:60px; right:12px; width:170px; height:170px; padding:0; border:0; border-radius:50%; background:none; cursor:pointer; box-shadow:0 2px 16px rgba(0,0,0,.5); }
.outside-mini canvas { width:100%; height:100%; display:block; }
.outside-mini:focus-visible { outline:2px solid #FF5F1F; outline-offset:3px; }
.outside-route { position:absolute; top:238px; right:12px; max-width:240px; margin:0; padding:6px 12px; border-radius:999px; font-size:13px; background:rgba(13,16,17,.8); border:1px solid #FF5F1F; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.outside-turn { position:absolute; top:274px; right:12px; margin:0; padding:6px 12px; border-radius:999px; font-size:13px; display:flex; align-items:center; gap:6px; background:rgba(13,16,17,.8); border:1px solid #FF5F1F; white-space:nowrap; }
.outside-turn-i { color:#FF5F1F; flex:none; }
.outside-speed { position:absolute; left:20px; bottom:max(24px, env(safe-area-inset-bottom)); margin:0; padding:6px 14px; border-radius:16px; font-size:13px; background:rgba(13,16,17,.7); }
.outside-speed b { font-size:26px; font-variant-numeric:tabular-nums; margin-right:4px; }
.outside-toasts { position:absolute; left:50%; top:64px; transform:translateX(-50%); display:grid; gap:8px; justify-items:center; pointer-events:none; }
.outside-toast { margin:0; padding:8px 18px; border-radius:999px; font-size:15px; background:rgba(13,16,17,.85); border:1px solid #FF5F1F; white-space:nowrap; max-width:calc(100vw - 32px); overflow:hidden; text-overflow:ellipsis; }
.outside-toast-hint { border-color:#555b59; font-size:13px; }
.outside-map { position:absolute; inset:0; z-index:5; display:grid; place-items:center; padding:16px; background:rgba(5,8,16,.82); overflow:auto; }
.outside-map-body { display:flex; gap:20px; align-items:flex-start; max-width:1040px; width:100%; justify-content:center; }
.outside-map-canvas { width:min(640px, 62vw); height:auto; aspect-ratio:1200/915; border:1px solid #555b59; border-radius:16px; cursor:crosshair; touch-action:manipulation; }
.outside-map-side { width:280px; display:grid; gap:10px; }
.outside-map-side h2 { margin:0; font:600 15px/1.2 system-ui, sans-serif; color:#ffb067; }
.outside-map-side ul { list-style:none; margin:0; padding:0; display:grid; gap:8px; }
.outside-map-side .btn { width:100%; justify-content:flex-start; gap:10px; text-align:left; }
.outside-num { flex:none; width:22px; height:22px; border-radius:50%; background:#FF5F1F; color:#0b1222; font:700 13px/22px system-ui, sans-serif; text-align:center; }
.outside-map-note { margin:0; font:400 13px/1.4 system-ui, sans-serif; }
.outside-map-actions { display:flex; gap:10px; }
@media (max-width:640px) {
  .outside-back { top:10px; left:10px; }
  .outside-mini { top:58px; right:10px; width:108px; height:108px; }
  .outside-speed { left:auto; right:10px; bottom:auto; top:244px; padding:4px 10px; font-size:12px; }
  .outside-speed b { font-size:20px; }
  .outside-turn { top:204px; right:10px; font-size:12px; }
  .outside-route { top:172px; right:10px; max-width:190px; font-size:12px; }
  .outside-toasts { top:266px; }
  .outside-found { top:54px; left:10px; font-size:12px; padding:4px 10px; }
  .outside-prompt { left:10px; right:136px; transform:none; top:90px; bottom:auto; }
  .outside-prompt .btn { width:100%; min-height:38px; height:auto; padding:6px 12px; font-size:13px; }
  .outside-panel-card h2 { font-size:19px; }
  .outside-map { place-items:start center; }
  .outside-map-body { flex-direction:column; align-items:center; }
  .outside-map-canvas { width:100%; }
  .outside-map-side { width:100%; }
}
@media (prefers-reduced-motion: no-preference) {
  .outside-root { animation:outside-in .28s ease-out both; }
  .outside-canvas { animation:outside-reveal .9s ease-out both; }
  .outside-toast { animation:outside-toast 2.5s ease both; }
  .outside-toast-hint { animation-duration:6s; }
  .outside-hint { animation:outside-toast 5s ease both; }
}
@keyframes outside-toast { 0% { opacity:0; transform:translateY(-6px); } 10%,75% { opacity:1; transform:none; } 100% { opacity:0; } }
@keyframes outside-in { from { opacity:0; } to { opacity:1; } }
@keyframes outside-reveal { 0%,30% { opacity:0; } 100% { opacity:1; } }
`;
