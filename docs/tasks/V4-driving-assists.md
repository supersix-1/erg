---
id: V4
title: Driving helpers: air control, anti-flip, reset, sand drag
milestone: M4
status: in-progress
who: agent
depends: [V1]
owns: [src/vehicle/assists.js, tests/unit/assists.test.js, tests/scenarios/assists.mjs]
---

# V4 — Driving helpers: air control, anti-flip, reset, sand drag

## Goal
Add the small invisible helpers that keep driving fun: steer the vehicle in the air, resist rolling over, recover from a flip, and make soft sand and slopes feel right.

## Spec
`docs/SPEC.md` → "Driving physics and suspension" → *Game-feel helpers*.

## Build
All inside `applyAssists(ctx)` in `assists.js`, as pure-as-possible functions that return torques and forces. Each helper has an on/off number and strength in `tuning.vehicles.skiff.assists`.
- **Air control:** while `airTime > 0`, steering gives a small roll torque and throttle/brake a small pitch torque.
- **Anti-flip:** past about 60° of roll, a gentle torque back toward upright. It must never fight a normal hard turn.
- **Flip reset:** on `action:reset`, lift the vehicle 1 m, set it upright facing the way it was heading, and zero its speed and spin.
- **Sand drag:** extra resistance that grows with how hard the treads press in, so climbing a soft face is work.
- **Downhill boost:** slightly more grip when heading down a slope.

## Done when
- Unit tests for each helper: air-control torque is zero on the ground; anti-flip torque is zero below the threshold and points toward upright above it; drag always opposes motion; downhill grip factor is 1 on flat and uphill.
- `tests/scenarios/assists.mjs`: flipped upside down (test hook), pressing R leaves it upright and still within 2 s; in the air, holding D changes roll and holding W changes pitch; on a 20° test slope the same throttle gives a lower climbing speed than on flat.
- `npm run check` passes.

## Eric sees
You can level the skiff out mid-jump, and **R** always gets you going again.

## Not in this task
Spring and damper behaviour (V3).
