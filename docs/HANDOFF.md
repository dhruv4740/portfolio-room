# Handoff

The single status document. Commands, invariants and traps: [AGENTS.md](../AGENTS.md).
Last updated 2026-12-22. The previous version, with the history behind older items, is
[archive/HANDOFF-2026-11-01.md](archive/HANDOFF-2026-11-01.md).

## Where things are

- **Now:** `main` is at `e8828a1` (PR #38). Open: PRs #39 to #43 (city, stacked) and #44 (home page),
  all waiting for the owner. Branch `overnight/20261222` contains all of them plus the site-wide pass
  below; it is pushed, not merged and has no PR. #13 is an old mock-up, do not merge.
- **Preview** shows this branch since 2026-12-22 (wrangler is signed in on the Linux machine).
- **The room is not frozen** (owner, 2026-12-22). The room, the city and the race are active work.
- **Graphics settings:** gear top right in the room. Details: [GRAPHICS.md](GRAPHICS.md).
- **Team:** a lead session plus lean subagents (see AGENTS.md).
- **Branch names:** `feat/`, `fix/`, `chore/` or `docs/` only. The owner does not want
  `claude/...` branches; rename any session-generated branch before pushing or opening a PR.
- **Production:** last deploy recorded here is `543a552` (PR #26, 2026-11-29); check before assuming
  a later one. https://dhruvkothari.com (canonical). Repo `dhruv4740/portfolio-room`
  (public). Never commit to `main`; branch, then merge after the owner's yes. No automated test
  suite or CI exists: releases are a build plus a page-load check.
  - PR #24: résumé fixes; hackathon named "Secure AI Software & Systems Hackathon 2026 (IIT
    Madras with BITS Pilani Goa)"; new share image `public/og.jpg` (name card with desk drawing)
    and alt text; "LLM" replaced with plain wording in visitor text.
  - PR #25: college names back in the home proof caption, the DarkSentinel badge and the
    résumé header.
  - PR #26: room graphics pass in `src/v3/desktop/roomAtmosphere.js`: night city plane, lamp
    halo and pool, monitor spill, warmer walls, darker floor. No post-processing, no new lights;
    skipped on the low tier; night only. `?debug` exposes `window.__roomAtmosphere.toggle()`.
    Measured about 21 ms on vs 18.5 ms off (mid tier, 1440x900).
- **Contact:** `hello@dhruvkothari.com` everywhere.
- **SEO:** per-project pages, generated JSON-LD, sitemap, llms files. After a production deploy
  run `node scripts/indexnow.mjs --from-live`.
- **Deploys** come from a separate worktree. `npm run build` rewrites `public/casefiles/*.pdf`:
  never stage those (`git checkout -- public/casefiles` after building).
- **Hosting:** Cloudflare Pages project `dhruvkothari`, direct upload (no Git
  integration, so deployments cannot be retried; every change needs a fresh deploy).
  - Preview: `npx wrangler pages deploy dist --project-name dhruvkothari --branch preview --commit-dirty=true`
    → https://preview.dhruvkothari.pages.dev
  - Production: same with `--branch main`, **only after a fresh explicit yes from the owner**.
  - **After every production deploy, purge the zone cache** (Cloudflare API `POST /zones/e42ac34366ff8e326ea6b2da2c474bf0/purge_cache`, `{"purge_everything":true}`, or dashboard Caching > Purge Everything). Unhashed files under `/os/` (e.g. `os/shell/ask-pill.js`) are edge-cached for 4 hours (`max-age=14400`) and `dhruvkothari.com` kept serving an old copy of them after the 2026-11-18 deploy, so the new hero Ask card did nothing (preview and pages.dev were fine). Check with a browser `fetch` of the file against the repo copy, not curl; curl got the right file.
  - Build production from a clean worktree at `origin/main` with its own `npm ci`. Never
    junction `node_modules` into a worktree: `git worktree remove --force` deletes the target.
- **Domain (shipped 2026-11-11):** `dhruvkothari.com` (Cloudflare Registrar, zone
  `e42ac34366ff8e326ea6b2da2c474bf0`, Free plan) and `www` are attached to the Pages project as
  proxied CNAMEs to `dhruvkothari.pages.dev`; canonical/OG/sitemap/robots use the apex
  (`.env.production`). Remote D1 migration `0003_hits_src.sql` is applied (`hits.src`).
  Email Routing is on: rule `ccdb93142c4140a2a6f4d4241a8c7d7d` forwards
  `hello@dhruvkothari.com` to the owner's Gmail (destination already verified). Redirect rule
  `d80f01b6d9e4451794f17768c16bbfd6` (ruleset `36dedbfa85fa499999f798fa8cba2504`) 301s `www` to
  the apex keeping path and query. pages.dev redirects to dhruvkothari.com (301, path and query
  kept) since 2026-11-15; preview host unaffected. The Turnstile widget
  "dhruvkothari.pages.dev Ask" lists all three hosts. Zone Bot settings are all off (AI bot
  protection, managed robots.txt, Bot Fight Mode); Security Level is `medium`.
- **Pages variables** (all stored as `secret_text`, production): `GROQ_API_KEY`,
  `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `RESEND_API_KEY`, `STATS_TOKEN`, `ASK_SALT`,
  `TURNSTILE_SECRET`, `TURNSTILE_SITE_KEY`; optional `HIT_VISITOR_CAP` (per-visitor daily
  `/api/hit` cap, default 60). Preview has `STATS_TOKEN`, `ASK_SALT` and the two
  Turnstile ones (no AI keys, so preview Ask always gives saved answers).
  **Trap:** `wrangler.toml` is the config source of truth, so every deploy deletes
  dashboard/API `plain_text` variables. Store new ones as `secret_text` or add `[vars]`.
- **Turnstile** widget "dhruvkothari.pages.dev Ask" (managed mode, covers subdomains) guards
  `/api/ask` since 2026-11-02. Verified 3/3 in a visible Chrome (Groq answered). A hidden or
  non-painting browser pane fails it. Analytics so far: 2 challenges on 2026-11-06, neither
  solved; too few to judge. Off switch: delete `TURNSTILE_SECRET` and redeploy.
- **D1** `dhruvkothari-analytics` (binding `DB`): `hits` and `hit_rate` (the `/api/hit`
  limiter, `migrations/0002_hit_rate.sql`, applied to remote 2026-11-08).
- **Checkouts:** on Linux, `~/dev/projects/portfolio-room` with worktrees in
  `~/dev/projects/portfolio-room-worktrees/`. The rest of this item describes the old Windows machine:
  the main checkout `C:\dev\projects\portfolio-room` (was
  `...\random sites\portfolio` on the Desktop before the repo moved) is the lead's checkout; its untracked owner files (art candidates, an old
  `resume/resume.tex` Gmail draft) must not be cleaned. The résumé source is
  `resume/resume-draft.tex` plus `resume.cls` from `C:\dev\scratch\pf-resume-build`, built with
  tectonic.
  The worker uses its own worktree under `.claude/worktrees/`. `pf-docs` and `pf-roomspeed`
  were removed 2026-11-10; `pf-release` is pending removal by the owner; `pf-truescale` is
  detached and still holds owner files (mockups/redesign, HANDOFF-PROMPT, PNGs): don't clean it.
  Worktrees live in `C:\dev\projects\portfolio-room-worktrees\`.
- **Routes:** `/` work page (root `index.html`, `src/v3/work/entry.jsx`, no three.js);
  `/room/` 3D room (`room/index.html`, HashRouter `src/v3/App.jsx`); `/resume/`;
  `/work*` 301 → `/`; old room links (`/?tour=1`, `/#/...`) forwarded to `/room/` by the
  root head script. Phones go to `/` unless `?room=phone`. Analytics paths split on
  2026-11-01 ([ANALYTICS.md](ANALYTICS.md)).
- **Build:** `npm run build` regenerates `public/os/vendor/*`, `public/os/shell/content.js`
  (both git-ignored) and the case-file PDFs (tracked; commit only when text changed).
  Never commit `tmp-measure/`. CRLF files: `Scan.jsx`, `Work.jsx`, `index.html`,
  `perfGovernor.js`, and in practice most tracked source and docs (check with `file` before
  editing).
- Every project and where it shows: [PROJECTS-MAP.md](PROJECTS-MAP.md).

## Approved work queue (owner, 2026-11-08)

1. **Security** (from the 2026-11-01 audit): shipped 2026-11-08 (PR #8).
   - `/api/hit`: same-origin check (Origin, else Referer) plus a per-visitor daily cap in D1
     (not KV: the KV free plan allows 1,000 writes/day, shared with Ask). Fails open.
   - Enforcing CSP, `X-Frame-Options: SAMEORIGIN` and HSTS (no preload) in `public/_headers`.
     `script-src` keeps `'unsafe-inline'` (inline scripts in the pages and ~190 in the static
     app exports), so it limits sources, not injection. Functions responses don't get `_headers`.
   - Room markers' `aria-label`s now match their visible text.
   - **Contact:** 3 real sends on 2026-11-08 were saved to KV but Resend returned 403, so
     nothing was emailed. `contact.js` now logs Resend's error body. Cause unconfirmed (likely
     the Resend account address differs from `CONTACT_TO`); owner to check. A real sender
     needs a verified domain.
2. **Résumé PDF.** Shipped; source and build are under "Where things are". Font is TeX Gyre
   Termes: Times New Roman breaks `;` text extraction. Tectonic:
   `C:\Users\hp\AppData\Local\Programs\tectonic\tectonic.exe`.
3. **Option A (phone room): dropped for now.** Revisit with real traffic data. Phones get `/`
   with an opt-in `?room=phone` (option C, shipped).
4. **Multi-page redesign** (home, case-study pages, résumé): approved direction, see "Positioning
   and redesign" below. A mock-up goes on preview for owner approval before anything goes live.
5. **Room:** active again (the 2026-11 freeze ended).
6. **Cellbook demo:** planned.
7. **Eco Water / EFarm:** removed everywhere on 2026-11-13 by owner decision (project, EFarm
   experience entry, ESP32 / Raspberry Pi skill; room, OS, Ask, llms.txt, crawlable HTML).
8. **`?from=` visit-source tracking:** shipped (PR #10). Tags in use: `linkedin`, `github`,
   `resume`.

## Positioning and redesign (owner, 2026-11-11)

- **Positioning:** a software engineer who builds growth tooling. Open to remote software
  engineering AND growth engineering internships from December 2026 (exams 18 Nov to 3 Dec).
  Blink growth numbers stay prominent.
- **Redesign:** new single-column layout in the same visual language; multi-page (home,
  case-study pages, résumé); mock-up on preview and owner approval before live. The whole site
  should feel like a showpiece while staying fast to scan. The Ask box is a deliberate wow
  feature: keep the glow, give it a proper place, never demote it to a plain section. The room
  stays behind one labelled link.
- **Blink:** show what each tool does, a pipeline diagram, sole developer, technical decisions
  and the public totals (489 emails, 18% replies, 650 creators). Never creator names or emails,
  email text, internal dashboards, money or company code.
- **Projects:** BasketProof stays private (case-study page, no repo link). DarkSentinel reads
  "Top 5 finalist" on the site and résumé. VAYU Drishti is left off; revisit if its V4 model
  lands. HexFence is added as a project, no award claim. Case studies use "trade-offs", not
  "what I'd do differently".
- **LinkedIn:** the owner plans two posts (ETHGlobal now; portfolio launch in December). Agents
  take no LinkedIn actions.
- **Team note:** cross-session briefs to the worker can be held when the lead's and worker's
  permission modes differ; the lead must confirm a turn started rather than wait on a note.

## Roadmap (2026-11-11)

**Mock-up verdicts.** B rejected. A acceptable but wastes desktop width. C (Ask-first opening)
liked, but the résumé is too hard to reach. **D is the current favourite, not yet approved for
build**: wide canvas, name block with a solid Résumé button on the left, Ask card with glow on
the right, proof row full width, project rows with always-visible screenshots. Mocks are single
static files on preview with no PRs; keep future mocks that cheap.

**Owner's design note.** Two columns were never the problem with the old page. The execution
was: button placement, inconsistent button styles and sizes, hierarchy.

**Before 18 Nov (exams 18 Nov to 3 Dec), owner:** update the LinkedIn headline and profile link
to `https://dhruvkothari.com/?from=linkedin` and the GitHub link to `?from=github`; ETHGlobal
post; message the Blink manager about the show list; approve the résumé draft
(`C:\dev\scratch\pf-resume-build\resume-draft.tex`; HexFence does not fit on one page).

**During exams:** rebuild home in the approved direction; case-study pages (FocusLock, Blink
pipeline, BasketProof, DarkSentinel, HexFence) drafted from `PROJECT-MATERIAL` for owner
correction; link-preview images; contact-form sender on the new domain; Search Console and Bing
(owner sign-in).

**From 4 Dec:** launch post with `?from=launch`; read by-source stats weekly.

## Still the owner's call (ask once, only these)

- **Using `dhruvkothari.com`:** still open: zone security features (WAF, Bot settings), a real
  Resend sender (Email Routing only receives; sending needs a verified Resend domain), Search
  Console, HTML résumé, llms.txt, and checking the Web Analytics site hostnames.
- Behaviour-changing speed work (below).

## Owner decisions on record (never re-ask)

- Hands are not a concern. Don't list hand regressions, poses or hand checks as open items.
- `dk-dev` Pages project: deleted long ago.
- "Fact or Cap" stays as the CrisisWatch card name. Eco Water / EFarm was removed
  everywhere on 2026-11-13 by owner decision (earlier: card removed 2026-11-11; C++ chip closed).
- Public role label is "Software engineer" (2026-11-13).
- Résumé draft approved 2026-11-13.
- Mock D approved as structure only; colour and buttons still to iterate.
- Delegation now uses lean subagents instead of the worker session.
- Each project runs as its real UI with simulated data; phone apps on the phone, web apps on the monitor.
- Room: bare walls, awards on the desk, notebook is a blank page. Night only.
- Project order by depth: FocusLock, Expense Tracker, Basket Price lead.
- Copy: Basket Price neutral; CrisisWatch framed around its fixed-model constraint. The
  Reddit growth copilot is kept and may be shown (replaces the old "never shown" line; it is
  the `reddit` entry in `blinkTools`, `src/v3/content/index.js`). The word "recruiter" never
  in visible copy. Never fabricate links or metrics. The AEO citation-comparison finding is
  never shown.
- Scoped out: multiplayer, Gaussian splats. Per-project case-study pages are no longer parked.
- Cellbook is 2026 (owner, 2026-11-08). The Blackout calls-and-alarms claim is treated as
  verified (owner, 2026-11-08).
- Nothing visible is removed or changed without the owner's permission.

## Open problems (not approved; propose, don't start)

- **Room load on slow networks.** On Chrome's "Slow 4G" preset (≈1.4–1.6 Mbps, ≈560 ms
  latency, closer to bad 3G) the room appears after 30.7 s; ~5 MB at that speed is ~25–28 s
  of transfer alone. At 10 Mbps it's 6.6 s, on a fast line 4.4 s. The work page at `/` is
  light. `handSurface.js` awaits the 1.58 MB hand binary at module scope; deferring it would
  save ~7 s on Slow 4G but changes behaviour (needs the owner's OK).
- **Shader compile stall** on first load (ANGLE D3D11); longest pause now 0.6–1.1 s around
  23–24%. Arrival intro ~25 ms/frame for 7–8 s on an integrated GPU. First monitor entry has
  one ~500 ms frame (option: mount the OS iframe in the background; owner's call).
- **Phones:** landscape OS windows are cramped (FocusLock, Projects); Ask panel opening had
  long frames at 4× CPU throttle; Turnstile not tested on a real phone.
- Tried and dropped (measured 2026-11-01): KTX2 textures (bigger), parallel room fetches
  beside the hand file (no gain), shrinking the lamp/fixture GLBs (already Draco; never
  meshopt them).

## Housekeeping (no decision needed)

- `scripts/run-suites.sh` runs the GPU suites against port 8799 (2026-12-22). `verify-panels` and `verify-game`
  test `?panel=` and `?game`, which no longer exist, so they check nothing. GitHub's unauthenticated API 403s after 60 requests/hour; use `_gh-mock.mjs`.
- Remove merged worktrees/branches and `dist-ab/`, `dist-old/`, the garbled-name file in
  `pf-truescale` once nothing needs them.

## Testing

Serve a build with `npx wrangler pages dev dist --port 8799` (the only test server), then
`BASE=http://localhost:8799` for the suites: `verify-v3` (45), `verify-mobile`, `verify-recruiter` (44), `verify-deeplinks`
(13, needs `GPU=1`), `verify-keyboard`, `verify-os-apps` (5), `test-ask`, `test-hit` (plain `node scripts/test-hit.mjs`).
Suites check state,
not feel: camera, timing and interaction changes need frames reviewed by eye. CSP violations
do not reach Playwright console events or the Chrome extension console: check them with a
`securitypolicyviolation` listener added via `addInitScript`.

## Site-wide pass, 2026-12-22 (branch overnight/20261222)

- **Ways out:** one Back / Home / Exit pattern across phone, monitor, demos and room.
- **Phone demos:** BasketProof, Expense Tracker and Blackout rebuilt to match the current apps, FocusLock
  Android updated. Sample data is invented and dated relative to today.
- **Web demos:** F-Shield opens on an analysed sample file and flags rows with simple browser rules, not the
  real model. Fact or Cap answers four prepared claims and says so for anything else. DarkSentinel runs finish.
  Made-up quotes and guarantees are gone from F-Shield, and "Trusted by" from Fact or Cap (owner approved).
- **City:** the race is on the map with a Jump button, wrong-way guidance, a controls panel (H), Race again.
- **Room:** the Résumé link goes to `/resume/`, the tour stops on any input, one control bar when seated.
- **Pages:** "Try it" on project pages (`/?demo=<id>`), résumé page restyled, new tour video, dark 404.
- **Not tested:** real phones, Safari, Firefox.
- **Droppable commits if the owner dislikes them:** city lighting 249e59e and bf1ed36, résumé restyle 37a01c4.
- **Open:** browser Back inside the room leaves the room instead of going one screen back; lamp, blinds and
  headphones give little feedback; phone and coffee have no desk marker; no pictures for HexFence,
  Fact or Cap, F-Shield, Cellbook and Blink.

## Outside characters

On foot, enter and exit cars (F), carjack, traffic and pedestrians live in `src/v3/outside/` (`characters.js`, `people.js`, `traffic.js`).
Assets in `public/outside/chars/` come from `node scripts/build-chars.mjs <packs dir>` (CC0 allowlist inside). Lazy-loaded when outside starts.
`scripts/outside-walkthrough.mjs` covers it, with per-tier draw-call limits (base + 25).

## Reference docs

[DESIGN.md](DESIGN.md), [ASSET-REGISTER.md](ASSET-REGISTER.md),
[PROJECT-MATERIAL.md](PROJECT-MATERIAL.md), [PROJECTS-MAP.md](PROJECTS-MAP.md),
[PERF-AUDIT.md](PERF-AUDIT.md), [ASK.md](ASK.md), [CONTACT.md](CONTACT.md), `archive/` (historical).

## 2026-12-11 city and overnight notes

City rounds A, B and C are PRs 39, 40 and 41. They are stacked, were merged in order, and all wait for the owner's drive.

The overnight branch `overnight/20261211` fixed the job route after a race, pedestrians stepping round lamp posts, the passenger entry time (now 1.1 s) and the street name on the phone corner map. It also added a crash body-ease that leaves the physics unchanged.

`scripts/drive-probe.mjs` drives scripted manoeuvres like a person and flags oddities. Run it with a preview server up: `GPU=1 BASE=http://localhost:8812 node scripts/drive-probe.mjs [outDir]`. Use `ONLY=wall30,ramp` to run a few. Strips go to `tmp-shots/overnight/laps` by default.

`scripts/render-engine.mjs` renders the engine to WAVs offline, with three alternative sound sets (deeper V8, raspy 4-cylinder, muffled street car) for the owner to compare. Run `node scripts/render-engine.mjs <outDir>`. The shipped sound is unchanged.

`chore/dead-code-20261211` (commit 65aae1b) removed 2 files and 4 exports. Its 1440 and 390 tiers were not run because of memory.

Known gaps:
- The full all-tier run on the final overnight commit was killed for low memory. On 2026-12-16 it ran in a cloud container
  with no GPU (SwiftShader, about 50 to 300 ms a frame, so the sim runs at 15 to 60 % of real time). verify-v3 44/44 and the
  room walkthrough passed. In the city tiers every failure was timing or tier dependent, or failed the same way on PR 41's tip
  in the same container. Frame time, draw calls, walk speed and car physics were not measurable there. A real-GPU all-tier
  run is still owed.
- Stacked squash merges: after squashing a PR, put the next one on `main` with
  `git rebase --onto origin/main <previous PR's old tip> <branch>` (or merge `main` into it) before merging, or GitHub
  shows conflicts in the outside files. Simulated on 2026-12-16: each step applies cleanly and the end tree equals PR 43's head.
- The driving camera has no building clip.
- Choices made without the owner on 2026-12-16 (unattended run):
  - The headlight soften commit (549e861) was already on this branch; the owner believed it existed only on the old laptop.
    Left as is, not reverted or redone: the owner decides which version stays.
  - The walkthrough crash fix went on this PR, not PR 39: it is test-only, this PR owed the tier run, and it avoided
    rewriting four branches.
  - No Lighthouse edits: every remaining finding was a sandbox artifact, already fixed by PR 44, or marginal
    (a phone video poster, about 30 KB). Adding edits to PR 44's files would only cause conflicts.
  - Stack branches were not rebased; that is left for merge time (see above).
- The pier was skipped.
