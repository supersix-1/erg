---
id: U1
title: Title screen
milestone: M12
status: todo
who: agent
depends: [C5]
owns: [src/ui/ui.js, src/ui/title.js, src/ui/ui.css, tests/scenarios/title.mjs, scripts/smoke.mjs, tests/scenarios/README.md]
---

# U1 — Title screen

## Goal
Open on a simple title screen over the live desert: the name, and one prompt to start.

## Spec
`docs/SPEC.md` → "Build order" step 12 (title screen); "Controls and camera" (fullscreen and landscape lock on start).

## Build
- `ui.js` is the system already in `src/systems.js`. It creates the menu layer inside `game.overlay` and owns which screen is showing. Styles in `ui.css`, imported from `ui.js`. Plain HTML and CSS; no framework.
- `title.js`: the word ERG, large and spare, over the running game with the camera slowly orbiting the parked skiff (use the orbit camera mode if it exists; otherwise leave the chase view). One line: "Press any key" or, on touch devices, "Tap to start".
- Starting does three things: hides the title, calls `enterFullscreenLandscape()` on touch devices, and lets input through (audio starts itself on first input).
- While the title is showing, driving input is ignored: set `game.inputLocked = true` and have it respected in one place (add the field to the `Game` typedef and say so in your notes).
- `?skipTitle=1` in the URL skips the title. Add it to the default query in `scripts/smoke.mjs` and to `tests/scenarios/README.md` so every existing scenario keeps working.
- Keyboard and controller accessible: Enter, Space or any button starts.

## Done when
- `tests/scenarios/title.mjs` (without `skipTitle`): the title is visible at start; W does not move the vehicle; pressing a key hides the title; then W drives. Picture saved at phone and desktop sizes.
- All other scenarios still pass.
- `npm run check` passes.

## Eric sees
A proper front door for the game.

## Not in this task
Settings and pause menus (U2).
