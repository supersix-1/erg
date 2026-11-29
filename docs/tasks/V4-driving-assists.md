---
id: V4
title: Driving helpers: air control, anti-flip, reset, sand drag
milestone: M4
status: done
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

## Notes

**Built.** `applyAssists(ctx)` in `src/vehicle/assists.js` now does the five helpers, each a small pure function (unit tested) plus a few lines of glue that reuse scratch vectors, so driving allocates nothing. Every helper has an on/off number (1/0) and its strengths in the new block `tuning.vehicles.skiff.assists`, read live so the sliders work.
- *Air control:* while `airTime > 0` (eased in over 0.1 s so tiny hops over bumps do not wobble), D/A lean the skiff (about 16 degrees after 1 s) and W/S tip its nose (about 11 degrees after 1 s). **W tips the nose down, S up** (like pushing a joystick forward). I tried W = nose up first and it was worse: tail-first landings made the hull dip lower (worst hull-centre height above the sand on 24 flat-out dune runs: -0.06 m with no air control, -0.19 m with W = nose up, +0.56 m with W = nose down) and flipped it more. Both axes stop at `airRollLimitDeg` / `airPitchLimitDeg` (40 degrees): the push fades out near the limit, a brake stops further turning and a push back follows if it ends up past it. Without the limit, holding W and D through a long jump rolled the skiff over in the existing dune test, because people hold the throttle through jumps. The limit is soft: holding D and W together for 3 s of free fall peaks at about 50 degrees.
- *Anti-flip:* torque about the hull's forward axis toward upright, zero up to 60 degrees of lean, growing to 12,000 N m over the next 30 degrees. A hard turn leans about 15 to 25 degrees, so it never fights one (a unit test checks the lean of a full-speed full-lock turn stays under 60). It rights a skiff lying on its side or tipped to about 135 degrees; a skiff flat on its roof stays there, so **R is still needed for that**.
- *Flip reset:* assists.js listens for `action:reset` (it installs the listener on the first tick) and asks the vehicle for `vehicle:place {lift: 1, speed: 0}`: upright, 1 m up, same heading, no speed or spin. It is upright and below 0.1 m/s about 1.8 s later.
- *Sand drag:* a force along the sand, exactly against the sliding direction, of 3% of the treads' load (capped at 2x the skiff's weight so a hard landing is not extra sticky), fading out below 1.5 m/s so a parked skiff stays put. It costs about 1 m/s of flat top speed (24.2 to 23.2 m/s) and about 0.6 to 0.7 m/s of a 20 degree climb.
- *Downhill grip:* 1 on the flat and uphill; down a slope it rises to 1.2 at 20 degrees and 6 m/s. It is applied as extra sideways grip on the six-plus-six tread contacts (the skis are left alone), so the tail holds better and descents slide less. It never changes anything on the flat (a test checks the path is identical).

**Shared files touched.** `src/tuning.js` only: the new `assists` block at the end of `vehicles.skiff`, after `ski`. Nothing in `types.js`, `systems.js` or `debug/hooks.js` (the scenario reads the body and the terrain through `window.__erg.game`, as `driving.mjs` does).

**For the coordinator and the next tasks.**
- `vehicle.js` still has its own `action:reset` listener (`place()` with no lift). It runs first on R, then the assists listener places the skiff again 1 m up, so a reset places twice. That is harmless, but when someone next edits `vehicle.js` (it is not in V4's `owns`, so I left it) the tidy fix is to make that listener `place({ lift: 1 })` and drop the assists listener, or the other way round. Landing events: after R the skiff falls about 0.8 m and emits one gentle `vehicle:landing` (about 4 m/s).
- `docs/ARCHITECTURE.md` "Vehicle physics" does not mention the helpers (not in `owns`).
- The existing dune tests ("right way up in more than 90% of samples") are chaotic: a tiny change to the physics changes the whole scripted minute. With all helpers on, the minute in `vehicle.test.js` ends 95.8% upright (it rolls over once on a steep side slope and the anti-flip helper rights it again; with the helpers off it stays 100% upright because that run happens not to meet that slope). Over 60 random driving scripts the helpers cut the time spent beyond 60 degrees of lean from 0.65% to 0.10%, so they do help overall. If V3's landing changes move that script, look at the roll-over time, not just the pass mark.
- `tests/unit/dunes.test.js` "is fast: 200,000 calls in under 400 ms" is a wall-clock test: it failed in several of my full-suite runs on this shared machine (413 to 826 ms) and passes alone every time. Not related to V4; re-running passes.
- Numbers worth Eric's eye (all in `vehicles.skiff.assists` in the debug panel): `airRollTorque` and `airPitchTorque` (how quickly it turns in the air), `airRollLimitDeg` / `airPitchLimitDeg` (how far air control may tip it), `antiFlipStartDeg` (60: lower it to right the skiff sooner), `sandDragStrength` (more = soft sand slows you more), `downhillGrip` (0.2). To swap W and S in the air, make `airPitchTorque` negative in `src/tuning.js` (the slider cannot go below zero from a positive start).
- The scenario lays the 20 degree slope over the flat sand with `game.terrain.setDeformation`, then asks the terrain to rebuild (a `tuning:changed` event for `terrain.skirtDepth`) so the picture shows the slope too. It puts the deformation back to nothing at the end.

**Not met.** Nothing: every "Done when" line passes. Pictures looked at (`artifacts/assists-*.png`): the skiff upside down with its treads on top and upright again 2 s after R, tilted in the air from behind and nose down from the side, and climbing the 20 degree slope.
