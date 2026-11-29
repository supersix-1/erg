---
id: C5
title: Touch controls for phones
milestone: M8
status: todo
who: agent
depends: [S0]
owns: [src/input/touch.js, src/input/touch.css, src/input/touchLayout.js, tests/unit/touch.test.js, tests/scenarios/touch.mjs]
---

# C5 — Touch controls for phones

## Goal
Make the game fully playable on a phone held sideways, with thumbs.

## Spec
`docs/SPEC.md` → "Controls and camera" → the *Touch* column and the two bullets under the table.

## Starting point
A rough version already exists (built early so Eric could test on his phone): `touch.js`, `touch.css`, `touchLayout.js`, `tests/unit/touch.test.js` and `tests/scenarios/touch.mjs`. It has drag-to-steer on the left half, on/off GAS and BRAKE pedals, and a Reset button. Build on it; keep its tests passing. Still missing: analog pedals, slide/camera/pause buttons, the reset button appearing only when upside down, fullscreen, landscape lock, the rotate overlay and tilt steering.

## Build
- Fill in `createTouch` in `src/input/touch.js`. Keep the `InputSource` contract; return `null` until the first touch so desktop is unaffected.
- Layout: the left half of the screen steers (drag left or right from where the thumb first lands). The right side has two pedals: throttle on the right, brake beside it on the left. Small buttons for slide (handbrake), camera and pause. A reset button that appears only when the vehicle is upside down.
- Everything is analog: steering by how far the thumb has moved; pedals by how high on the pedal the thumb is.
- Controls are big, mostly transparent, and inside the phone's safe areas (use the CSS `env(safe-area-inset-*)` values). Put the elements inside `game.overlay` with `pointer-events: auto`. Styles go in `touch.css`, imported from `touch.js`.
- Track each finger separately by its pointer id so both thumbs work at once.
- Export `enterFullscreenLandscape()`: ask for fullscreen and lock to landscape where the browser allows it. Call it on the first touch. iPhones do not allow either, so in portrait show a "rotate your phone" overlay instead.
- Optional tilt steering when `game.settings.get('tiltSteering')` is true (ask for motion permission on a tap, as iOS requires).
- Keep the geometry pure in `touchLayout.js` (`steerFromDrag(dx, tuning)`, `pedalValue(y, rect)`) for unit tests.

## Done when
- Unit tests for the pure helpers: drag distance to steer value with dead zone and clamp; pedal value from touch height.
- `tests/scenarios/touch.mjs` in a phone-sized touch page (`query` plus Playwright touch events): pressing the throttle pedal moves the vehicle; dragging on the left turns it; two fingers at once work; controls are inside the viewport. Picture saved.
- `npm run check` passes.

## Eric sees
Thumb controls on the phone, and the game fills the screen sideways.

## Not in this task
The title screen that will make the first tap (U1).
