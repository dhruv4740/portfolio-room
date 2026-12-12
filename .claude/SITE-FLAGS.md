# Site flags (lead's view, updated 2026-12-02)

Open items about the site as a whole, most important first. Each says measured, read, or opinion.
Decisions live in `DECISIONS.md`. Items closed since 2026-11-15 are listed at the end.

## Open

1. **Overhaul is on preview, not production.** Read: chore/preview-overhaul live at preview.dhruvkothari.pages.dev (2026-12-02); main is still PR 28. Waiting on owner review and three merge yeses.
2. **The live Ask box on preview branches is unverified.** Measured: locally Ask says "Could not reach the server" (no `/api`). Check the room keyboard path and the work page on preview with a few typed questions.
4. **No real phone test of the room.** Read: all phone checks are emulated 375 to 390 px. Touch driving outside, tour cards and the graphics gear are untested on a device.
5. **Share image.** Read: og-c and the room shot were both rejected; current og status should be re-checked against the "Software engineer" title.
6. **Older test scripts.** Read: `scripts/perf-audit/cold.mjs`, `shots-studio.mjs`, `sweep-surfaces.mjs`, `verify-studio.mjs`, `verify-v3.mjs` still use the removed `desktop-projects` start button.
7. **Traffic.** Read: Google ranks the name #1 US, #3 India (2026-11-28). `/stats` by source still not reviewed. Opinion: distribution beats more design rounds once the room work ships.
8. **Tour label mismatch.** Measured in a tour screenshot: the window title says "CrisisWatch · demo data" over the Fact or Cap app and the caption says CrisisWatch. Owner to confirm the name.
9. **Domain auto-renew** (bought 2026-11-10 for one year): unknown.

## Closed since 2026-11-15
- Email obfuscation turned off zone-wide 2026-12-02; hello@ is plain in live HTML.
- Redesign live (production `main` = PR 28).
- Room-phone BasketProof wording matches the 2D overlay (checked 2026-12-02).
- "Ask pill covers the monitor footer" and phone overlaps: fixed on `fix/room-start`, overlap script passes at four sizes.
- Housekeeping: five stale worktrees removed 2026-12-02 (see overnight report).
- Being fixed on `feat/seo-aeo-1202` 2026-12-02: three.js on `/`, Back needing two presses for Ask, hero LCP.
