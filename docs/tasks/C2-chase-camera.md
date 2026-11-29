---
id: C2
title: Chase camera
milestone: M5
status: done
who: agent
depends: [S0]
owns: [src/camera/cameraRig.js, src/camera/chaseCam.js, tests/unit/chaseCam.test.js, tests/scenarios/camera.mjs]
---

# C2 — Chase camera

## Goal
Replace the stand-in camera with a chase camera that makes driving look and feel good: it trails behind, swings wide in turns, pulls back at speed, makes jumps look big, and never goes inside a dune.

## Spec
`docs/SPEC.md` → "Controls and camera" → *Camera* (chase cam, airborne framing, never clip).

## Build
- `chaseCam.js`: a pure function `stepChaseCam(cam, target, tuning, dt, heightAt)` that updates a plain camera state (position, look-at point, field of view) from a plain target (position, heading, velocity, speed, airTime). No Three.js scene objects inside it, so it can be unit tested.
- Follow the direction the vehicle is **moving**, blended with the direction it is **facing**, with lag, so the tail swinging out is visible.
- Distance and field of view grow smoothly with speed.
- While airborne, hold the camera's height a beat longer (slower vertical follow), so the vehicle rises out of frame slightly and jumps look bigger.
- Keep the camera at least `camera.minClearance` above the sand, and keep the line from camera to vehicle clear of dune crests (sample a few points along it and raise the camera if the sand is in the way).
- Do not spin around when reversing briefly.
- Use `damp()` for all smoothing so it behaves the same at any frame rate.
- `cameraRig.js` becomes a small manager: `game.cameraRig = { register(name, mode), next(), mode }`. A mode is `{ update(dt) }`. `action:camera` switches to the next mode and emits `camera:mode`. Also allow "effects": `addEffect(fn)` runs after the mode each frame (task C3 uses this for shake). Register the chase cam as the first mode.

## Done when
- Unit tests: same result at 30 and 120 fps (within 2 cm after 5 s); camera never below `heightAt + minClearance`; distance at top speed > distance at rest; with a constant-heading target the camera settles directly behind it; when the target turns, the camera's heading lags (is between old and new headings).
- `tests/scenarios/camera.mjs`: after driving, turning and stopping, the camera is above the sand, between 4 and 25 m from the vehicle, and the vehicle is inside the picture (project its position to the screen). Save pictures at rest, at speed and mid-turn.
- `npm run check` passes.

## Eric sees
The camera swings to show the skiff's side in a slide and backs off as you speed up.

## Not in this task
Shake, the cinematic camera and the orbit camera (C3).

## Notes

**What was built.** `src/camera/chaseCam.js` holds `stepChaseCam(cam, target, tuning, dt, heightAt)`, a pure function on plain objects, plus `createChaseCamMode(game)`, the thin wrapper that reads `game.vehicle` and writes `game.camera`. The camera sits on a line through the vehicle along its own smoothed heading (so the vehicle is always centred sideways); that heading follows a blend of where the nose points and where the vehicle is travelling, with lag, so a slide shows the side of the skiff. Distance, height, look-ahead and field of view slide from the "at rest" values to the `far*` values as speed goes from 0 to `speedFull`. While airborne the camera follows height slowly (`airVerticalRate`) but never lets the vehicle drift more than `airMaxLag` from its aim point, so it stays in the picture. The camera is lifted (instantly) to stay `minClearance` above the sand and so that the line to the top of the vehicle clears the sand at 8 points; it sinks back gently (`liftRelease`). Reversing uses the direction the nose would point, so it never swings round; a teleport (flip reset, more than 60 m in one frame) snaps the camera into place. `src/camera/cameraRig.js` is now the manager: `game.cameraRig = { register(name, mode), next(), mode, addEffect(fn) }`; `mode` is the NAME of the current view (a string); `action:camera` calls `next()`, which emits `camera:mode` with `{ name }`; effects run after the mode every frame and `addEffect` returns a function that removes the effect. The chase camera is registered first.

**Shared files touched.**
- `src/tuning.js`, section `camera`: kept `fov`, `distance`, `height`, `lookAhead`, `minClearance` (these are now the "at rest" values) and added `speedFull`, `speedRate`, `farFov`, `farDistance`, `farHeight`, `farLookAhead`, `headingRate`, `movementBlend`, `movementMinSpeed`, `movementFullSpeed`, `reverseSpeed`, `verticalRate`, `airVerticalRate`, `airDelay`, `airBlendRate`, `airMaxLag`, `sightHeight`, `lineClearance`, `liftRelease`.
- `src/types.js`: added the `camera:mode` event, the `CameraRig` typedef and `Game.cameraRig` (additions only).
- Not touched: `src/systems.js` (the rig was already listed), `src/debug/hooks.js` (the scenario reads `window.__erg.game` directly). `docs/ARCHITECTURE.md` is not mine to edit; it could gain one line saying that `game.cameraRig` exists.

**For the next task (C3).** Register extra views with `game.cameraRig.register(name, { update(dt) })` and shake with `addEffect`. A mode must set `game.camera` itself each frame (position, `lookAt`, `fov` and `updateProjectionMatrix()` if the fov changed) and keep its own state in plain objects: never read the camera back to decide where to go next, because effects (shake) nudge it after the mode has run. `next()` emits `camera:mode` even when only one view exists. `tests/scenarios/camera.mjs` presses C once at the very end and checks that exactly one `camera:mode` was announced and that it names the mode now in use, so it keeps passing once C3 adds more views (every earlier check runs before that press, while the chase view is still showing).

**Numbers for Eric's eye (all in the panel under `camera`).** `headingRate` (3.5) is the main "swing" feel: lower = more side-on view in turns. `movementBlend` (0.7) decides how much a slide drags the camera round. `farDistance` (14), `farFov` (74) and `speedFull` (28) set how far it backs off at speed. `airVerticalRate` (0.9) and `airMaxLag` (3) set how big jumps look. These are first guesses chosen from numbers and the saved pictures; the stand-in vehicle cannot slide or jump, so the slide and jump framing has been tested in unit tests only and needs Eric's eye once the real physics (V1) lands.

**Tests.** `tests/unit/chaseCam.test.js` (35 tests): 30 vs 120 fps gap is about 3 mm after 5 s (limit 2 cm; replacing `damp` with a fixed per-frame blend makes it fail); never below `heightAt + minClearance` across hills; a ridge between camera and vehicle is cleared; farther and wider at speed; settles directly behind a steady heading; lags a turn; slide sits between nose and travel direction; reversing does not spin; airborne hold, frame clamp and recovery; teleport snap; rig register/next/effects. Known limit, stated in the code: while the vehicle is steadily moving, plain `damp` lags it about half a frame less at a higher frame rate, which is a few millimetres in the tests and invisible in play.

**Done-when lines not met.** None.

**Coordinator note (after merging the wave).** With T1's real dunes the camera scenario's "after stopping" step failed: letting go of the brake left the skiff on a face steeper than the 16 degrees a parked skiff holds by itself (see V1's Notes), and it rolled away. The scenario now holds the handbrake (Space) from the moment the skiff has stopped until after the "stopped" picture. Every check and threshold is unchanged.
