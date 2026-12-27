// Preload for the Playwright scripts on Linux: they ask for the 'chromium' channel with the Windows-only
// D3D11 backend. This uses the installed Chrome and OpenGL instead, so the real GPU is used.
//   NODE_OPTIONS="--import ./scripts/_linux-browser.mjs" GPU=1 BASE=http://localhost:8799 node scripts/verify-v3.mjs
import { chromium } from 'playwright';
if (process.platform === 'linux') {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = (opts = {}) => launch({
    ...opts,
    channel: 'chrome',
    args: (opts.args || []).map((a) => (a.startsWith('--use-angle=d3d11') ? '--use-angle=gl' : a)),
  });
}
