---
id: C3
title: Landing shake and the extra camera views
milestone: M5
status: done
who: agent
depends: [C2]
owns: [src/camera/shake.js, src/camera/cinematicCam.js, src/camera/orbitCam.js, tests/unit/shake.test.js, tests/scenarios/camera-modes.mjs]
---

# C3 — Landing shake and the extra camera views

## Goal
Add impact to landings with a short camera shake, and add two more views: a low cinematic camera by the tread and a free orbit camera for screenshots.

## Spec
`docs/SPEC.md` → "Controls and camera" → *Landing shake*, *Other views*.

## Build
- `shake.js`: a "trauma" value from 0 to 1 that decays over time. Shake offset and tilt scale with trauma squared, driven by smooth noise (not random jumps). `vehicle:landing` adds trauma scaled by `impactSpeed`. Add a tiny constant rumble that grows with speed. Register it with `game.cameraRig.addEffect`.
- Respect the player's preference: no shake at all when `game.settings.get('cameraShake')` is false.
- `cinematicCam.js`: low, close to one tread, looking forward along the vehicle, slight lag.
- `orbitCam.js`: circles the vehicle; drag with the mouse or a finger to orbit, wheel or pinch to zoom; never goes under the sand.
- Register both with `game.cameraRig.register`. **C** cycles chase → cinematic → orbit.
- Numbers in `tuning.camera`.

## Done when
- Unit tests: trauma decays to zero; offset is zero at zero trauma; offset magnitude never exceeds the configured maximum; with shake disabled the offset is always zero.
- `tests/scenarios/camera-modes.mjs`: pressing C three times visits three different mode names and returns to chase; in every mode the camera is above the sand; pictures saved for each mode.
- `npm run check` passes.

## Eric sees
A thump through the camera on hard landings, and two new views on the **C** key.

## Not in this task
Motion blur (R3). The settings menu switch for shake (U2).

## Notes

**What was built.** `src/camera/shake.js` holds the shake maths as pure functions (`smoothNoise`, `traumaFromLanding`, `addTrauma`, `stepShake`, `shakeOffset`) and `createCameraShake(game)`, which listens for `vehicle:landing`, registers an effect with `game.cameraRig.addEffect`, and publishes `game.cameraShake = { trauma, add(amount) }`. `shake.js` also holds `createCameraExtras(game)`, the one system of this task (see "Shared files touched"): it registers the two extra views with the rig and then starts the shake. Trauma (0 to 1) jumps by an amount in proportion to `impactSpeed` (nothing below 3 m/s, the full amount at 12 m/s) and drains at a steady `shakeDecay` per second, so a shake really ends. The picture is slid sideways and up/down and tilted by trauma squared times the maxima, following smooth noise, plus a tiny constant rumble that grows with speed; the total is capped so it can never exceed `shakeMaxOffset` or `shakeMaxTiltDeg`. With `game.settings.get('cameraShake')` false nothing moves and no trauma is kept. After shaking, the effect lifts the camera back up if it dipped, so the shake never leaves it lower above the sand than the view had it (or lower than `minClearance`); this is what keeps the chase scenario's "above minClearance" check true while rumbling. `src/camera/cinematicCam.js` (`createCinematicCamMode`, a camera-rig view like `chaseCam.js`, not a system) is a low view 3 m to the right of the vehicle and 1.5 m behind its centre, looking forward and a little across; it turns with the vehicle with lag (`cineHeadingRate`), widens at speed, follows jumps, and never goes under `cineMinClearance`. `src/camera/orbitCam.js` (`createOrbitCamMode`, also a plain view) circles the vehicle: drag (mouse or one finger) to circle and tilt, wheel or two-finger pinch to zoom, never under the sand (`orbitMinClearance`), starts in a three-quarter view from behind-right and circles slowly by itself until the first drag or zoom. C cycles chase, cinematic, orbit and back.

**Shared files touched.**
- `src/tuning.js`, section `camera`: added `shakeMaxOffset`, `shakeMaxTiltDeg`, `shakeFrequency`, `shakeDecay`, `shakeLandingMinSpeed`, `shakeLandingFullSpeed`, `shakeLandingTrauma`, `rumbleOffset`, `rumbleTiltDeg`, `rumbleSpeed`, `rumbleFrequency`, the `cine*` values and the `orbit*` values.
- `src/types.js`: added the `CameraShake` typedef and `Game.cameraShake` (additions only).
- `src/systems.js`: one import and one line, `createCameraExtras`, right after `createCameraRig`. Only one line is allowed, so the three parts of this task share one system: `createCameraExtras` (in `shake.js`) registers the "cinematic" view and then the "orbit" view with `game.cameraRig.register` (their order is the order C cycles through them, straight after "chase"), then starts the shake. `cinematicCam.js` and `orbitCam.js` are plain camera-rig views, the same way C2's `chaseCam.js` is the chase view for `cameraRig.js`, so no system imports another system's file (the architecture rule). An earlier version of this branch used three systems and three lines; that broke the one-line rule and was collapsed.
- Not touched: `src/debug/hooks.js` (the scenario reads `window.__erg.game` directly), `docs/ARCHITECTURE.md` (not mine; it could gain one line saying that `game.cameraShake` exists and that extra camera views are registered with `game.cameraRig.register`).

**Tests.** `tests/unit/shake.test.js` (58 tests). It also holds the tests for the cinematic and orbit views and for the orbit controls (a fake canvas receives mouse, wheel and two-finger events), because it is the only unit-test file this task owns. Shake: noise stays in -1..1 and never jumps; trauma decays to exactly zero and drains the same at 30 and 120 fps; the offset is exactly zero at zero trauma and standstill; it is zero whenever shake is off; its size never exceeds the configured maximum (also when the rumble is configured bigger than the maximum); it scales with trauma squared; the rumble is tiny, grows with speed and is zero at rest; the system adds trauma on landings and never pushes the camera lower above the sand (flat and sloping sand); `createCameraExtras`, run on the real camera rig, makes C go chase, cinematic, orbit, chase, tilts the picture after a hard landing in each of the three views, and switches all its parts off in `dispose`. I broke the code five different ways (ignoring the switch, not squaring, removing the sand floor, removing the cap, decaying by a percentage) and each break made a test fail.
`tests/scenarios/camera-modes.mjs`: C pressed three times announces cinematic, orbit, chase; in every view the camera is above the sand (chase `minClearance`, cinematic `cineMinClearance`, orbit `orbitMinClearance`) and the vehicle is in the picture, both parked and flat out over the dunes; a real mouse drag circles the camera about 45 degrees, dragging down raises it, the wheel zooms in and out, a drag to the lowest and closest view stays above the sand, and drags and the wheel do nothing in the chase view; a real 6 m drop produces a `vehicle:landing`, trauma above 0.5, a visibly tilted picture, then calm; with shake switched off the same drop adds no trauma and the picture stays exactly level. Pictures: `artifacts/camera-modes-*.png`.

**For Eric's eye (all in the debug panel under `camera`).** Press **C** to go chase, cinematic, orbit. In orbit: drag with the mouse, turn the wheel. Shake: jump off a crest and land hard. First guesses, chosen from numbers and pictures, not from feel: `shakeMaxOffset` (0.35 m) and `shakeMaxTiltDeg` (2.5) are how big a full-strength thump is; `shakeDecay` (1.4) how quickly it dies (bigger is shorter); `shakeFrequency` (7) how jittery it is; `shakeLandingFullSpeed` (12 m/s, about a 7 m drop) is the impact that gives the biggest thump; `rumbleOffset` (3 cm) is the speed tremble. Cinematic: `cineSide`, `cineBack` and `cineDrop` place the camera; `cineLookIn` decides how much it looks across at the vehicle. The stand-in skiff is still a dark placeholder (V2 replaces it), so the cinematic view should be judged again with the real model. There is no settings-menu switch for shake yet (that is U2); until then it can only be turned off from the browser's developer console with `__erg.game.settings.set('cameraShake', false)`.

**Limits and things the next tasks should know.**
- On a phone the touch controls cover the left half and the pedals, so a finger drag or pinch orbits only on the part of the screen they do not cover (the orbit view listens on the game canvas). C5 owns the touch layout and may want a camera button that is easy to reach.
- While the game is paused the orbit view does not glide (time does not pass for it), so U2 should not rely on orbiting inside the pause menu.
- The three views each work out the nose direction from the vehicle's rotation with the same few hand-written lines as the chase view; if the vehicle gets a second nose-direction helper, they can share it.
- `tests/unit/dunes.test.js` "is fast: 200,000 calls in under 400 ms" is a wall-clock check and failed once for me (about 570 ms) while the shared machine was busy (load about 7 on 4 CPUs); it passed on every rerun. It is T1's file, so I left it alone.

**Done-when lines not met.** None.
