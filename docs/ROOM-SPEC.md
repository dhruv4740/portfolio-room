# Room spec (frozen once the checklist passes)

The 3D room at `/room/`. Its job is to give someone from a job post something to play with, then send them to the work page or résumé. Anything not listed here is out of scope. Adding an object or interaction needs the owner's yes, and must pass the full checklist below.

## States
1. **Start.** Room at a three-quarter angle. Name, one short line, then one row of three buttons: "Sit down" (primary), "Take the tour" and "Résumé" (secondary). Dots on the computer, phone and résumé, with no labels until you hover one. No clock, no numbers, no other text. While the arrival camera move plays, one "Skip" pill shows top right and goes when the move ends.
2. **Seated.** Camera at the chair. Every object below can be clicked. One top-left pill ("Work and résumé"), a "Back" pill, an "Objects" pill, the Ask pill and the settings gear. One hint ("Type, or click anything on the desk") fades after about 5 s or on the first touch. Object labels show here.
3. **Holding or zoomed.** One object is up close. Back or Escape returns to Seated, never to Start.
4. **Tour.** About 60 seconds of fixed steps with one caption card and pause/next/close. Closing it leaves you Seated.

## Objects
| Object | Click does | Back goes to |
|---|---|---|
| Monitor | Zooms in; the desktop OS is usable | Seated |
| Keyboard | Typing goes to Ask, which opens maximised on the monitor and answers | Seated |
| Phone | Picks it up, screen at roughly half the viewport height; colour app icons open demos | Seated |
| Résumé | Picks it up flat to the camera and readable; scroll to zoom | Seated, sheet back on the desk |
| Awards card | Picks it up and reads it | Seated |
| Lamp, blinds | Toggles them | stays Seated |
| Coffee, headphones | Small action | stays Seated |

## Buttons
Every HTML control in the room uses the shared classes in `src/v3/tokens.css`. Same sans font, same height (40 px, 44 px on touch), fully rounded, same padding. `.btn-primary` is filled paper cream with dark ink. `.btn-secondary` is dark translucent with a 1 px cream border and cream text. `.btn-icon` is a 40 px circle (gear, close). No mono caps on buttons. New controls use these classes and add no button styles of their own.

## Visitor-facing names
The Fact or Cap app is called "Fact or Cap" everywhere a visitor sees it. "CrisisWatch" is only the repo name and URL.

## Phone layout (375 px)
- Start: one stacked block at the bottom, nothing else on screen.
- Tour: one caption card at a time. The Ask bubble is hidden while the tour runs.
- Nothing overlaps anything else.

## Budget
- A still image of the room within 1 s on a fast connection.
- Under 2.5 MB before the visitor can interact. The hands and the other per-interaction models load later.
- Normal quality: 16 ms or less per frame at 1440×900 on the owner's laptop. Low quality turns off the extras.

## Walkthrough checklist (every change, with a screenshot of each)
1. Start view at 1440×900: name, one line and three buttons only, no overlap with the desk. Also clean at 1024×640 and 800×600.
2. Sit down, then drag to look around.
3. Type "what did you build at blink" and press Enter: Ask is maximised and answers.
4. Escape from the monitor goes to Seated.
5. Phone: pick up, open one app, back. You are still seated.
6. Résumé: pick up, readable, back.
7. Awards: pick up, back.
8. Lamp and blinds toggle.
9. Tour from start to end, then close. You are seated.
10. Start view at 375×812, then the tour on a phone: one card at a time, no overlaps.
11. `?perfTier=low` loads and stays usable.
12. Cold load: network total and time to the still image recorded.

## Checklist automation
Run `BASE=<url> node scripts/room-walkthrough.mjs` to perform the walkthrough checklist above and save a screenshot per step.
