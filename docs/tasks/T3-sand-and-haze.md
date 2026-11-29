---
id: T3
title: Basic sand colour and distance haze
milestone: M2
status: in-progress
who: agent
depends: [S0]
owns: [src/terrain/sandMaterial.js, src/render/atmosphere.js, tests/scenarios/haze.mjs]
---

# T3 — Basic sand colour and distance haze

## Goal
Make the sand and the air look like a desert at golden hour at a basic level: sand colour that shifts with height and slope, and dunes that fade into warm haze in layers toward the horizon.

## Spec
`docs/SPEC.md` → "Visual direction" → *Sand material* (first bullet only) and *Atmosphere* (first bullet).

## Build
- `createSandMaterial(game)` must keep returning one material. Write its colour with TSL nodes: paler on crests, warmer and darker in troughs (use world height and the surface normal's Y). Keep it subtle.
- Haze: replace the plain `THREE.Fog` with a TSL fog node that thickens with distance and thins with height above the ground, so far dunes separate into layers. Tint the haze toward `sky.glowColor` when looking toward the sun (`game.sun.direction`).
- The haze colour at the horizon must match the sky's horizon colour so the join is invisible. Both already read `atmosphere.hazeColor`.
- All numbers go in the `sand` and `atmosphere` sections of `src/tuning.js`, and react to `tuning:changed`.
- Check the current Three.js API in `node_modules/three/src/nodes/fog/` before writing fog code; do not rely on memory.

## Done when
- `tests/scenarios/haze.mjs` saves a chase-view screenshot and a high one (`view: [0, 60, 80]`) with no console errors.
- You have looked at the pictures: the far edge of the terrain is not visible as a line; distant dunes are visibly paler than near ones; crests are lighter than troughs.
- `npm run check` passes.

## Eric sees
Dunes fading away in soft layers toward the horizon instead of ending at a hard edge.

## Not in this task
Ripples, sparkle, disturbed-sand shading (R1). Shadows (R2). Bloom and grading (R3).
