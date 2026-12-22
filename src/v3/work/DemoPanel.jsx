// The live demo beside /work's reading column: a project's real web UI (its
// static build under /apps/<name>/) or its Android app on a phone. Nothing here
// touches three.js; the phone UI is loaded only when a phone demo opens.
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';

const PhoneScreen = lazy(() => import('../desktop/PhoneScreen.jsx'));

// A full-screen overlay: the page behind it takes no focus, so Tab stays on the overlay.
export function useInertBehind(ref) {
  useLayoutEffect(() => {
    const behind = [];
    for (let el = ref.current; el && el !== document.body; el = el.parentElement) {
      behind.push(...[...el.parentElement.children].filter((node) => node !== el && !node.inert));
    }
    behind.forEach((node) => { node.inert = true; });
    return () => behind.forEach((node) => { node.inert = false; });
  }, [ref]);
}

// Which projects can be tried, and how. FocusLock has a Windows half and an
// Android half.
export const DEMOS = {
  focuslock: [
    { kind: 'web', label: 'Windows app', src: '/apps/focuslock/', minWidth: 900 },
    { kind: 'phone', label: 'Android app', app: 'focuslock' },
  ],
  expense: [{ kind: 'phone', label: 'Android app', app: 'expense' }],
  basket: [{ kind: 'phone', label: 'Android app', app: 'basketproof' }],
  blackout: [{ kind: 'phone', label: 'Android app', app: 'blackout' }],
  darksentinel: [{ kind: 'web', label: 'Dashboard', src: '/apps/darksentinel/' }],
  crisiswatch: [{ kind: 'web', label: 'Web app', src: '/apps/crisiswatch/' }],
  fraud: [{ kind: 'web', label: 'Dashboard', src: '/apps/fraud/' }],
};

// A desktop-only build (fixed sidebar, no media queries) is laid out at its
// minWidth and scaled down to fit a narrower panel instead of being clipped.
function WebDemo({ demo, title, onClose }) {
  const body = useRef(null);
  const frame = useRef(null);
  // The demo's own title bar buttons (FocusLock) ask the host to close.
  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow || event.data?.source !== 'dhruvOS') return;
      if (event.data.type === 'app-close' || event.data.type === 'app-hide') onClose();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onClose]);
  // Keys pressed inside the frame never reach this window, so listen in there too.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const onLoad = () => {
    setLoaded(true);
    const win = frame.current?.contentWindow;
    try {
      // The frame's navigation must not add history entries, or one Back/close only steps inside the demo.
      win.history.pushState = (...args) => win.history.replaceState(...args);
      win.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        // Looked at before the app reacts: it may close its own dialog first.
        // .fixed.inset-0 is how the CrisisWatch verdict card (no dialog role) covers the page.
        const dialog = [...win.document.querySelectorAll('[role="dialog"], [aria-modal="true"], dialog[open], .fixed.inset-0')]
          .some((node) => {
            const style = win.getComputedStyle(node);
            return node.getClientRects().length && style.visibility !== 'hidden' && style.pointerEvents !== 'none';
          });
        setTimeout(() => { if (!dialog && !event.defaultPrevented) closeRef.current(); });
      }, true);
    } catch { /* cross-origin: leave it */ }
  };
  const [fit, setFit] = useState(null);
  // Some builds (DarkSentinel) take seconds to boot; show that it is loading
  // instead of a blank dark panel.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => setLoaded(false), [demo.src]);
  useLayoutEffect(() => {
    const el = body.current?.parentElement;
    if (!demo.minWidth || !el) return undefined;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight;
      setFit(w && w < demo.minWidth ? { scale: w / demo.minWidth, w, h } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [demo.minWidth]);
  const style = fit
    ? { width: demo.minWidth, height: fit.h / fit.scale, flex: 'none', transform: `scale(${fit.scale})`, transformOrigin: '0 0' }
    : undefined;
  return (
    <div ref={body} className="work-demo-stage" style={fit ? { width: fit.w, height: fit.h, overflow: 'hidden' } : { width: '100%', height: '100%' }}>
      <iframe ref={frame} key={demo.src} className="work-demo-frame" src={demo.src} title={title} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals" style={style} onLoad={onLoad} />
      <p className="work-demo-wait" aria-live="polite" style={loaded ? { opacity: 0, pointerEvents: 'none' } : undefined}>{loaded ? '' : `Loading ${title}…`}</p>
    </div>
  );
}

function PhoneDemo({ app, onClose }) {
  // PhoneScreen listens for this on mount; a child's effects run first, so
  // the listener is in place by the time this fires.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('phone:open-app', { detail: { app } }));
  }, [app]);
  return <PhoneScreen mode="stage" embedded interactive onExit={onClose} />;
}

export default function DemoPanel({ project, demo, onSelect, onClose, backLabel = '← Back to portfolio' }) {
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  useInertBehind(panelRef);
  useEffect(() => { closeRef.current?.focus({ preventScroll: true }); }, [project.id]);
  const demos = DEMOS[project.id];
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const choices = demos
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !item.minWidth || width >= item.minWidth);
  const showSwitch = choices.length > 1 || (choices.length === 1 && choices[0].item !== demo);
  useEffect(() => {
    const onKey = (event) => {
      // A phone demo handles Escape itself (one step back first).
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('.work-demo .phone-screen')) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside ref={panelRef} className="work-demo" aria-label={`${project.name} live demo`} data-testid="work-demo" data-demo-kind={demo.kind}>
      <header className="work-demo-head">
        <button ref={closeRef} type="button" className="mono work-demo-action" onClick={onClose}>{backLabel}</button>
        <div className="work-demo-heading">
          <p className="mono work-demo-kicker">LIVE DEMO · SAMPLE DATA</p>
          <h2 className="work-demo-title">{project.name} <span>{demo.label}</span></h2>
        </div>
        <div className="work-demo-actions">
          {showSwitch && (
            <div className="work-demo-switch" role="group" aria-label="Choose demo">
              {choices.map(({ item, index }) => (
                <button key={item.label} type="button" className="mono work-demo-action" aria-pressed={item === demo} onClick={() => onSelect(index)}>{item.label}</button>
              ))}
            </div>
          )}
          {demo.kind === 'web' && (
            <a className="mono work-demo-action" href={demo.src} target="_blank" rel="noopener noreferrer">NEW TAB ↗</a>
          )}        </div>
      </header>
      <div className="work-demo-body">
        {demo.kind === 'web' ? (
          <WebDemo demo={demo} title={`${project.name} ${demo.label}`} onClose={onClose} />
        ) : (
          <Suspense fallback={<p className="mono work-demo-loading">LOADING THE PHONE…</p>}>
            <PhoneDemo app={demo.app} onClose={onClose} />
          </Suspense>
        )}
      </div>
    </aside>
  );
}
