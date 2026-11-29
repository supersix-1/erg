---
id: V7
title: Ski arms, cloth and straps
milestone: M10
status: todo
who: agent
depends: [V5]
owns: [src/vehicle/model/skis.js, src/vehicle/model/cloth.js, tests/scenarios/skis.mjs]
---

# V7 — Ski arms, cloth and straps

## Goal
Finish the skiff's moving details: the insect-like front ski arms, and cloth covers and straps that flutter with speed.

## Spec
`docs/SPEC.md` → "Vehicle" → *Layout* (front), *Look* (cloth and straps, exposed suspension), *Moving parts the player sees*.

## Build
- `model/skis.js`: two wide skis on long-travel arms angled like an insect's forelegs. Each arm is two segments with a visible spring and damper. From `state.contacts` (the ski contacts): the arm folds and extends with compression, the ski pitches to lie on the slope, and it turns with steering.
- `model/cloth.js`: cloth covers and straps lashed over the cargo. A cheap vertex wobble in TSL: the amount grows with vehicle speed (pass speed as a uniform), is zero at the lashed edges and largest at free edges. No cloth simulation.
- Keep the contracts: each `create…(def)` returns `{ object, update(state, dt) }`. Add the cloth to the assembly in `skiffVisual.js` with one line (say so in your notes; V5 owns that file).

## Done when
- `tests/scenarios/skis.mjs`: front and side pictures at rest, braking hard (skis loaded), steering full left; skis sit on the sand in all three; no console errors.
- `npm run check` passes.

## Eric sees
Skis reaching and flexing over the sand, and covers flapping at speed.

## Not in this task
A hand-made Blender model. That stays optional: see "Open decisions" in `docs/ROADMAP.md`.
