// Static entry for /work/. No router and no three.js: this page is what a
// recruiter's shared link, a no-WebGL device, or a slow connection lands on.
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import Work from './Work.jsx';
import { prefetchRoom } from './prefetchRoom.js';
import { initAnalytics } from '../lib/analytics.js';

prefetchRoom();
initAnalytics();
import(/* @vite-ignore */ '/os/shell/ask-pill.js').then((m) => m.mountAskPill()).catch(() => {});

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
