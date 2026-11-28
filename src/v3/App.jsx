// ============================================================================
// v3 app shell.
//
// One content source, two surfaces (phones go to /work, or the room with ?room=phone):
//   scan   — the modeled 3D room
//   static — no WebGL2 / software GPU / data-saver: straight to /work
//
// HashRouter so it deploys to any static host with no rewrite rules.
// Every surface is lazy so the fast path never downloads the 3D bundle.
// ============================================================================

import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import './tokens.css';
import { resolveSurface, roomBlockReason, forceRoom } from './lib/capability.js';
import { reportProgress, subscribeProgress } from './lib/loadProgress.js';

// The scan bundle is one weighted task; the hand bake reports its own bytes.
const Scan = lazy(() => {
  reportProgress('bundle', 0, 1_000_000);
  return import('./desktop/Scan.jsx').then(m => { reportProgress('bundle', 1_000_000, 1_000_000); return m; });
});
const CommandPalette = lazy(() => import('./ui/CommandPalette.jsx'));

/** Minimal first paint. Never a blank screen — see ScanIntro's same rule. */
function Booting() {
  const [progress, setProgress] = useState(0);
  useEffect(() => subscribeProgress(s => setProgress(p => Math.max(p, s.progress))), []);
  return (
    <div className="boot-root">
      <style>{`
        .boot-root {
          position: fixed; inset: 0;
          display: flex; flex-direction: column; gap: 14px; align-items: center; justify-content: center;
          background: var(--void);
        }
        .boot-bar { width: 220px; height: 2px; background: #1d2122; overflow: hidden; }
        .boot-bar i { display: block; height: 100%; background: var(--signal, #d9d4c7); transform-origin: left; transition: transform .2s; }
        .boot-root p {
          font-family: var(--font-mono);
          font-size: var(--t-data);
          letter-spacing: var(--track-data);
          color: var(--dim);
          font-variant-numeric: tabular-nums;
          min-width: 26ch;
          text-align: center;
        }
      `}</style>
      <p>LOADING THE ROOM · {Math.round(progress * 100)}%</p>
      <div className="boot-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>
    </div>
  );
}

/** /work is a static page (the root index.html, served at /), not a route in this app. Old
 *  /#/work links and the no-WebGL surface both land there with a real load,
 *  so the router and the 3D chunks are never part of the recruiter path. */
function GoToWork() {
  useEffect(() => { window.location.replace('/'); }, []);
  return null;
}

// Shown instead of a silent bounce to the home page when the room can't run.
const NO_ROOM = {
  'no-webgl': { line: "This browser has 3D graphics turned off, so the room can't open.", anyway: false },
  software: { line: 'This browser is drawing graphics without the graphics card, so the room would be very slow.', anyway: true },
  'save-data': { line: 'Data Saver is on, and the room is about a 5 MB download.', anyway: true },
};
const TIP = 'To fix it, open your browser settings, search for "graphics acceleration", turn it on and restart the browser.';

function NoRoom({ reason }) {
  const copy = NO_ROOM[reason];
  // The HTML loading screen only leaves when the room is ready, which never happens here.
  useEffect(() => { document.getElementById('front-door')?.remove(); }, []);
  return (
    <main className="noroom" data-testid="no-room">
      <style>{`
        .noroom { position: fixed; inset: 0; display: grid; place-items: center; padding: 24px; background: var(--void, #0d0f12); color: #f4efe6; font-family: var(--font-sans, system-ui, sans-serif); }
        .noroom div { max-width: 440px; }
        .noroom h1 { font-size: 28px; margin: 0 0 14px; font-weight: 600; }
        .noroom p { color: #b9b2a6; line-height: 1.5; margin: 0 0 12px; }
        .noroom .acts { display: flex; gap: 18px; align-items: center; margin-top: 24px; flex-wrap: wrap; }
        .noroom a.noroom-go { display: inline-block; padding: 14px 24px; border-radius: 999px; background: #f4efe6; color: #15120e; font-weight: 600; text-decoration: none; }
        .noroom button { background: none; border: 0; color: #b9b2a6; text-decoration: underline; cursor: pointer; font: inherit; padding: 0; }
      `}</style>
      <div>
        <h1>The 3D room can't open here</h1>
        <p>{copy.line}</p>
        {reason !== 'save-data' && <p>{TIP}</p>}
        <div className="acts">
          <a className="noroom-go" href="/">See my work instead</a>
          {copy.anyway && <button type="button" onClick={forceRoom}>Open it anyway</button>}
        </div>
      </div>
    </main>
  );
}

function Home() {
  // Resolved once per load. A visitor who overrides surface reloads the page,
  // so there is no need to react to live media-query changes here.
  const surface = useMemo(() => {
    const s = resolveSurface();
    // Overlap the hand bake with the scan bundle download. This runs during
    // render because <Scan> suspends, so Home's effects would not run until
    // the bundle had already arrived. ?hands=authored loads its own later.
    if (s === 'scan' && !new URLSearchParams(window.location.search).get('hands')) {
      import('./desktop/handAssets.js').then(m => m.prefetchHandAssets('hands-v1')).catch(() => {});
    }
    return s;
  }, []);

  if (surface === 'static') {
    const reason = roomBlockReason();
    return reason ? <NoRoom reason={reason} /> : <GoToWork />;
  }
  return <Scan />;
}

export default function App() {
  return (
    <HashRouter>
      <Suspense fallback={null}><CommandPalette /></Suspense>
      <Suspense fallback={<Booting />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/work" element={<GoToWork />} />
          {/* Deep links into the room; Scan consumes them once it is ready. */}
          {['/os/:app', '/phone', '/phone/:app', '/about', '/contact', '/room/:object'].map(path => (
            <Route key={path} path={path} element={<Home />} />
          ))}
          {/* Old v2 deep links land somewhere sensible rather than blank. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
