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
