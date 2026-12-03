# Room graphics: presets, Auto and the settings panel

Code: `src/v3/desktop/perfGovernor.js` (levels, Auto controller, FPS cap),
`src/v3/ui/GraphicsSettings.jsx` (gear + panel), `afterHours.setFx` / `roomAtmosphere.setEnabled` (the levers).

## Measured cost of each feature

Seated view, 1440x900 at devicePixelRatio 1.25, real GPU (AMD Radeon Graphics iGPU, ANGLE D3D11, headless
Chromium with `--use-angle=d3d11`). Median GPU ms per rendered frame from the GL timer query while dragging
to look, pixel ratio pinned, 2 interleaved runs, baseline 6.5 ms. Noise is about +/-0.2 ms.

| Feature | ms saved | Visual cost of dropping it |
|---|---|---|
| Pixel ratio 1.25 -> 1.0 | 1.5 | Slightly softer edges and text on the 3D scene |
| Pixel ratio 1.25 -> 0.8 | 2.6 | Visibly soft |
| Atmosphere (window city, lamp halo and pool, monitor spill) | 0 to 0.4 | Large: the lit window and lamp glow are the mood |
| Hands and body | 0.1 | Large: seated view loses the hands |
| Contact shadows (desk) | 0 to 0.1 | Medium: objects float on the desk |
| Baked lightmaps | 0 to 0.2 | Large: walls go flat (recompiles shaders) |
| Night env probe (reflections) | 0 | Small: dimmer sheen on the monitor, keyboard, lamp (recompiles shaders) |
| Coffee steam | 0 | Tiny |
| Shadow maps | n/a | Already off on every tier (baked light and contact shadows carry the look) |
| Post-processing | n/a | None exists in the room |
| MSAA | n/a | Fixed when the renderer is created, not switchable at runtime |
| Rain | n/a | Never turned on (weather is clear) |

On this GPU only pixel ratio changes frame time measurably; the other levers are within noise. They are
still ordered by cost against visual contribution because weaker GPUs pay more for per-pixel work.

## Presets

| Level | Pixel ratio cap | Features | Seated GPU ms (this GPU) |
|---|---|---|---|
| High | 1.25 | everything | 6.5 |
| Medium | 1.1 | no coffee steam | 5.4 |
| Low | 0.85 | no steam, contact shadows, atmosphere, env probe (as the old `?perfTier=low`, plus contact shadows) | 3.8 |

`?perfTier=low|mid|high` pins a level for the session, Auto off, nothing written to storage.
Stored choices: `v3:quality` (auto|high|medium|low), `v3:fps-cap` (auto|60|30), `v3:fps-hud` (Show FPS).
The old `v3:perf-tier` key still pins a level when `v3:quality` is unset.

## Auto

Start level: software renderer Low, integrated or mobile GPU Medium (Low with 4 GB or less memory or
save-data), discrete GPU High, small screens at most Medium.
Controller: budget is 16.7 ms (33.3 ms under the 30 cap). Rolling average of the last 40 rendered frames
(max of CPU and GPU ms) over budget for 2 s steps down one notch: pixel ratio in 0.15 steps to 0.8, then
High -> Medium -> Low. Under 60 percent of budget for 5 s steps back up (features first, then pixel ratio).
A step down within 30 s of a step up doubles the next up hold (to 60 s max), so it cannot oscillate.
Nothing changes while the camera is travelling, a held object or phone is in hand, or any tween runs.
Only the Low step recompiles shaders (env probe); every other step is a visibility or pixel-ratio change.

## FPS cap

Auto renders every display refresh (idle scenes drop to half rate as before), 60 and 30 skip refreshes so
120/144 Hz panels land near the cap. Under the 30 cap the idle half-rate is not applied.
Test hooks: `window.__perfGovernor.debugBudget(ms)`, `.debugCostPad(ms)`, `.getChanges()`.
