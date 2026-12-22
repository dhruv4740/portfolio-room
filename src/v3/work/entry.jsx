// Static entry for /work/. No router and no three.js: this page is what a
// recruiter's shared link, a no-WebGL device, or a slow connection lands on.
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import Work from './Work.jsx';
import { prefetchRoom } from './prefetchRoom.js';
import { initAnalytics } from '../lib/analytics.js';

prefetchRoom();
initAnalytics();
// The Ask pill (two unhashed, no-cache scripts) stays off the startup path: it loads when the browser is idle, or at the
// visitor's first input, whichever comes first. The hero Ask card waits for it (askFromHero retries for 3 s).
let askLoaded = false;
const ASK_EVENTS = ['pointerdown', 'keydown', 'focusin', 'touchstart'];
const loadAsk = () => {
  if (askLoaded) return;
  askLoaded = true;
  ASK_EVENTS.forEach((t) => removeEventListener(t, loadAsk, true));
  import(/* @vite-ignore */ new URL('/os/shell/ask-pill.js', location.origin).href).then((m) => m.mountAskPill()).catch(() => {});
};
ASK_EVENTS.forEach((t) => addEventListener(t, loadAsk, { capture: true, passive: true }));
if ('requestIdleCallback' in window) requestIdleCallback(loadAsk, { timeout: 2500 });
else setTimeout(loadAsk, 1500);

const app = (
  <StrictMode>
    <Work />
  </StrictMode>
);
const mount = document.getElementById('root');
// The build prerenders the first screen into #root: hydrate it so the painted nodes stay put.
if (mount.hasAttribute('data-prerendered')) hydrateRoot(mount, app);
else createRoot(mount).render(app);
// The hidden crawler copy of the page is only for clients that never run this script.
document.getElementById('ssr-seo')?.remove();
