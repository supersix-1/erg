---
id: V2
title: Blocky skiff whose parts move with the suspension
milestone: M3
status: in-progress
who: agent
depends: [V1]
owns: [src/vehicle/skiffVisual.js, tests/scenarios/skiff-visual.mjs]
---

# V2 — Blocky skiff whose parts move with the suspension

## Goal
Make the placeholder model show what the physics is doing: road wheels that ride up and down, skis that steer and follow the slope.

## Spec
`docs/SPEC.md` → "Vehicle" → *Moving parts the player sees* (first, third and fourth rows only).

## Build
- Keep the contract: `createSkiffVisual(def)` returns `{ object, update(state, dt) }`.
- Simple shapes only: slab hull, cab, cargo box, 4 road wheels per side (cylinders), a flat block for each tread, 2 skis on visible arms.
- In `update`, position each road wheel from the compression of the nearest tread contacts in `state.contacts` (blend between the hidden contact points). Pitch each ski to follow the ground and turn it with steering.
- Read all sizes from the vehicle definition in `src/tuning.js`. Set `castShadow = true` on every mesh.
- Smooth any visual-only motion with `damp()` from `src/core/math.js` so it does not jitter.

## Done when
- `tests/scenarios/skiff-visual.mjs` saves side (`view: [9, 1.5, 0]`), front (`view: [0, 2, -9]`) and top views, at rest and after a hard brake, with no console errors.
- You have looked at the pictures: wheels touch the sand, nothing floats or sinks, the nose is visibly lower in the braking picture.
- `npm run check` passes.

## Eric sees
Wheels and skis moving independently over bumps.

## Not in this task
The detailed model and the tread belt (milestone M10).

## Notes

**Built.** `src/vehicle/skiffVisual.js` now draws a blocky skiff: a hull slab, cab and cargo box, a flat block over each tread with 4 road wheels (each with a lighter hub) hanging from it on posts, and 2 skis on arms. Every shape is a size-1 box or cylinder that is scaled each frame from `tuning.vehicles.skiff` (including the new `visual` block), so the debug-panel sliders change the model live, and every mesh has `castShadow = true`. A road wheel sits between the two nearest hidden tread contacts: its lowest point is exactly where that contact's spring meets the sand (`dropBelowBelly(rowCompression(...))`), so it rides its own spring and a wheel in the air hangs at full travel. Each ski takes its height and tilt from its two contacts (`skiPitchFor`), and its arm stretches and shortens to join the hull to it. All of this is eased with `damp()` (rates `visual.wheelSmoothing` and `visual.skiSmoothing`). The scenario `tests/scenarios/skiff-visual.mjs` saves side, front and top pictures at rest and after a hard brake (level sand), plus a frozen climb on the dunes, and measures the model: at rest every wheel and ski underside is within 0.1 cm of the sand; after 7 s flat out and 0.7 s of full brake the nose is 3.1 degrees down and the ski arms are about 10 cm shorter; across the dunes the wheels of one tread are up to 70 cm apart at the same moment, and while the skiff is on the sand the median wheel is 0.1 cm and the 95th percentile 3 cm from it.

**Shared files touched.** `src/tuning.js`: a new `vehicles.skiff.visual` block, placed right after `size`. Nothing else (not `types.js`, not `hooks.js`, not `systems.js`).

**Not met: the skis do not turn with the steering in the real game yet.** The model turns each ski by `state.skiAngle` (radians, positive = to the right) when the vehicle state carries it. `VehicleState` has no such field and `vehicle.js` (owned by V1, so not mine to edit) does not publish the angle it already computes, so today the skis stay straight. It needs two small edits by whoever owns that contract: add `@property {number} skiAngle  Radians the skis are turned, positive = right` to `VehicleState` in `src/types.js`, and add `state.skiAngle = steerAngle;` in `vehicle.js` right after `const steerAngle = skiAngle(...)`. The scenario already covers this: until the vehicle publishes the angle it sets `game.vehicle.skiAngle` by hand (and prints a note), so the model's half is tested (both skis turn by the angle, see `skiff-visual-steer-top.png`); once the vehicle publishes it, the same scenario automatically checks a real press of D instead. The task stays `in-progress` until that is decided.

**For the next tasks.**
- V5/V6/V7 own this file or its successors. The moving-part rules are the reusable bit: `rowCompression(row, t)` blends the contacts of one tread or ski, `dropBelowBelly(compression, travel)` turns a squeeze into "how far the sand is below the belly", `skiPitchFor(...)` tilts a ski. They are exported and pure. Contacts arrive in `state.contacts` as left tread (6, front to back), right tread, left ski (2), right ski; the model sorts them by `kind`, `side` and `index`, never by array position, so a different contact count still works.
- Mesh names the scenario relies on: `wheel-L0..L3`, `wheel-R0..R3`, `ski-L`, `ski-R`, `skiarm-L`, `skiarm-R`. If V5 renames them, update the scenario in the same commit.
- Hull rolling, squatting and nose-dip are not drawn by this file: the whole model rides the physics body, so they come from V1's springs. The braking picture shows about 3 degrees of nose dip, which is subtle at 9 m; Eric may want softer springs (a V3/V1 matter).
- The right-hand side view (`view: [9, 1.5, 0]`) looks at the shaded side of the skiff because the sun sits at 315 degrees, so the pictures are dark. The left side (`view: [-9, 1.5, 0]`) is the lit one.
- Numbers worth Eric's eye: `visual.wheelSmoothing` and `visual.skiSmoothing` (higher = wheels follow bumps more tightly, lower = smoother but they lag), `visual.wheelRadius`.
- No unit test file was added: this task owns only the model and its scenario. The three pure helpers are exercised through the scenario's numbers.

**Coordinator note (wave 2): V2 is merged but left `in-progress` on purpose.** The model and its scenario pass `npm run check`, so the code is on `main` and Eric can see the wheels and skis move with the springs. What is open is the one item above: making the skis turn with the steering needs a new field `VehicleState.skiAngle` in `src/types.js` and one line `state.skiAngle = steerAngle;` in `src/vehicle/vehicle.js` (V1's file). That is a contract change plus an edit to a file V2 does not own, so it waits for an explicit decision (Eric's, or an approved change in one commit that also updates `docs/ARCHITECTURE.md` and this file). Once it is made, `npm run tasks -- set V2 done` is all that is left, and G3 opens.
