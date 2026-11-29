---
id: C2
title: Chase camera
milestone: M5
status: in-progress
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
