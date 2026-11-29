---
id: R1
title: Sand surface detail: ripples, sparkle, disturbed sand
milestone: M9
status: todo
who: agent
depends: [T3, T5]
owns: [src/terrain/sandMaterial.js, src/terrain/sandNodes.js, tests/scenarios/sand-surface.mjs]
---

# R1 — Sand surface detail: ripples, sparkle, disturbed sand

## Goal
Make the sand itself beautiful up close and far away: wind ripples that catch the low sun, glints off individual grains, smooth slip faces, and freshly disturbed sand that looks different from untouched sand.

## Spec
`docs/SPEC.md` → "Visual direction" → *Sand material* (all five bullets); "Sand terrain and deformation" → *Tread texture inside the ruts*.

## Build
Put reusable TSL functions in `sandNodes.js`; `sandMaterial.js` assembles them.
- **Ripples:** a procedural ripple pattern added to the surface normal only (no geometry), running perpendicular to the wind (wind is +X, so ripple lines run along Z), slightly wavy. Fade them out with distance so they do not shimmer, and fade them out on steep lee faces, which stay smooth.
- **Sparkle:** tiny bright glints from a high-frequency hash of world position that change with view angle, strongest when looking toward the sun. Subtle; a few per square metre.
- **Colour:** keep T3's height and slope tint.
- **Disturbed sand:** where the deformation texture is non-zero, make the sand slightly darker and rougher and remove the ripples (the tracks erased them).
- Every strength is a number in `tuning.sand`. On `quality=low`, skip sparkle and use a cheaper ripple.
- Must compile on WebGL as well as WebGPU.

## Done when
- `tests/scenarios/sand-surface.mjs` saves: a low close-up toward the sun, a chase view, a view across a rut, on high and on low quality. No console errors on either.
- You have looked at the pictures: ripples are visible up close and gone on the steep faces; ruts are smooth and darker; there is no noisy shimmer in the distance.
- Frame time on the test machine grows by less than 15% compared with before this task.
- `npm run check` passes.

## Eric sees
Rippled sand glittering toward the sun, and clean dark ruts cutting through it.

## Not in this task
Shadows (R2, R5). Bloom on the sparkles (R3).
