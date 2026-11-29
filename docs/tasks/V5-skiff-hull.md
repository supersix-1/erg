---
id: V5
title: Detailed skiff: hull, cab, cargo and paint
milestone: M10
status: todo
who: agent
depends: [V2]
owns: [src/vehicle/skiffVisual.js, src/vehicle/model/hull.js, src/vehicle/model/materials.js, src/vehicle/model/treads.js, src/vehicle/model/skis.js, tests/scenarios/skiff-model.mjs]
---

# V5 — Detailed skiff: hull, cab, cargo and paint

## Goal
Replace the blocks with a distinctive, detailed skiff body, built in code so no modelling program is needed.

## Spec
`docs/SPEC.md` → "Vehicle: the half-track sand skiff" → *Layout*, *Look*. The design is original: brutalist, utilitarian, weathered. It must **not** copy any vehicle from the Dune films or books.

## Build
- `skiffVisual.js` becomes an assembler. It keeps its contract (`{ object, update(state, dt) }`) and builds the model from parts in `src/vehicle/model/`.
- `model/hull.js`: a low, angular slab hull, wider than tall, from custom geometry (bevelled edges, not plain boxes); a forward crew cab with narrow slit windows; a flat rear deck with a strapped cargo box; a mast antenna; side-mounted fuel cans; a single headlight bar.
- `model/materials.js`: shared materials. Bone, ochre and dusty charcoal paint. Sun-fading, edge wear and grime streaks done procedurally in TSL from position and normal (no image files), so the download stays small.
- Create `model/treads.js` and `model/skis.js` holding the current simple wheels, tread blocks and skis moved out of `skiffVisual.js`, each exporting `create…(def)` returning `{ object, update(state, dt) }`. Tasks V6 and V7 replace their insides.
- Budget for the whole vehicle: under 20,000 triangles, at most two materials' worth of texture work. `castShadow` on everything.
- Everything is sized from the vehicle definition in `src/tuning.js`, so the physics and the look cannot drift apart.

## Done when
- `tests/scenarios/skiff-model.mjs` saves front, side, rear, top and three-quarter views; reports the triangle count (under 20,000); no console errors; frame time growth under 5%.
- You have looked at the pictures: it reads as one designed vehicle with a clear front, not a pile of boxes.
- `npm run check` passes.

## Eric sees
The real skiff body.

## Not in this task
The tread belt and suspension arms (V6). Ski arms, cloth and straps (V7).
