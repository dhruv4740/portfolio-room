# Decisions

History: `docs/HANDOFF.md`. Flags: `.claude/SITE-FLAGS.md`.

## Standing instructions
- Lead reasons, reviews, decides; code to `lean-worker`, lookups to `lean-reader`. One of each at a time; reuse a warm worker.
- Workers use worktrees in `C:\dev\projects\portfolio-room-worktrees\`, never the lead's checkout. Workers stop only the servers they start (by PID).
- Never commit to main. Branches `feat/ fix/ chore/ docs/`, never `claude/`. No attribution lines.
- Merge and production deploy need a fresh explicit yes each time. Preview deploys are free but ONE preview only (owner 2026-12-05): https://preview.dhruvkothari.pages.dev, built by the lead from a local merge of all open feature branches (worktree pf-preview); no per-branch aliases. Worker denied a permission: tell the owner.
- Lead looks at the site before briefing and reporting; interaction changes measured in motion; phone checks use touch emulation (pointer:coarse).
- Copy reads like a person: short sentences, no em dashes, no colon chains (Ask answers too).
- Featured holds only the owner's own projects.
- BasketProof private, never write in its folder. No contact, no LinkedIn, no spending, no adb. Project repos read/run-tests only; never read `C:\dev\_vault`.
- hello@dhruvkothari.com everywhere; Gmail never appears.
- Max out SEO and AEO. Visitor text shows no internal labels, teammate names or jargon. Greetings never reach the model.
- Content settled before re-index; one IndexNow request per deploy; purge zone after every deploy.
- `npm run build` modifies `public/casefiles/*.pdf`; never stage them unless their text changed.
- Owner 2026-12-05: lead may download free asset packs without asking. Downloads go to `portfolio-room-worktrees\assets-dl\`, CC0 only in the site.

## Decisions (with reason)
- Positioning: software engineer who builds growth tools (hero: "I'm a software engineer who builds growth tools. I also ship Android and web apps."). "Open now" to remote internships; Blink shown as January to October 2026 (owner 2026-12-08). "Third year" correct; BasketProof "still being rebuilt" line stays.
- Ask-card glow approved, do not touch. Turnstile stays `managed`.
- Proof card 18% / 7 demos / Top 5 / 2×. Owner 2026-12-08: never modify or suggest rewording the 18% / 489 stat. Featured: Blink, FocusLock, Expense Tracker.
- Résumé facts: owner built DarkSentinel's AI review step; "Top 5 finalist in its problem statement, Secure AI Software & Systems Hackathon 2026 (IIT Madras with BITS Pilani Goa)"; Blackout built mainly for OnePlus bypass charging; reply rate 41 of 228 (18%).
- Visitors see "Fact or Cap", never "CrisisWatch". FAQ answers in first person.
- Ask saved answers give context for every claim (Blink = YC startup; which server FocusLock dropped and why; hackathon named).
- Room entry: tour + explore cards, home 3D card under Résumé/Email (an interviewer missed the room). Shipped 2026-12-05.
- Outside = GTA-like game in features and fun, original look and names. Navigation is the base (owner loves it; improvements welcome). Projects open in-game. Carjacking yes (cartoon). Character at early-2000s open-world quality, original.
- v1 = city, landmarks, places, ramps/props, on-foot character, cars, carjacking, traffic, pedestrians. v2 = all phone work (phone outside, Camera, selfie, room/outside character parity). No Maps app ever (duplicates minimap).
- BasketProof stays on the phone and in the city (owner 2026-12-05).
- Character: Quaternius Ultimate Modular Men/Women (poly.pizza), CC0 files only (CC-BY women files excluded); no weapon clips; driver hidden in car.
- Ask free gate answers greetings/off-topic before the model.
- Owner feedback 2026-12-10 after playing the city: engine sounds like a lightsaber; character feel nothing like the open-world games it is modelled on; no hook or structure, nothing makes you want to drive; random bars/abstract shapes; map and map layout feel bad; crashes behave weirdly and happen too often. City feel now comes before phone (v2) work. Order: A feel (engine, crashes, clutter, character), B new layout + map, C intro and missions.
- "How this site was built" section dropped (owner questioned it, lead agreed).

## Settled facts
- Repo `dhruv4740/portfolio-room`; Pages `dhruvkothari`; zone `e42ac34366ff8e326ea6b2da2c474bf0` (changes via Cloudflare MCP).
- Wrangler logged in via OAuth (Edge Profile 1). Ask model path testable only on production.
- Search Console verified (DNS). Bing Webmaster set up, sitemap in, 17 URLs. Brave: #2 for the name, only home page indexed, no submit tool.
- Résumé source `resume/resume-draft.tex`. AI-bot blocks off; zone email obfuscation off.
- Answer engines: ChatGPT/Copilot via Bing, Claude via Brave, Google AI via Google.
- Another Dhruv Kothari (Postman engineer) competes for the name in US results.

## Rejected options (with reason)
- 3D Portfolio or hackathon projects in Featured. Mocks A-C; invisible Turnstile; zone TTL change; parallel workers.
- og-c and room-shot og images (weak). Bruno-style 3D-first main site (recruiters scan ~7s).
- Copying Vice City/Tommy look or branding. Real webcam for Camera.
- Model-based answer gate (costs a call, over-refuses).
- Quaternius Universal Base Characters (bare bodies, 122 MB).

## Current state
- Production = `main` e8828a1, deployed 2026-12-10 (owner gave standing yes for merges/deploys that day): PR 38 race + map Jump on top of PR 37 city round 2. Zone purged; no IndexNow (no page text changed). Prod verify-v3 44/44, verify-seo 457/457. Hand-driven lap still untested (browser screenshots blocked 2026-12-10).
- Parked: feat/outside-phone (pf-phone, b883876) phone overlay + Camera; untested on touch; resume after city feedback.
- Rounds A+B+C on preview 2026-12-11 (feat/city-missions ae04b24). Stack: PR 39 A -> 40 B -> 41 C -> 42 overnight fixes (overnight/20261211: route after race, peds round lamps, passenger entry 1.1 s, phone street name, crash body ease, drive-probe, engine render script + variants unshipped) -> 43 dead-code. Merge in order, squash. All await owner drive; prod needs fresh yes. Engine variants in pf-overnight/tmp-audio/variants, owner to pick.
- Owner 2026-12-11 evening: lead tests on its own without asking; in-game small choices are the lead's call (list them in the report); limits fine (~70-80% weekly left, resets Sunday); check free memory before heavy browser tests (laptop 15 GB shared). Lead chose: soften headlight patch; build pier.
- CC0 engine recordings not obtainable (opengameart 403); engine is procedural.
- Search Console 2026-12-09: 6 indexed, 3 new project pages unknown to Google; Request indexing needs owner yes. 91 impressions, 1 click, avg pos 9.9.
- Open for owner: sound never listened to; PR 13 do not merge; Request indexing yes/no.
