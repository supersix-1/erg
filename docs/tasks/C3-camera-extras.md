---
id: C3
title: Landing shake and the extra camera views
milestone: M5
status: in-progress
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
