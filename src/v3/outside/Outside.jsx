// "Step outside": a night city below the window with a small car to drive.
// This whole folder is a lazy chunk (Scan.jsx imports it with React.lazy), so the room's startup is unchanged.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { focusWhenShown } from '../lib/focusWhenShown.js';
import { createOutside } from './outsideScene.js';
import { isMuted } from './audio.js';
import { drawMini, drawFull, mapToWorld, mapTransform } from './minimap.js';
import { DISTRICTS, PLACES, DESTS, XW, XE, ZN, ZE } from './city.js';
import { RACE, fmtTime, readBest } from './race.js';
import { experience, projects, projectSlugs, contact } from '../content/index.js';

const TOUCH = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer:coarse)').matches;
const PREVIEWS = ['focuslock', 'expense', 'darksentinel'];
const introSeen = () => { try { return sessionStorage.getItem('v3:outside-intro') === '1'; } catch { return false; } };
const CAR_COLORS = [['Cream', '#f6e3b0'], ['Teal', '#2fb5a8'], ['Red', '#d6453a'], ['Blue', '#3f6fd8'], ['Violet', '#8a63d2']];
const carIdx = () => { try { const n = parseInt(sessionStorage.getItem('v3:outside-car') || '0', 10); return n >= 0 && n < CAR_COLORS.length ? n : 0; } catch { return 0; } };
// What each place says and does. Résumé and post office open a small card; the others act straight away.
const PLACE_UI = {
  resume: { key: 'see my résumé', btn: 'See my résumé', line: 'My résumé is one page.', links: () => [[contact.resume, 'Open résumé']] },
  post: { key: 'visit the post office', btn: 'Visit the post office', line: 'Write to me here.', links: () => [[`mailto:${contact.email}`, contact.email]] },
  ask: { key: 'ask about Dhruv', btn: 'Ask about Dhruv' },
  garage: { key: 'change your car colour', btn: 'Change car colour' },
  home: { key: 'go back to the room', btn: 'Back to room' },
};
// Jobs: job 1 is getting in the car, then one job per project in district order. Saved so a return visit carries on.
const JOBS_KEY = 'v3:outside-jobs', FLY_KEY = 'v3:outside-intro-seen';
const loadJobs = () => { try { const j = JSON.parse(localStorage.getItem(JOBS_KEY) || 'null'); if (j && Array.isArray(j.done)) return { car: !!j.car, done: j.done.filter((k) => Number.isInteger(k) && k >= 0 && k < DISTRICTS.length) }; } catch { /* storage blocked or bad data */ } return { car: false, done: [] }; };
const saveJobs = (j) => { try { localStorage.setItem(JOBS_KEY, JSON.stringify(j)); } catch { /* storage blocked */ } };
const nextJob = (j) => { if (!j.car) return { car: true, n: 1 }; const k = DISTRICTS.findIndex((_, i) => !j.done.includes(i)); return k < 0 ? null : { k, n: k + 2 }; };
const JOB_TOTAL = DISTRICTS.length + 1;
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const CAR_BTN = { enter: 'Get in', jack: 'Take this car', exit: 'Get out' };
const CAR_KEY = { enter: 'Get in', jack: 'Take this car', exit: 'Get out' };
const landscapeOk = () => { try { return sessionStorage.getItem('v3:outside-landscape-ok') === '1'; } catch { return false; } };
// After a tap on Android/Chrome: full screen, then lock to landscape. iOS has no lock, so there only the prompt shows. Every call is guarded.
async function tryLandscape() {
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.(); } catch { /* not allowed */ }
  try { await screen.orientation?.lock?.('landscape'); } catch { /* not supported */ }
}
// Left-thumb joystick for walking. It writes the analog input; far out means run.
function Stick({ api }) {
  const base = useRef(null), knob = useRef(null), id = useRef(null);
  const set = (e) => {
    const r = base.current.getBoundingClientRect(), R = r.width / 2 - 14; let x = (e.clientX - (r.left + r.width / 2)) / R, y = (r.top + r.height / 2 - e.clientY) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    if (api.current) { api.current.input.ax = x; api.current.input.ay = y; } if (knob.current) knob.current.style.transform = `translate(${x * R}px, ${-y * R}px)`;
  };
  const end = () => { id.current = null; if (api.current) { api.current.input.ax = 0; api.current.input.ay = 0; } if (knob.current) knob.current.style.transform = 'none'; };
  return (
    <div ref={base} className="outside-stick" data-testid="outside-stick" role="group" aria-label="Move"
      onPointerDown={(e) => { e.preventDefault(); id.current = e.pointerId; try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ } set(e); }}
      onPointerMove={(e) => { if (id.current === e.pointerId) set(e); }} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()}>
      <span ref={knob} className="outside-knob" />
    </div>
  );
}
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

// The controls, shown on the welcome card and again from the Controls button (H).
function KeyList({ touch }) {
  return (
    <dl className="outside-keys">
      {touch ? (<>
        <dt>Left thumb</dt><dd>Walk and run</dd>
        <dt>Drag the right side</dt><dd>Look around</dd>
        <dt>Tap Get in</dt><dd>Take a car</dd>
        <dt>Tap the minimap</dt><dd>Open the map</dd>
        <dt>Tap Open</dt><dd>See a project</dd>
        <dt>Tap Race</dt><dd>Start at the flag</dd>
        <dt>Speaker button</dt><dd>Mute sound</dd>
      </>) : (<>
        <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows</dt><dd>Walk and drive</dd>
        <dt><kbd>Shift</kbd></dt><dd>Run</dd>
        <dt>Drag the mouse</dt><dd>Look around</dd>
        <dt><kbd>Space</kbd></dt><dd>Handbrake</dd>
        <dt><kbd>F</kbd></dt><dd>Get in or out of a car</dd>
        <dt><kbd>M</kbd></dt><dd>Open the map</dd>
        <dt><kbd>E</kbd></dt><dd>Open a project</dd>
        <dt><kbd>R</kbd></dt><dd>Start the race at the flag</dd>
        <dt><kbd>N</kbd></dt><dd>Mute sound</dd>
        <dt><kbd>H</kbd></dt><dd>Show controls</dd>
      </>)}
    </dl>
  );
}

const turnText = (t) => (t.type === 'uturn' ? 'Turn around' : t.type === 'arrive' ? (t.dist < 10 ? 'Arrive now' : `Arrive in ${t.dist} m`) : `Turn ${t.type} ${t.dist < 10 ? 'now' : `in ${t.dist} m`}`);
function TurnIcon({ type }) {
  const d = type === 'uturn' ? 'M7 21V10a5 5 0 0 1 10 0v7M13 14l4 4 4-4' : type === 'left' ? 'M16 20V10H7M11 5L6 10l5 5' : type === 'right' ? 'M8 20V10h9M13 5l5 5-5 5' : 'M12 21V6M6 11l6-6 6 6';
  return <svg className="outside-turn-i" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export default function Outside({ onExit }) {
  const signs = useSigns();
  const canvas = useRef(null), api = useRef(null);
  const [mode, setMode] = useState('walk');
  const [near, setNear] = useState(null);
  const [muted, setMuted] = useState(isMuted);
  const muteRef = useRef(null);
  const [level, setLevel] = useState(levelNow);
  const touch = useMemo(TOUCH, []);
  const [speed, setSpeed] = useState(0);
  const [route, setRoute] = useState(null);
  const [toast, setToast] = useState(null), [taken, setTaken] = useState(0), takenT = useRef(0);
  const [ride, setRide] = useState({ onFoot: true, hint: null });
  const [mapOpen, setMapOpen] = useState(false);
  const [intro, setIntro] = useState(() => !introSeen());
  const [panel, setPanel] = useState(null);
  const [jobs, setJobs] = useState(loadJobs), jobsRef = useRef(jobs), [banner, setBanner] = useState(null), bannerT = useRef(0);
  const [fly, setFly] = useState(false), flyRef = useRef(false);
  jobsRef.current = jobs; flyRef.current = fly;
  const best = useRef(parseFloat((() => { try { return sessionStorage.getItem('v3:outside-best'); } catch { return '0'; } })() || '0') || 0);
  const [bestShown, setBestShown] = useState(best.current);
  const [askOpen, setAskOpen] = useState(false);
  const [race, setRace] = useState(() => ({ ready: false, active: false, i: 0, n: 6, best: readBest() }));
  const [raceDone, setRaceDone] = useState(null), [fade, setFade] = useState(false);
  const raceRef = useRef(race), raceDoneRef = useRef(null), timeEl = useRef(null), jumpBusy = useRef(false);
  raceRef.current = race; raceDoneRef.current = raceDone;
  const [portrait, setPortrait] = useState(() => !!window.matchMedia?.('(orientation: portrait)').matches);
  const [rotOk, setRotOk] = useState(landscapeOk);
  const rotate = touch && portrait && !rotOk;
  const look = useRef(null);
  const colorIdx = useRef(carIdx()), askRef = useRef(false);
  const [keysOpen, setKeysOpen] = useState(false), keysRef = useRef(false);
  keysRef.current = keysOpen;
  const [raceChip, setRaceChip] = useState(false), chipT = useRef(0), raceAim = useRef(false), wasReady = useRef(false);
  const nearRef = useRef(null), introRef = useRef(false), panelRef = useRef(null);
  const mini = useRef(null), full = useRef(null), firstDest = useRef(null);
  const modeRef = useRef(mode), mapRef = useRef(false), toastT = useRef(0);
  modeRef.current = mode; mapRef.current = mapOpen; introRef.current = intro; askRef.current = askOpen; panelRef.current = panel; nearRef.current = near;

  muteRef.current = () => {
    const m = !isMuted(); setMuted(m);
    if (api.current) api.current.audio.setMuted(m); else { try { localStorage.setItem('v3:outside-muted', m ? '1' : '0'); } catch { /* storage blocked */ } }
  };
  const showToast = useCallback((text) => {
    clearTimeout(toastT.current); setToast({ text, id: Date.now() });
    toastT.current = setTimeout(() => setToast(null), 2500);
  }, []);

  // Carjack: a short bottom-centre note that fades.
  const onCarjack = useCallback(() => { clearTimeout(takenT.current); setTaken(Date.now()); takenT.current = setTimeout(() => setTaken(0), 1900); }, []);
  useEffect(() => () => clearTimeout(takenT.current), []);

  useEffect(() => {
    const sync = () => setLevel(levelNow());
    window.addEventListener('v3:graphics', sync);
    return () => window.removeEventListener('v3:graphics', sync);
  }, []);

  // Reaching a district finishes its job, in any order. The chain then carries on with the first job still open.
  const titleOf = (k) => signs[k]?.title;
  const finishJob = useCallback((j, doneLabel) => {
    jobsRef.current = j; setJobs(j); saveJobs(j);
    const nx = nextJob(j); api.current?.audio.finish();
    if (doneLabel) { clearTimeout(bannerT.current); setBanner({ text: doneLabel, id: Date.now() }); bannerT.current = setTimeout(() => setBanner(null), 3200); }
    if (!(touch && window.innerWidth <= 640)) showToast(nx ? `Next: ${nx.car ? 'Get in the car' : signs[nx.k]?.title}` : 'All jobs done'); // on a portrait phone the card already names the next job
  }, [showToast, signs, touch]);
  const onNear = useCallback((s) => {
    setNear(s);
    if (!s || s.place) return;
    const k = signs.findIndex((q) => q.id === s.id), j = jobsRef.current;
    if (k < 0 || j.done.includes(k)) return;
    finishJob({ car: j.car, done: [...j.done, k] }, s.title);
  }, [signs, finishJob]);
  useEffect(() => () => clearTimeout(bannerT.current), []);

  // A jump with decent airtime shows a short toast. The best airtime is kept for the visit.
  const onStunt = useCallback((sec) => {
    const fresh = sec > best.current + 0.04 && best.current > 0;
    if (sec > best.current) { best.current = sec; setBestShown(sec); try { sessionStorage.setItem('v3:outside-best', String(sec)); } catch { /* storage blocked */ } }
    showToast(`Stunt ${sec.toFixed(1)} s${fresh ? ', new best' : ''}`);
  }, [showToast]);

  // The race scene reports ready, passed and finished. A finish opens the result card.
  const onRace = useCallback((r) => {
    setRace({ ready: r.ready, active: r.active, i: r.i, n: r.n, best: r.best });
    if (r.event) raceAim.current = false;
    if (r.event === 'finish') setRaceDone({ time: r.time, best: r.best, isBest: r.isBest });
  }, []);

  // One scene per quality level, so Low really has fewer lamps and lights.
  useEffect(() => {
    const scene = createOutside({ canvas: canvas.current, level, signs, carColor: CAR_COLORS[colorIdx.current][1], onStunt, onNear: onNear, touch, onMode: setMode, onSpeed: setSpeed, onRoute: setRoute, onRide: setRide, onFly: () => setFly(false), onToast: showToast, onCarjack, onRace });
    api.current = scene; window.__outside = scene;
    return () => { scene.dispose(); if (window.__outside === scene) window.__outside = null; api.current = null; };
  }, [level, signs, showToast, onNear, onStunt, onCarjack, onRace, touch]);

  useEffect(() => { api.current?.setPaused(mapOpen || !!panel || intro || askOpen || rotate || !!raceDone || keysOpen); }, [mapOpen, panel, intro, askOpen, level, rotate, raceDone, keysOpen]);
  useEffect(() => {
    const mq = window.matchMedia?.('(orientation: portrait)'); if (!mq) return undefined;
    const f = () => setPortrait(mq.matches); mq.addEventListener?.('change', f); return () => mq.removeEventListener?.('change', f);
  }, []);
  const playAnyway = () => { try { sessionStorage.setItem('v3:outside-landscape-ok', '1'); } catch { /* storage blocked */ } setRotOk(true); };
  const lookDown = (e) => { if (touch && e.clientX < window.innerWidth / 2) return; look.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ } };
  const lookMove = (e) => { const l = look.current; if (!l || l.id !== e.pointerId) return; api.current?.look(e.clientX - l.x, e.clientY - l.y); l.x = e.clientX; l.y = e.clientY; };
  const lookEnd = () => { look.current = null; };
  // The Ask panel is the site's own. While it is open the car waits and the keys belong to it.
  useEffect(() => {
    let wasOpen = 0;
    const id = setInterval(() => {
      const open = !!document.getElementById('ask-card')?.classList.contains('open'); setAskOpen(open);
      if (open) wasOpen = Date.now();
      // Closing Ask hands focus back to its pill. For a moment after that, give the keys back to the car.
      else if (wasOpen && Date.now() - wasOpen < 2000) { const a = document.activeElement; if (a instanceof HTMLInputElement && a.closest('#ask-pill')) a.blur(); }
    }, 150);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { if (mapOpen) firstDest.current?.focus(); }, [mapOpen]);
  // Closing the map or the controls panel puts focus back on the button that opens it.
  // Only when that button opened it: after M or H, Space stays with the car.
  const opener = useRef(null);
  useEffect(() => {
    if (!mapOpen && !keysOpen && opener.current) { focusWhenShown(document.querySelector(opener.current)); opener.current = null; }
  }, [mapOpen, keysOpen]);
  const openedBy = (e, button) => { opener.current = e.currentTarget.matches(':focus-visible') ? button : null; };
  useEffect(() => () => clearTimeout(toastT.current), []);



  // The minimap and the open map redraw at about 15 fps, not every frame.
  useEffect(() => {
    const id = setInterval(() => {
      const a = api.current; if (!a || modeRef.current !== 'drive') return;
      const info = a.routeInfo();
      const rv = a.raceView();
      if (mini.current) drawMini(mini.current, a.focus(), info, rv);
      if (mapRef.current && full.current) drawFull(full.current, a.focus(), info, rv);
      if (rv.active && timeEl.current) timeEl.current.textContent = fmtTime(a.raceInfo().time);
    }, 66);
    return () => clearInterval(id);
  }, [level]);

  const goTo = (k) => { if (!raceRef.current.active) { raceAim.current = false; api.current?.setWaypoint(0, 0, k); } };
  // While the player is heading for the race, the job route stays out of the way.
  const goRace = () => { if (!raceRef.current.active) { raceAim.current = true; api.current?.setWaypoint(RACE.start.x, RACE.start.z, null, 'Race start'); } };
  // Job 1 is done once the player is in a car. The route always points at the first open district job.
  useEffect(() => { if (mode === 'drive' && !ride.onFoot && !jobs.car) finishJob({ car: true, done: jobs.done }); }, [mode, ride.onFoot, jobs, finishJob]);
  const cur = nextJob(jobs), curK = cur && !cur.car ? cur.k : -1;
  useEffect(() => { if (raceAim.current) return; if (mode === 'drive' && curK >= 0) api.current?.setWaypoint(0, 0, curK); else if (mode === 'drive' && curK < 0 && jobs.car) api.current?.clearWaypoint(); }, [mode, curK, jobs.car, level, race.active]); // race.active: the job route comes back when a race ends
  useEffect(() => { api.current?.setCarMarker(mode === 'drive' && !jobs.car && !fly && ride.onFoot); }, [mode, jobs.car, fly, ride.onFoot, level]);
  // The route to the flag may have been cleared by walking to it, so set it again on getting into a car.
  useEffect(() => { if (!ride.onFoot && raceAim.current && !raceRef.current.ready) api.current?.setWaypoint(RACE.start.x, RACE.start.z, null, 'Race start'); }, [ride.onFoot]);
  // Driving away from the start line without racing gives the job route back.
  useEffect(() => {
    if (wasReady.current && !race.ready && !race.active && raceAim.current) { raceAim.current = false; if (curK >= 0) api.current?.setWaypoint(0, 0, curK); else api.current?.clearWaypoint(); }
    wasReady.current = race.ready;
  }, [race.ready, race.active, curK]);
  // Once a visit, after job 1: say where the race is.
  useEffect(() => {
    if (mode !== 'drive' || !jobs.car || ride.onFoot || fly || race.active) return undefined;
    try { if (sessionStorage.getItem('v3:outside-race-chip') === '1') return undefined; } catch { return undefined; }
    const t = setTimeout(() => {
      try { sessionStorage.setItem('v3:outside-race-chip', '1'); } catch { /* storage blocked */ }
      setRaceChip(true); chipT.current = setTimeout(() => setRaceChip(false), 5000);
    }, 2800);
    return () => clearTimeout(t);
  }, [mode, jobs.car, ride.onFoot, fly, race.active]);
  useEffect(() => () => clearTimeout(chipT.current), []);
  const startRace = useCallback(() => { api.current?.raceStart(); }, []);
  const raceAgain = () => { const a = api.current; if (!a) return; a.setPaused(false); a.jumpToRace(); a.raceStart(); setRaceDone(null); };
  const quitRace = useCallback(() => { api.current?.raceQuit(); }, []);
  // Back to the start line with the clock at zero, for after a crash.
  const restartRace = () => { const a = api.current; if (!a) return; a.raceQuit(); a.jumpToRace(); a.raceStart(); };
  // Jump: a short fade, the teleport, then the map closes (about 300 ms in all).
  const jump = (k) => {
    if (raceRef.current.active || jumpBusy.current) return;
    jumpBusy.current = true; setFade(true); raceAim.current = k === 'race';
    setTimeout(() => { if (k === 'race') { api.current?.clearWaypoint(); api.current?.jumpToRace(); } else api.current?.jumpTo(k); setMapOpen(false); setFade(false); setTimeout(() => { jumpBusy.current = false; }, 170); }, 130);
  };
  const mapClick = (e) => {
    const c = full.current, a = api.current; if (!c || !a || raceRef.current.active) return;
    const rc = c.getBoundingClientRect(), k = c.width / rc.width, px = (e.clientX - rc.left) * k, py = (e.clientY - rc.top) * k, { s, ox, oz } = mapTransform(c);
    if (Math.hypot(ox + RACE.start.x * s - px, oz + RACE.start.z * s - py) < 18 * k) { goRace(); return; }
    for (const D of DESTS) if (Math.hypot(ox + D.px * s - px, oz + D.pz * s - py) < 18 * k) { goTo(D.k); return; }
    const w = mapToWorld(c, px, py);
    if (w.x >= XW - 10 && w.x <= XE + 10 && w.z >= ZN - 10 && w.z <= ZE + 10) { raceAim.current = false; a.setWaypoint(w.x, w.z); }
  };

  const drive = useCallback(() => {
    if (modeRef.current === 'walk' && api.current) {
      let seen = false; try { seen = localStorage.getItem(FLY_KEY) === '1'; localStorage.setItem(FLY_KEY, '1'); } catch { /* storage blocked */ }
      if (!seen && !reducedMotion()) { flyRef.current = true; setFly(true); api.current.startFly(); }
    }
    api.current?.drive();
  }, []);
  const skipFly = useCallback(() => { api.current?.endFly(); setFly(false); }, []);
  const resetJobs = () => { const j = { car: !ride.onFoot, done: [] }; jobsRef.current = j; setJobs(j); saveJobs(j); setBanner(null); showToast(j.car ? `Next: ${titleOf(0)}` : 'Next: Get in the car'); };
  const startDriving = useCallback(() => { if (touch) tryLandscape(); try { sessionStorage.setItem('v3:outside-intro', '1'); } catch { /* storage blocked */ } setIntro(false); drive(); }, [drive, touch]);
  const openProject = useCallback(() => {
    const s = nearRef.current; if (!s || modeRef.current !== 'drive') return;
    if (api.current) Object.keys(api.current.input).forEach((k) => { api.current.input[k] = 0; });
    if (!s.place) { setPanel(s); return; }
    const ui = PLACE_UI[s.id];
    if (s.id === 'home') { onExit(); return; }
    if (s.id === 'garage') {
      colorIdx.current = (colorIdx.current + 1) % CAR_COLORS.length; const [name, hex] = CAR_COLORS[colorIdx.current];
      try { sessionStorage.setItem('v3:outside-car', String(colorIdx.current)); } catch { /* storage blocked */ }
      api.current?.setCarColor(hex); showToast(`Car colour ${name}`); return;
    }
    if (s.id === 'ask') {
      const f = document.getElementById('ask-pill');
      if (f) f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); else showToast('Ask is not ready yet');
      return;
    }
    setPanel({ place: true, id: s.id, title: s.title, level: 'PLACE', line: ui.line, facts: [], image: '', links: ui.links() });
  }, [onExit, showToast]);

  useEffect(() => {
    document.body.dataset.outside = '1';
    const KEYS = { ArrowUp: 'go', w: 'go', W: 'go', ArrowDown: 'brake', s: 'brake', S: 'brake', ArrowLeft: 'left', a: 'left', A: 'left', ' ': 'hb', ArrowRight: 'right', d: 'right', D: 'right' };
    const typing = (t) => t instanceof Element && t.closest('input,textarea,select,[contenteditable]');
    const down = (e) => {
      if (typing(e.target) || askRef.current || document.getElementById('ask-card')?.classList.contains('open')) return;
      if (flyRef.current) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) skipFly(); return; }
      // Tab goes round an open map or panel instead of into the scene behind it.
      const dialog = e.key === 'Tab' && (keysRef.current || mapRef.current || panelRef.current) && document.querySelector('.outside-root [role="dialog"]');
      if (dialog) {
        const stops = [...dialog.querySelectorAll('button:not(:disabled), a[href]')];
        const at = stops.indexOf(document.activeElement), next = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length;
        e.preventDefault(); e.stopImmediatePropagation(); stops[next]?.focus(); return;
      }
      // Space and Enter belong to a button reached with the keyboard (a clicked one keeps them for driving).
      if ((e.key === ' ' || e.key === 'Enter') && e.target instanceof Element && e.target.matches('button:focus-visible')) return;
      if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); muteRef.current(); return; }
      if (introRef.current && (e.key === 'Enter' || e.key === ' ' || e.key === 'e' || e.key === 'E')) { e.preventDefault(); e.stopImmediatePropagation(); startDriving(); return; }
      if (e.key === 'Escape') {
        if (document.querySelector('.gfx-panel')) return; // the graphics panel closes itself first
        e.preventDefault(); e.stopImmediatePropagation();
        if (keysRef.current) { setKeysOpen(false); return; }
        if (panelRef.current) { setPanel(null); return; }
        if (mapRef.current) { setMapOpen(false); return; } // the map closes before the scene does
        if (raceDoneRef.current) { setRaceDone(null); return; }
        if (raceRef.current.active) { api.current?.raceQuit(); return; } // then a race, then the scene
        onExit(); return;
      }
      const plain = !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat, helpKey = plain && (e.key === 'h' || e.key === 'H');
      if (keysRef.current) { if (helpKey) { e.preventDefault(); e.stopImmediatePropagation(); setKeysOpen(false); } return; }
      if (helpKey && !introRef.current && !panelRef.current && !raceDoneRef.current && !mapRef.current) { e.preventDefault(); e.stopImmediatePropagation(); if (api.current) Object.keys(api.current.input).forEach((k) => { api.current.input[k] = 0; }); setKeysOpen(true); return; }
      if (panelRef.current) { // the project panel pauses the game, and E closes it again
        if (e.key === 'e' || e.key === 'E') { e.preventDefault(); e.stopImmediatePropagation(); setPanel(null); }
        return;
      }
      if (raceDoneRef.current) { if (e.key === 'Enter' && e.target instanceof Element && e.target.closest('button')) return; if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); setRaceDone(null); } return; }
      if (introRef.current) return;
      if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) {
        if (raceRef.current.ready && !raceRef.current.active && !mapRef.current && modeRef.current === 'drive') { e.preventDefault(); e.stopImmediatePropagation(); api.current?.raceStart(); }
        return;
      }
      if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !e.altKey && modeRef.current === 'drive') { e.preventDefault(); e.stopImmediatePropagation(); setMapOpen((v) => !v); return; }
      if (e.key === 'Shift') { if (api.current) api.current.input.run = 1; return; }
      if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); if (!mapRef.current) api.current?.carAction(); return; }
      const k = KEYS[e.key];
      // Driving again takes focus off a screen button, so Space does not press it.
      if (k && e.key !== ' ' && !mapRef.current && document.activeElement?.matches('.outside-root button')) document.activeElement.blur();
      if (k) { e.preventDefault(); e.stopImmediatePropagation(); if (api.current && !mapRef.current) api.current.input[k] = 1; return; }
      if (e.key === 'e' || e.key === 'E' || (e.key === 'Enter' && !(e.target instanceof Element && e.target.closest('button,a')))) {
        e.preventDefault(); e.stopImmediatePropagation(); if (!mapRef.current) { if (nearRef.current) openProject(); else drive(); }
      }
    };
    const up = (e) => { if (e.key === 'Shift' && api.current) api.current.input.run = 0; const k = KEYS[e.key]; if (k && api.current) api.current.input[k] = 0; };
    const blur = () => { if (api.current) Object.keys(api.current.input).forEach((k) => { api.current.input[k] = 0; }); };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true); window.addEventListener('blur', blur);
    return () => { delete document.body.dataset.outside; window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', blur); };
  }, [onExit, drive, startDriving, openProject, skipFly]);

  const hold = (k) => ({
    onPointerDown: (e) => { e.preventDefault(); try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* synthetic or already released pointer */ } if (api.current) api.current.input[k] = 1; },
    onPointerUp: () => { if (api.current) api.current.input[k] = 0; },
    onPointerCancel: () => { if (api.current) api.current.input[k] = 0; },
    onContextMenu: (e) => e.preventDefault(),
  });

  return (
    <div className="outside-root" data-testid="outside" data-mode={mode} data-fly={fly ? '1' : undefined} data-level={level} data-best={bestShown.toFixed(2)}>
      <canvas key={level} ref={canvas} className="outside-canvas" aria-label="A night city with a car to drive" onPointerDown={lookDown} onPointerMove={lookMove} onPointerUp={lookEnd} onPointerCancel={lookEnd} onContextMenu={(e) => e.preventDefault()} />
      <button type="button" className="btn btn-secondary outside-back" data-testid="outside-back" onClick={onExit}>Back to room</button>
      <button type="button" className="btn btn-secondary btn-icon outside-mute" data-testid="outside-mute" aria-pressed={muted} aria-label={muted ? 'Unmute sound (N)' : 'Mute sound (N)'} title={muted ? 'Unmute (N)' : 'Mute (N)'} onClick={() => muteRef.current()}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
          {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />}
        </svg>
      </button>
      {!intro && !fly && !mapOpen && (touch || !race.active) && (
        <button type="button" className="btn btn-secondary outside-help" data-testid="outside-help" title="Controls (H)" aria-keyshortcuts="h" onClick={(e) => { openedBy(e, '.outside-help'); setKeysOpen(true); }}>Controls</button>
      )}
      {keysOpen && (
        <div className="outside-intro" role="dialog" aria-label="Controls" data-testid="outside-controls">
          <div className="outside-panel-card">
            <h2>Controls</h2>
            <KeyList touch={touch} />
            <div className="outside-panel-links"><button type="button" className="btn btn-primary" data-testid="outside-controls-close" autoFocus onClick={() => setKeysOpen(false)}>Close</button></div>
          </div>
        </div>
      )}
      {intro && (
        <div className="outside-intro" role="dialog" aria-label="Welcome" data-testid="outside-intro">
          <div className="outside-panel-card outside-intro-card">
            <h2>Welcome to my city</h2>
            <p className="outside-intro-goal">Find my {DISTRICTS.length} projects. They are marked on your map.</p>
            <p className="outside-intro-goal">Teal icons are places to stop at.</p>
            <p className="outside-intro-goal">There is a checkpoint race. Find it on the map.</p>
            <KeyList touch={touch} />
            <button type="button" className="btn btn-primary" data-testid="outside-intro-start" autoFocus onClick={startDriving}>Step out</button>
          </div>
        </div>
      )}
      {fly && (
        <div className="outside-fly" data-testid="outside-fly" onPointerDown={(e) => { e.preventDefault(); skipFly(); }} onContextMenu={(e) => e.preventDefault()}>
          <button type="button" className="btn btn-secondary outside-flyskip" data-testid="outside-fly-skip" onPointerDown={(e) => e.stopPropagation()} onClick={skipFly}>Skip</button>
        </div>
      )}
      {mode === 'walk' && !intro && (
        <div className="outside-drive">
          <p>Your car is parked at the kerb.</p>
          <button type="button" className="btn btn-primary" data-testid="outside-drive" onClick={drive}>Step out</button>
        </div>
      )}
      {mode === 'drive' && (
        <>
          <button type="button" className="outside-mini" data-testid="outside-minimap" aria-label="Open the city map" onClick={(e) => { openedBy(e, '.outside-mini'); setMapOpen(true); }}>
            <canvas ref={mini} width="340" height="340" />
          </button>
          {route && <p className="outside-route" data-testid="outside-route">{route.name ? `${route.name}, ` : ''}{route.remaining} m</p>}
          {route?.turn && <p className="outside-turn" data-testid="outside-turn"><TurnIcon type={route.turn.type} />{turnText(route.turn)}</p>}
          {race.active && (
            <div className="outside-race" data-testid="outside-race">
              <p><span>Time</span><b ref={timeEl} data-testid="outside-race-time">0:00.00</b></p>
              <p><span>Checkpoints</span><b data-testid="outside-race-cp">{race.i}/{race.n}</b></p>
              <p><span>Best</span><b data-testid="outside-race-best">{race.best ? fmtTime(race.best) : 'none'}</b></p>
              <button type="button" className="btn btn-secondary" data-testid="outside-race-quit" onClick={quitRace}>Quit race</button>
              <button type="button" className="btn btn-secondary" data-testid="outside-race-restart" onClick={(e) => { e.currentTarget.blur(); restartRace(); }}>Restart race</button>
            </div>
          )}
          {!fly && !race.active && (
            <div className="outside-job" data-testid="outside-job" data-found={jobs.done.length} data-job={cur ? cur.n : 'done'}>
              {cur ? <p className="outside-job-t">Job {cur.n} of {JOB_TOTAL} · {cur.car ? 'Get in the car' : `Drive to ${titleOf(cur.k)}`}</p> : <p className="outside-job-t">All jobs done</p>}
              {cur && !cur.car && route && route.idx === cur.k && <p className="outside-job-d" data-testid="outside-job-dist">{route.remaining} m</p>}
              {!cur && <p className="outside-job-d">{touch ? 'Race the lap. Drive to the start arch and tap Race' : 'Race the lap. Drive to the start arch and press R'}</p>}
            </div>
          )}
          {banner && !fly && <p key={banner.id} className="outside-banner" data-testid="outside-banner" aria-live="polite"><span>Job done</span><b>{banner.text}</b></p>}
          {!ride.onFoot && <p className="outside-speed" data-testid="outside-speed"><b>{speed}</b><i>km/h</i></p>}
          {raceChip && !race.active && !fly && <p className="outside-taken outside-racechip" data-testid="outside-race-chip" aria-live="polite">{touch ? 'Race: open the map' : <>Race: press <kbd>M</kbd></>}</p>}
          {taken > 0 && <p key={taken} className="outside-taken" data-testid="outside-taken" aria-live="polite">Car taken</p>}
          <div className="outside-toasts" aria-live="polite">
            {toast && <p key={toast.id} className="outside-toast" data-testid="outside-toast">{toast.text}</p>}
          </div>
        </>
      )}
      {mapOpen && (
        <div className="outside-map" role="dialog" aria-label="City map" data-testid="outside-map">
          <div className="outside-map-body">
            <canvas ref={full} className="outside-map-canvas" width="1200" height="915" data-testid="outside-map-canvas" onClick={mapClick} />
            <div className="outside-map-side">
              <h2>Race</h2>
              <div className="outside-row"><button type="button" className="btn btn-secondary" disabled={race.active} data-testid="map-race" onClick={goRace}>Checkpoint race</button><button type="button" className="btn btn-secondary outside-jump" disabled={race.active} data-testid="map-jump-race" aria-label="Jump to the race start" onClick={() => jump('race')}>Jump</button></div>
              <p className="outside-map-note" data-testid="outside-map-legend">The flag on the map is the race start.{race.best ? ` Best time ${fmtTime(race.best)}.` : ''}</p>
              <h2>Districts</h2>
              <ul>
                {signs.slice(0, DISTRICTS.length).map((s, k) => (
                  <li key={s.slug} className="outside-row"><button type="button" ref={k === 0 ? firstDest : null} className="btn btn-secondary" disabled={race.active} data-testid={`map-dest-${k}`} aria-label={`Route to ${s.title}`} onClick={() => goTo(k)}><span className="outside-num">{k + 1}</span>{s.title}</button><button type="button" className="btn btn-secondary outside-jump" disabled={race.active} data-testid={`map-jump-${k}`} aria-label={`Jump to ${s.title}`} onClick={() => jump(k)}>Jump</button></li>
                ))}
              </ul>
              <h2>Places</h2>
              <ul className="outside-places">
                {PLACES.map((p) => (
                  <li key={p.id} className={p.id === 'home' ? 'outside-row outside-wide' : undefined}><button type="button" className="btn btn-secondary" disabled={race.active} data-testid={`map-place-${p.id}`} onClick={() => goTo(DESTS.findIndex((d) => d.id === p.id))}><span className="outside-num outside-num-place" aria-hidden="true" />{p.name}</button>{p.id === 'home' && <button type="button" className="btn btn-secondary outside-jump" disabled={race.active} data-testid="map-jump-home" aria-label="Jump to Home" onClick={() => jump(DESTS.findIndex((d) => d.id === 'home'))}>Jump</button>}</li>
                ))}
              </ul>
              <p className="outside-map-note" data-testid="outside-map-note">{race.active ? 'Route and Jump are off during a race.' : route ? `Route set, ${route.remaining} m` : `Pick a place, or ${touch ? 'tap' : 'click'} a road to set a waypoint`}</p>
              <div className="outside-map-actions">
                <button type="button" className="btn btn-secondary" disabled={!route || race.active} onClick={() => { raceAim.current = false; api.current?.clearWaypoint(); }}>Clear route</button>
                <button type="button" className="btn btn-secondary" data-testid="outside-reset-jobs" onClick={resetJobs}>Reset jobs</button>
                <button type="button" className="btn btn-primary" data-testid="outside-map-close" onClick={() => setMapOpen(false)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {mode === 'drive' && touch && ride.onFoot && <Stick api={api} />}
      {mode === 'drive' && touch && !ride.onFoot && (
        <div className="outside-pad" data-testid="outside-pad">
          <div className="outside-pad-l"><button type="button" className="btn btn-secondary btn-icon" aria-label="Steer left" {...hold('left')}>&lt;</button><button type="button" className="btn btn-secondary btn-icon" aria-label="Steer right" {...hold('right')}>&gt;</button></div>
          <div className="outside-pad-r"><button type="button" className="btn btn-primary" aria-label="Go" {...hold('go')}>Go</button><button type="button" className="btn btn-secondary" aria-label="Brake" {...hold('brake')}>Brake</button></div>
          <button type="button" className="btn btn-secondary outside-hb" aria-label="Handbrake" data-testid="outside-hb" {...hold('hb')}>Handbrake</button>
        </div>
      )}
      {ride.hint && !panel && mode === 'drive' && !mapOpen && !intro && !fly && (
        touch
          ? <button type="button" className={`btn btn-primary outside-carbtn${ride.onFoot ? ' foot' : ''}`} data-testid="outside-car" onClick={() => api.current?.carAction()}>{CAR_BTN[ride.hint]}</button>
          : <p className={`outside-carkey${(near && !panel) || race.ready ? ' stack' : ''}`} data-testid="outside-car"><kbd>F</kbd>{CAR_KEY[ride.hint]}</p>
      )}
      {race.ready && !race.active && !raceDone && !panel && mode === 'drive' && !mapOpen && !intro && !fly && (touch
        ? <button type="button" className="btn btn-primary outside-racebtn" data-testid="outside-race-start" onClick={startRace}>Race</button>
        : <div className="outside-prompt" data-testid="outside-race-prompt" aria-live="polite"><p>Press <kbd>R</kbd> to start the race</p></div>)}
      {near && !panel && mode === 'drive' && !mapOpen && !intro && !fly && (
        <div className="outside-prompt" data-testid="outside-prompt" aria-live="polite">
          {touch
            ? <button type="button" className="btn btn-primary" data-testid="outside-open" onClick={openProject}>{near.place ? PLACE_UI[near.id].btn : `Open ${near.title}`}</button>
            : <p>Press <kbd>E</kbd> to {near.place ? PLACE_UI[near.id].key : `open ${near.title}`}</p>}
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
              {panel.links.map(([href, label]) => <a key={label} className="btn btn-secondary" data-testid={panel.place ? `place-link-${panel.id}` : undefined} href={href} {...(href.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noreferrer' })}>{label}</a>)}
              <button type="button" className="btn btn-primary" data-testid="outside-panel-close" autoFocus onClick={() => setPanel(null)}>Close</button>
            </div>
            {!panel.place && <a className="outside-fullpage" data-testid="outside-fullpage" href={`/projects/${panel.slug}/`} target="_blank" rel="noreferrer">Full page</a>}
          </div>
        </div>
      )}
      {raceDone && (
        <div className="outside-intro" role="dialog" aria-label="Race finished" data-testid="outside-race-done">
          <div className="outside-panel-card outside-race-card">
            <p className="outside-card-kicker">RACE</p>
            <h2>Finished</h2>
            <p className="outside-card-line">Your time <b data-testid="outside-race-done-time">{fmtTime(raceDone.time)}</b></p>
            <p className="outside-card-line">Best time <b data-testid="outside-race-done-best">{fmtTime(raceDone.best)}</b>{raceDone.isBest ? '. New best.' : ''}</p>
            <div className="outside-panel-links"><button type="button" className="btn btn-secondary" data-testid="outside-race-done-close" onClick={() => setRaceDone(null)}>Close</button><button type="button" className="btn btn-primary" data-testid="outside-race-again" autoFocus onClick={raceAgain}>Race again</button></div>
          </div>
        </div>
      )}
      <div className={`outside-fade${fade ? ' on' : ''}`} aria-hidden="true" />
      {rotate && (
        <div className="outside-rotate" role="dialog" aria-label="Turn your phone sideways" data-testid="outside-rotate">
          <div className="outside-rotate-card">
            <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><rect x="14" y="6" width="20" height="36" rx="4" fill="none" stroke="currentColor" strokeWidth="2.5" /><path d="M38 14c4 3 4 17 0 20M38 34l-3-3M38 34l3-3" fill="none" stroke="#FF5F1F" strokeWidth="2.5" strokeLinecap="round" /></svg>
            <h2>Turn your phone sideways</h2>
            <p>The city plays best in landscape.</p>
            <button type="button" className="btn btn-primary" data-testid="outside-rotate-anyway" onClick={() => { tryLandscape(); playAnyway(); }}>Play anyway</button>
          </div>
        </div>
      )}
      <style>{CSS}</style>
    </div>
  );
}

const CSS = `
body[data-outside] .escape-link { display:none !important; }
@media (pointer:coarse) { body[data-outside] #ask-wrap:not(.morph) { visibility:hidden; pointer-events:none; } }
.outside-root { position:fixed; inset:0; z-index:calc(var(--z-panel) + 3); background:#000; color:var(--bone,#e8dcc0); font-family:var(--font-display, system-ui, sans-serif); touch-action:none; user-select:none; -webkit-user-select:none; }
.outside-canvas { position:absolute; inset:0; width:100%; height:100%; display:block; cursor:grab; }
.outside-stick { position:absolute; left:20px; bottom:max(110px, env(safe-area-inset-bottom)); width:128px; height:128px; border-radius:50%; background:rgba(13,16,17,.55); border:2px solid #555b59; display:grid; place-items:center; touch-action:none; z-index:2; }
.outside-knob { width:52px; height:52px; border-radius:50%; background:rgba(255,95,31,.8); border:2px solid #ffb067; pointer-events:none; }
.outside-hb { position:absolute; left:14px; bottom:190px; min-width:44px; touch-action:none; }
.outside-carbtn.foot { bottom:140px; }
.outside-rotate { position:absolute; inset:0; z-index:9; display:grid; place-items:center; padding:20px; background:rgba(5,8,16,.94); text-align:center; }
.outside-rotate-card { display:grid; gap:12px; justify-items:center; max-width:320px; color:var(--bone,#e8dcc0); }
.outside-rotate-card h2 { margin:0; font:600 22px/1.25 system-ui, sans-serif; }
.outside-rotate-card p { margin:0; font:400 15px/1.45 system-ui, sans-serif; }
.outside-back { position:absolute; top:12px; left:12px; }
.outside-mute { position:absolute; top:12px; right:calc(12px + var(--btn-h) + 8px); z-index:3; padding:0; }
.outside-help { position:absolute; top:12px; right:calc(12px + 2 * (var(--btn-h) + 8px)); z-index:3; }
body:has(.outside-fly) #ask-wrap, body:has(.outside-map) #ask-wrap { visibility:hidden; pointer-events:none; }
.outside-taken.outside-racechip { animation-duration:5s; }
.outside-drive { position:absolute; left:50%; bottom:max(28px, env(safe-area-inset-bottom)); transform:translateX(-50%); display:grid; gap:10px; justify-items:center; text-align:center; font-size:13px; }
.outside-drive p { margin:0; padding:8px 16px; border-radius:999px; background:rgba(13,16,17,.7); }
.outside-pad .btn { min-width:var(--btn-h); touch-action:none; }
.outside-pad .btn:not(.btn-icon) { min-width:88px; }
.outside-pad-l { position:absolute; left:14px; bottom:130px; display:flex; gap:12px; }
.outside-pad-r { position:absolute; right:14px; bottom:130px; display:grid; gap:12px; }
.outside-card-kicker { margin:0; font-size:12px; color:#ffb067; }
.outside-card-line { margin:0 0 10px; font:400 14px/1.45 system-ui, sans-serif; }
.outside-job { position:absolute; top:62px; left:12px; max-width:min(340px, calc(100vw - 200px)); padding:8px 14px; border-radius:14px; font-size:13px; background:rgba(13,16,17,.8); border:1px solid #FF5F1F; font-variant-numeric:tabular-nums; }
.outside-job p { margin:0; }
.outside-job-t { font-weight:600; line-height:1.3; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.outside-job-d { margin-top:2px !important; font-size:12px; color:#ffb067; line-height:1.3; }
.outside-banner { position:absolute; left:50%; top:112px; transform:translateX(-50%); z-index:3; margin:0; padding:10px 22px; border-radius:16px; display:grid; gap:2px; justify-items:center; text-align:center; background:rgba(13,16,17,.9); border:1px solid #FF5F1F; pointer-events:none; max-width:calc(100vw - 32px); }
.outside-banner span { font-size:11px; letter-spacing:.12em; text-transform:uppercase; color:#ffb067; }
.outside-banner b { font:600 18px/1.25 system-ui, sans-serif; }
.outside-fly { position:absolute; inset:0; z-index:7; cursor:pointer; touch-action:none; }
.outside-flyskip { position:absolute; right:12px; bottom:max(24px, env(safe-area-inset-bottom)); min-width:88px; min-height:44px; }
.outside-root[data-fly] .outside-mini, .outside-root[data-fly] .outside-speed, .outside-root[data-fly] .outside-stick, .outside-root[data-fly] .outside-pad, .outside-root[data-fly] .outside-carbtn, .outside-root[data-fly] .outside-toasts { visibility:hidden; }
.outside-prompt { position:absolute; left:50%; bottom:max(28px, env(safe-area-inset-bottom)); transform:translateX(-50%); z-index:2; }
.outside-carkey { position:absolute; left:50%; bottom:max(28px, env(safe-area-inset-bottom)); transform:translateX(-50%); z-index:2; margin:0; padding:7px 16px; border-radius:999px; font-size:14px; background:rgba(13,16,17,.85); border:1px solid #555b59; white-space:nowrap; }
.outside-carkey.stack { bottom:max(76px, calc(env(safe-area-inset-bottom) + 58px)); }
.outside-taken { position:absolute; left:50%; bottom:max(132px, calc(env(safe-area-inset-bottom) + 114px)); transform:translateX(-50%); z-index:2; margin:0; padding:7px 18px; border-radius:999px; font-size:14px; background:rgba(13,16,17,.85); border:1px solid #FF5F1F; white-space:nowrap; pointer-events:none; }
.outside-carbtn { position:absolute; right:14px; bottom:252px; z-index:2; touch-action:none; }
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
.outside-speed { position:absolute; left:20px; bottom:max(24px, env(safe-area-inset-bottom)); margin:0; padding:6px 14px 7px; border-radius:12px; display:flex; align-items:baseline; gap:6px; background:rgba(13,16,17,.72); border-left:3px solid #FF5F1F; }
.outside-speed b { font:600 30px/1 system-ui, sans-serif; font-variant-numeric:tabular-nums; min-width:2.2ch; text-align:right; }
.outside-speed i { font:600 11px/1 system-ui, sans-serif; font-style:normal; letter-spacing:.12em; text-transform:uppercase; color:#aab0ae; }
.outside-toasts { position:absolute; left:50%; top:64px; transform:translateX(-50%); display:grid; gap:8px; justify-items:center; pointer-events:none; }
.outside-toast { margin:0; padding:8px 18px; border-radius:999px; font-size:15px; background:rgba(13,16,17,.85); border:1px solid #FF5F1F; white-space:nowrap; max-width:calc(100vw - 32px); overflow:hidden; text-overflow:ellipsis; }
.outside-map { position:absolute; inset:0; z-index:5; display:grid; place-items:safe center; padding:16px; background:rgba(5,8,16,.82); overflow:auto; }
.outside-map-body { display:flex; gap:20px; align-items:flex-start; max-width:1040px; width:100%; justify-content:center; }
.outside-map-canvas { width:min(640px, 62vw); height:auto; aspect-ratio:1200/915; border:1px solid #555b59; border-radius:16px; cursor:crosshair; touch-action:manipulation; }
.outside-map-side { width:280px; display:grid; gap:10px; }
.outside-map-side h2 { margin:0; font:600 15px/1.2 system-ui, sans-serif; color:#ffb067; }
.outside-map-side ul { list-style:none; margin:0; padding:0; display:grid; gap:8px; }
.outside-map-side .btn { width:100%; justify-content:flex-start; gap:10px; text-align:left; }
.outside-num { flex:none; width:22px; height:22px; border-radius:50%; background:#FF5F1F; color:#0b1222; font:700 13px/22px system-ui, sans-serif; text-align:center; }
.outside-num-place { background:#2aa9a0; }
.outside-places { grid-template-columns:1fr 1fr; }
.outside-map-note { margin:0; font:400 13px/1.4 system-ui, sans-serif; }
.outside-map-actions { display:flex; gap:10px; position:sticky; bottom:0; padding:8px 0; background:#080b14; box-shadow:0 24px 0 #080b14; }
.outside-row { display:flex; gap:8px; }
.outside-row .btn:first-child { flex:1; min-width:0; }
.outside-map-side .outside-jump { width:auto; flex:none; justify-content:center; padding:0 14px; }
.outside-map-side .btn:disabled { opacity:.5; cursor:default; }
.outside-wide { grid-column:1 / -1; }
.outside-fade { position:absolute; inset:0; z-index:8; background:#000; opacity:0; pointer-events:none; transition:opacity .15s ease; }
.outside-fade.on { opacity:1; transition-duration:.12s; }
.outside-race { position:absolute; top:12px; left:50%; transform:translateX(-50%); z-index:3; display:flex; align-items:center; gap:14px; padding:6px 8px 6px 16px; border-radius:999px; font-size:13px; background:rgba(13,16,17,.8); border:1px solid #FF5F1F; white-space:nowrap; }
.outside-race p { margin:0; display:flex; gap:6px; align-items:baseline; font-variant-numeric:tabular-nums; }
.outside-race span { font-size:11px; letter-spacing:.08em; text-transform:uppercase; color:#aab0ae; }
.outside-race b { font:600 15px/1 system-ui, sans-serif; min-width:4.6ch; }
.outside-race .btn { min-height:30px; height:30px; padding:0 12px; font-size:12px; }
.outside-racebtn { position:absolute; right:14px; bottom:306px; z-index:2; touch-action:none; }
.outside-race-card b { color:#ffb067; font-variant-numeric:tabular-nums; }
@media (max-width:640px) {
  .outside-back { top:10px; left:10px; }
  .outside-mute { top:12px; }
  .outside-mini { top:58px; right:10px; width:108px; height:108px; }
  .outside-speed { left:auto; right:10px; bottom:auto; top:252px; padding:4px 10px; }
  .outside-speed b { font-size:20px; }
  .outside-taken { bottom:max(190px, calc(env(safe-area-inset-bottom) + 170px)); }
  .outside-turn { top:209px; right:10px; font-size:12px; }
  .outside-route { top:172px; right:10px; max-width:190px; font-size:12px; }
  .outside-toasts { top:266px; }
  .outside-job { top:54px; left:10px; max-width:calc(100vw - 134px); font-size:12px; padding:5px 10px; }
  .outside-banner { left:10px; top:150px; transform:none; max-width:calc(100vw - 134px); padding:8px 14px; }
  .outside-race { top:92px; left:10px; transform:none; gap:8px; padding:4px 6px 4px 10px; font-size:12px; flex-wrap:wrap; border-radius:16px; max-width:calc(100vw - 150px); white-space:normal; }
  .outside-prompt { left:10px; right:136px; transform:none; top:104px; bottom:auto; }
  .outside-prompt .btn { width:100%; min-height:38px; height:auto; padding:6px 12px; font-size:13px; }
  .outside-panel-card h2 { font-size:19px; }
  .outside-map { place-items:start center; }
  .outside-map-body { flex-direction:column; align-items:center; }
  .outside-map-canvas { width:100%; }
  .outside-map-side { width:100%; }
  .outside-places { grid-template-columns:1fr; }
}
/* Narrow portrait (a tablet held upright): the list goes under the map, and the gear steps off the map. */
@media (max-width:839px) {
  body:has(.outside-map) .gfx-gear { visibility:hidden; }
}
@media (min-width:641px) and (max-width:839px) and (orientation:portrait) {
  .outside-map { place-items:start center; }
  .outside-map-body { flex-direction:column; align-items:center; }
  .outside-map-canvas { width:100%; }
  .outside-map-side { width:100%; max-width:640px; }
}
/* Landscape phones (915x412, 844x390): minimap and route top right, joystick bottom left, actions bottom right, speed and prompt bottom centre. */
@media (pointer:coarse) and (max-height:500px) {
  .outside-back { top:10px; left:10px; }
  .outside-job { top:62px; left:10px; max-width:min(300px, calc(100vw - 240px)); font-size:12px; padding:4px 10px; }
  .outside-banner { top:62px; left:50%; transform:translateX(-50%); max-width:none; }
  .outside-mini { top:62px; right:10px; width:96px; height:96px; }
  .outside-route { top:62px; right:116px; max-width:200px; font-size:12px; }
  .outside-turn { top:98px; right:116px; font-size:12px; }
  .outside-speed { left:50%; right:auto; transform:translateX(-50%); top:auto; bottom:10px; padding:2px 10px; }
  .outside-speed b { font-size:20px; }
  .outside-taken { bottom:112px; }
  .outside-toasts { top:10px; }
  .outside-prompt { left:50%; right:auto; transform:translateX(-50%); top:auto; bottom:62px; }
  .outside-prompt .btn { width:auto; min-height:44px; height:44px; padding:0 14px; font-size:13px; }
  .outside-stick { left:24px; bottom:20px; }
  .outside-pad-l { left:14px; bottom:14px; }
  .outside-pad-r { right:12px; bottom:12px; display:flex; }
  .outside-hb { left:auto; right:12px; bottom:68px; }
  .outside-carbtn { right:12px; bottom:124px; }
  .outside-racebtn { right:12px; bottom:176px; }
  .outside-race { top:10px; left:150px; right:226px; transform:none; max-width:none; flex-wrap:wrap; justify-content:center; row-gap:4px; border-radius:16px; }
  .outside-carbtn.foot { right:20px; bottom:20px; }
  .outside-drive { bottom:12px; }
  .outside-rotate-card { max-width:520px; }
  .outside-map-canvas { width:min(52vw, calc((100vh - 32px) * 1200 / 915)); }
  .outside-map { padding:12px 64px 12px 12px; }
  .outside-map-side { width:305px; grid-template-columns:minmax(0, 1fr); }
  .outside-places { grid-template-columns:1fr; }
  .outside-keys { grid-template-columns:auto 1fr auto 1fr; gap:4px 14px; font-size:13px; margin-bottom:10px; }
  .outside-intro-card .outside-intro-goal { margin-bottom:6px; font-size:13px; }
}
@media (prefers-reduced-motion: no-preference) {
  .outside-root { animation:outside-in .28s ease-out both; }
  .outside-canvas { animation:outside-reveal .9s ease-out both; }
  .outside-toast { animation:outside-toast 2.5s ease both; }
  .outside-taken { animation:outside-taken 1.9s ease both; }
}
@keyframes outside-toast { 0% { opacity:0; transform:translateY(-6px); } 10%,75% { opacity:1; transform:none; } 100% { opacity:0; } }
@keyframes outside-taken { 0% { opacity:0; transform:translate(-50%, 6px); } 12%,70% { opacity:1; transform:translate(-50%, 0); } 100% { opacity:0; transform:translate(-50%, 0); } }
@keyframes outside-in { from { opacity:0; } to { opacity:1; } }
@keyframes outside-reveal { 0%,30% { opacity:0; } 100% { opacity:1; } }
`;
