# AGENTS.md

Operational guide for any coding agent in this repo. Setup, commands,
invariants, traps. Narrative and rationale live in `docs/`.

**Start with [docs/HANDOFF.md](docs/HANDOFF.md)**: status, branches, open
problems and owner decisions. It is the only status document; don't add
another one. Update it at the end of a session. Where every project is
surfaced (work page, dhruvOS, phone): [docs/PROJECTS-MAP.md](docs/PROJECTS-MAP.md).

**Branches.** `main` is live (https://dhruvkothari.com, Cloudflare Pages
project `dhruvkothari`). Work happens on a `feat/`, `fix/`, `chore/` or `docs/` branch in a
worktree off `origin/main`. Merging to `main` happens only after the owner says yes.
The owner reviews visual changes on the preview URL after being told what changed and what
to look for. Nothing visible changes without the owner's explicit OK.

**Who works here.** Claude only: a lead session (plans, decides, reviews) plus lean subagents
(`lean-worker` makes changes and runs checks, `lean-reader` looks things up). They commit and push to
branches; the owner approves merges and visual changes. Old team, ownership and prompt documents are in
`docs/archive/` and are historical only.

**Direction.** The goal is a good portfolio that gets the owner an internship.
The recruiter path (the work page at `/`, `/resume/`, the escape link on `/room/`) comes first and
must stay light: no three.js, models or audio. The 3D room, phone apps and
laptop apps are the memorable part, and small fun details stay small: one
camera or animation beat each, no new subsystems. The one exception is the
outside scene ("Step outside"): an approved open-city driving game (owner,
2026-12-03). It lives in a lazy chunk (`src/v3/outside/`), so the work page and
recruiter path stay light. Photoreal graphics (GTA V or
RDR2 style realism) is not a goal. The room is set in Mumbai: the sky follows
IST and the weather is live (never snow).

## What this is

A personal portfolio (Dhruv Kothari). Its first job is to get an internship
screener to the facts fast; its second is to show the work through the room. One
content source drives two surfaces chosen at runtime by device capability:

| Surface  | Route    | Who gets it                                       | Source            |
|----------|----------|---------------------------------------------------|-------------------|
| `static` | `/`      | the default page, and anyone on a software GPU, saveData or a phone | `src/v3/work/` |
| `scan`   | `/room/` | desktop + real GPU                                | `src/v3/desktop/` |

There is no separate phone surface (`src/v3/mobile/` does not exist). Phones get `/`;
`?room=phone` opens the same desktop room on a phone (`src/v3/lib/capability.js`).

`/` is the work page (root `index.html`, React entry `src/v3/work/entry.jsx`, no router,
no three.js). `/room/` (`room/index.html`) is the HashRouter app in `src/v3/App.jsx`.
`/work` and `/work/` 301 to `/` (`public/_redirects`); old room links (`/?tour=1`,
`/#/...`) are forwarded to `/room/` by a head script in the root `index.html`.

The desktop surface is an **authored three.js room** — desk, monitor, keyboard,
notebook, chair, lamp, window — with an interior launchpad and seated exploration. Clicking the monitor travels the
camera into the screen and hands off to **dhruvOS**, a real OS-like environment
the user built, which keeps its state across visits.

`src/v3/` is the live app.

Stack: Vite 8 (rolldown), React 19, react-router-dom v7 (HashRouter), GSAP,
three.js, Playwright for verification.

## Setup

```bash
npm install
npm run dev
```

That's it. No asset download step. **If you find instructions anywhere telling
you to `curl` a `.splat` file, they are stale — ignore them.**

## Commands

```bash
npm run build     # production build; also generates the OS vendor libs, OS content.js and case-file PDFs
npm run dev       # vite dev server (editing only; not the test server)
npx wrangler pages dev dist --port 8799   # the test server: dist plus functions/ and a local D1
BASE=http://localhost:8799 node scripts/verify-v3.mjs
BASE=http://localhost:8799 node scripts/verify-recruiter.mjs
GPU=1 BASE=http://localhost:8799 node scripts/verify-back.mjs     # every way back, home and out
GPU=1 BASE=http://localhost:8799 node scripts/verify-basket.mjs   # also verify-expense, verify-blackout
GPU=1 BASE=http://localhost:8799 node scripts/verify-os-apps.mjs
GPU=1 BASE=http://localhost:8799 node scripts/verify-deeplinks.mjs
GPU=1 BASE=http://localhost:8799 node scripts/verify-tour.mjs
GPU=1 node scripts/report-frames.mjs <prefix>   # landing, seated, hands, window frames
BASE=http://localhost:8799 sh scripts/run-suites.sh   # the GPU regression suites, one line each
node scripts/build-apps.mjs darksentinel   # rebuild a real project UI into public/apps/
```

There is **no lint and no test script**; `npm run build` plus the Playwright harness
is the entire quality signal. The one documented test server is
`npx wrangler pages dev dist --port 8799` (the functions need it); always pass
`BASE=http://localhost:8799`, because some scripts still default to other ports
(4173, 4176) and would silently test another server. Local D1: apply `migrations/*.sql`
with `npx wrangler d1 execute dhruvkothari-analytics --local --file <file>`. The analytics
client reports only on production hosts, so exercise `/api/hit` with curl and `Host` and
`Origin` headers (see `scripts/test-hit.mjs`).
**On Linux**, prefix every Playwright script with the browser preload, which uses the installed Chrome and
OpenGL in place of the Windows-only D3D11 setting, and with the GitHub mock:

```bash
NODE_OPTIONS="--import ./scripts/_linux-browser.mjs --import ./scripts/_gh-mock.mjs" GPU=1 BASE=http://localhost:8799 node scripts/verify-v3.mjs
```

**Run Playwright suites with `GPU=1`** (real AMD iGPU through ANGLE).
Without it, software rendering starves input and clicks hang. Never trust a
SwiftShader frame for a visual claim. The dev server has run every suite so far;
also check a production build (`npm run build`, then the test server) before claiming a
release works, because the two use different JSX transform paths.

## Invariants

**The desktop scene is authored geometry, not photogrammetry.**
`cinematicLayout.js` exports `WORKSPACE` (built by `buildCinematicWorkspace.js`) with world-space `anchors` and `screen`
dimensions. Content anchors in `src/v3/content/index.js` stay normalised and map
onto it. Do not write raw world coordinates into the content file.

**`WORKSPACE.screen` is load-bearing.** The camera-travel target and the
monitor's clickable plane both derive from it. Changing the monitor's geometry
means changing `screen` in the same edit.

**Shadows are static on purpose.** `shadowMap.autoUpdate = false` with a
one-time `needsUpdate`. Furniture and lights don't move, so camera motion must
not re-render the shadow map. Preserve this when adding lights.

**Vanilla three.js, not react-three-fiber.** `WorkspaceStage.jsx` owns its own
renderer and loop. Don't "modernise" it.

**One accent, no gradients.** `--signal: #FF5F1F`, used for exactly one thing
per view. `src/v3/tokens.css` has no `--gradient-*` token, deliberately. The
*room* is warm and naturalistic — that contrast against the `--void` background
is intended. Don't recolour the room to match the UI chrome.

**dhruvOS state persists.** `DhruvOSScreen.jsx` holds a same-origin iframe
bridge that survives exit and re-entry. Don't remount it on phase change.

**Real project UIs are built from their repos, not redrawn.** `apps/<name>/` is
a copy of the project's source with a mock layer replacing its backend (each
has a `PORTFOLIO.md` listing every changed file); `node scripts/build-apps.mjs`
writes the static output to `public/apps/<name>/`, which is committed so the
portfolio build never needs the app's toolchain. A window is
`iframeApp({...})` from `public/os/shell/iframeApp.js`. Recipe and readability
floor: `docs/archive/PROMPT-R8-GEMINI.md`. Never edit the source repos.

**Android browser demos may be faithful reconstructions** (owner-approved).
Keep them close to the original UI and label them honestly. The phone's
readable stage uses a 390px CSS width, while its projected surface remains
540×1200. The 3D loop pauses while the stage is open. See
`docs/archive/CINEMATIC-STUDIO.md` for presentation and manual app-refresh details.

**One way back everywhere.** `PhoneScreen.jsx` draws the phone's status bar and Back/Home strip; each phone
app calls `registerBack(fn)`, and `fn` returns true when it handled the press. The order is dialog,
previous screen, phone home, exit, and Escape follows it too. "Back to portfolio" sits top left, "Back to
room" top right. Inside
`/room/`, browser Back goes one level back too (`useRoomHistory.js` keeps one extra history entry); on
the monitor it closes the front dhruvOS window first, while Escape leaves the monitor. `verify-back.mjs` asserts this: add a case for any new screen.

**Hand meshes are generated assets.** After changing topology or the neutral
bind pose, run `node scripts/build-hand-assets.mjs` and commit both local
`public/models/hands-v1.bin*` files. Browser startup normally loads the binary,
not the procedural fallback.

**Keep the work page (`/`) lightweight.** No three.js or 3D scene in its initial load; the
hover/focus intent prefetch of the room link is in `src/v3/work/prefetchRoom.js`; there is no timed idle prefetch.
`verify-v3.mjs` asserts this.

## Traps

- **Headless Chromium reports a SwiftShader software GPU**, so
  `resolveSurface()` correctly routes it to `/` (the work page). To test the 3D scene you
  must set `localStorage['v3:surface-override'] = 'scan'` via `addInitScript`
  *before* page load. If a surface test "fails," check the pin before touching
  `src/v3/lib/capability.js` — the fallback is intended and is asserted as its
  own case.
- **Clicking a projected `.anchor-marker` button is not the same as clicking the
  monitor mesh.** Both paths must work. Tests that only exercise the button
  prove less than they appear to.
- **rAF cadence is not GPU frame time.** The telemetry readout measures
  submission interval. Under software rendering it will look terrible and mean
  nothing. Do not convert it into an FPS claim. **Real-GPU headless runs are
  possible on this machine**: `chromium.launch({ channel: 'chromium', args:
  ['--use-angle=d3d11', '--ignore-gpu-blocklist'] })` reports the AMD iGPU and
  exposes the GL timer query; `scripts/measure-gpu.mjs` and `GPU=1 node
  scripts/shots-hands.mjs` use it. The HUD's GPU MS row is the number to trust.
- **Headless Chromium does not reliably paint a nested iframe** (a real project
  UI inside a dhruvOS window). Assert on frame text, not visibility, and take
  visual proof on the GPU path or in a real browser.
- **Static exports hydrate late in headless.** The HTML is there before React
  is; a click before hydration does nothing. `verify-real-apps.mjs` waits for it.
- **Dead v1/v2 code is gone** (`src/game`, `src/lab`, `src/components` and the rest). Do not bring it back.
  Precedent: a stale `manualChunks` entry was force-emitting a dead 514KB chunk.
  The former lab gallery and its HTML files are removed. The four retained
  sketches are dependency-free OS apps in `public/os/apps/` and are registered
  in `public/os/shell/registry.js`.
- **The Gaussian-splat direction is gone** (the placeholder was a shoe and the
  owner rejected it). Do not restore it; capture/splat rules in archived docs
  do not apply.
- **The seated figure's head is invisible but real geometry.** Raycasts must
  skip `model.figure.root` or every click from the seat hits the hair.

## Git

- Never commit to `main`/`master`; merge to `main` only after the owner says yes.
  Branch names are `feat/`, `fix/`, `chore/`, `docs/`; big bets get their own branch. Deploy to the `preview`
  branch only (`wrangler pages deploy dist --project-name dhruvkothari --branch preview`).
- Conventional Commits, subject under 72 chars, no trailing period.
- Commit per logical unit and push to the working branch. Remote `origin` is the public
  `dhruv4740/portfolio-room` (not the unrelated `dhruv4740/portfolio`).
- No attribution or co-author lines.

## Working style the user expects

- Conclusion first. No filler, no flattery, no restating the request.
- Smallest change that achieves the goal. No speculative abstractions.
- **Do not overstate verification.** The user has called this out before. Say
  what passed, what failed, and what you did not test. A partial run is not a
  passing suite.
- State what is measured vs. inferred. "I don't know" is a complete answer.
- Anything skipped or stubbed gets a named line in the final report.
- The user dislikes long waits and redundant checks. One clean
  verification run, fix, one confirming run — not a probe loop.
- Never fabricate project links, metrics or evidence. Those come from the user.
- **Green suites don't prove an interaction feels right.** The suites check
  state. Any change to a hand grip, camera move, timing or held object needs a
  frame sequence or recording reviewed by eye before it's called done.
- The owner is present. Work in small reviewed steps, not long autonomous runs.

## Where the project repos are

On the Linux machine (the old Windows paths under `C:\dev` map to `~/dev`):

- FocusLock, Expense Tracker, Blackout, Cellbook: `~/dev/projects/<name>`
- HexFence: `~/dev/collab/hexfence`
- BasketProof: private. Never publish its code, file names, local path or a repo link. Another agent may
  be working there, so never write in it.
- DarkSentinel: a team repo; no copy on this machine.
- Never read the `_vault` folder (secrets).
- Agents may read these and run their tests. Never commit, push or delete there.
  Never copy secrets files, teammates' personal data, datasets or model files
  into this repo.

## Map

```
src/v3/
  App.jsx               HashRouter for /room/; surface resolves by capability, #/work leaves for /
  tokens.css            design system — every other file pulls from here
  content/index.js      single source of truth for all three surfaces
  lib/capability.js     resolveSurface(), override + intro-seen localStorage keys
  desktop/
    Scan.jsx            composes stage + chrome; owns phase machine
                        (room / preparing / entering / inside / leaving)
    WorkspaceStage.jsx  renderer, orbit, raycast, projected markers, camera travel
    cinematicLayout.js  true-scale room: every dimension, WORKSPACE anchors + screen
    buildCinematicWorkspace.js  builds the room from cinematicLayout.js
    afterHours.js       materials, baked lighting, rain, steam, dust, probes
    roomAtmosphere.js   night graphics pass: city plane, lamp halo and pool, monitor
                        spill, wall/floor tint; no new lights; off on the low tier
    sceneDirector.js    the cold open (arrival shot)
    seatedHands.js      first-person hand rig: palm, jointed fingers and thumb,
                        forearm; POSES and HAND_REST drive grips in WorkspaceStage
    DhruvOSScreen.jsx   persistent same-origin iframe bridge to dhruvOS
    cameraRig.js        flyTo (GSAP power3.inOut), idle drift, project()
    musicPlayer.js      the one shared song player (room, headphones, monitor)
    cinematicRoomInteractions.js  movable desk objects: lamp, coffee, awards,
                        drawer, pen, blinds, headphones, window
    phoneTextures.js    canvas textures for the phone's home and lock screens
  (public/os/apps/*.js  monitor apps: one per project, Skills, Music Player;
                        darksentinel.js is an iframeApp() entry for the real UI)
  (public/os/shell/iframeApp.js  window wrapper for a built project UI)
apps/<name>/            copied project source + mock layer + PORTFOLIO.md
public/apps/<name>/     its static build (committed; scripts/build-apps.mjs)
  work/Work.jsx         the work page served at /, no WebGL
  ui/                   Telemetry, AnchorPanel, ScanIntro, CommandPalette (Ctrl/Cmd+K)
  lib/loadProgress.js   real load progress (boot bar, room-detail bar)
  lib/mumbai.js         IST sky + Open-Meteo weather (?sky=, ?weather= overrides)
  lib/githubActivity.js public GitHub events on the monitor idle screen
docs/                   HANDOFF (status), DESIGN, ASSET-REGISTER, PROJECT-MATERIAL
docs/archive/           superseded prompts, team docs and handoffs (historical)
scripts/verify-v3.mjs   Playwright harness
scripts/shots-hands.mjs every hand grip as a frame + wrist angles (GPU=1 for the real GPU)
scripts/verify-reduced-hands.mjs  reduced-motion: each action lands held at once
scripts/verify-real-apps.mjs  each real project UI opens, renders and navigates in its window
scripts/measure-gpu.mjs real-GPU frame cost per tier, standing/seated, hands on/off, DPR sweep
scripts/shots-void.mjs  standing-view frames for the void decision (?void=studio|block)
scripts/probe-phone-scale.mjs  rendered size of the held phone's 540-px surface
scripts/build-apps.mjs  builds apps/<name>/ into public/apps/<name>/
```
