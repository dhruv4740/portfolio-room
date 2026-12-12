# Portfolio Room — improvement review

**Date:** 2026-12-11  
**Reviewer:** GPT‑6.2 Astra (high reasoning)  
**Scope:** Static source, tests, and docs. Suggested checks below were not run. File paths are relative to this project.

## What to keep

Keep the fast work/résumé path and make the optional 3D room the memorable second step.

## What to improve

- **P1 — Correct the proof and centralize availability.** The homepage puts 18% next to 489 emails (`src/v3/work/Work.jsx:569`), while the case study says 41 of 228 contacted creators replied (17.98%, rounded to 18%) and 489 emails were sent (`src/v3/content/index.js:83`). Verify the arithmetic rather than implying the underlying campaign records were audited. The current availability language is present in the content model, footer, and metadata (`src/v3/content/index.js:15–19`, `src/v3/work/Work.jsx:1166`, `index.html:20–32`). Once the owner chooses the public wording, keep the home, résumé, generated text and Ask answers consistent. Check the built pages for the old line before publishing.

- **P2 — Have one authoritative demo test list.** `src/v3/work/DemoPanel.jsx:10–20` includes Blackout, but the review script omits it from both work and phone lists and catches failures without failing the run (`scripts/review-demos.mjs:12–14,54,66`). Derive a matrix from the registry; for each demo, test open → correct app → close → return focus in desktop and phone layouts. Fail the check if a required demo fails. Keep using the embedded-app smoke check (`scripts/verify-real-apps.mjs:9–20,41–56`) and make asset refresh explicit (`scripts/build-apps.mjs:18–24`; `package.json:9`).

- **P2 — Keep keyboard focus in the résumé dialog.** It moves focus to Close and handles Escape, but the underlying page can stay in the tab order (`src/v3/work/Work.jsx:674–698`). Verify Tab and Shift+Tab stay inside and closing restores focus to the opener.

The demo checks should cover the embedded Fact or Cap, DarkSentinel, FocusLock Windows and F-Shield interfaces, plus the separate in-site phone demos.
