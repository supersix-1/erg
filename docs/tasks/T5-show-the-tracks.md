---
id: T5
title: Show the tracks: deformation on screen
milestone: M6
status: todo
who: agent
depends: [T2, T3, T4]
owns: [src/terrain/deform/patch.js, src/terrain/sandMaterial.js, src/terrain/terrain.js, src/terrain/chunks.js, tests/unit/patch.test.js, tests/scenarios/tracks-visible.mjs]
---

# T5 — Show the tracks: deformation on screen

## Goal
Make the marks stored by T4 visible: ruts that are really sunk into the sand near the vehicle, with crisp lighting on their edges.

## Spec
`docs/SPEC.md` → "Sand terrain and deformation" → *Deformation patch*; "Performance budget" (patch size). Design: `docs/ARCHITECTURE.md` → "Sand deformation" → *Getting it on screen*.

## Build
- `patch.js`: one square texture (`quality.deformationSize` pixels per side, covering about 102 m) centred near the vehicle. It is a **copy** of the tile data, never the source of truth.
  - Keep a `Uint8Array` behind a two-channel 8-bit `DataTexture` (the two bytes of each tile value). This format filters correctly on every device; do not use float textures.
  - The patch origin snaps to a 6.4 m grid. When it moves, refill the whole array from the tiles by copying rows. When tiles report dirty rectangles, copy just those rows. Then mark the texture for upload.
  - A pure helper does the copying so it can be unit tested without a GPU.
- Sand material (`sandMaterial.js`): decode the two bytes back to metres in TSL; add the offset to the vertex height (`positionNode`); rebuild the surface normal from the texture's slope (sample neighbours one texel apart) so rut walls catch the light even where the mesh is coarse. Fade the effect to zero over the last 8 m before the patch edge.
- Terrain (`terrain.js`, `chunks.js`): squares that overlap the patch need a finer grid so the ruts have real depth. Add `terrain.nearSpacing` (0.25 m on high and medium quality, 0.5 m on low) for squares within 48 m of the vehicle.
- Physics already feels the marks through `heightAt`; do not change that.

## Done when
- Unit tests for the copy helper: a patch filled from tiles matches `offsetAt` at sample points; areas with no tile read as "no change"; after the origin moves, the same world point still reads the same value.
- `tests/scenarios/tracks-visible.mjs`: stamp a known pattern through `game.deform` (a straight groove, a curved one, a crater), save close pictures (`view: [3, 2, 3]`) and a chase view. No console errors. Frame time on the test machine does not grow by more than 20% compared with the patch disabled.
- You have looked at the pictures: the groove is visibly sunk, its sunlit wall is brighter and its shadowed wall darker, the berms are visible, and there is no seam at the patch edge or at tile edges.
- `npm run check` passes.

## Eric sees
Marks in the sand that catch the low sun.

## Not in this task
Making the vehicle stamp (T6). Darker "disturbed sand" colour and tread pattern shading (R1).
