---
id: C4
title: Gamepad controls
milestone: M8
status: todo
who: agent
depends: [S0]
owns: [src/input/gamepad.js, tests/unit/gamepad.test.js]
---

# C4 — Gamepad controls

## Goal
Make a plugged-in game controller drive the skiff.

## Spec
`docs/SPEC.md` → "Controls and camera" → the *Gamepad* column.

## Build
- Fill in `createGamepad` in `src/input/gamepad.js`. Keep the `InputSource` contract: `read(dt)` returns `{ throttle, brake, steer, handbrake }`, or `null` when no controller is connected.
- Use the browser's Gamepad API with the "standard" mapping: right trigger throttle, left trigger brake, left stick steer, A/Cross handbrake, Y/Triangle reset, right-stick click camera, Start pause.
- Dead zone on the stick (ignore tiny values near centre, then rescale so movement starts from zero), and a gentle response curve for fine steering. Numbers in `tuning.input`.
- Buttons that trigger actions emit the same events the keyboard does (`action:reset`, `action:camera`, `action:pause`), once per press.
- Put the mapping in a pure function `readPad(pad, previousButtons, tuning)` so it can be tested with fake controller objects.

## Done when
- Unit tests with fake pads: triggers map to 0..1; the dead zone returns exactly 0; full stick returns ±1; each action fires once per press, not every frame while held; no controller returns `null`.
- `npm run check` passes.

## Eric sees
Plug in a controller and it just works.

## Not in this task
Controller rumble. Rebinding buttons.
