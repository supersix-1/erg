---
id: T2
title: Endless terrain that gets coarser with distance
milestone: M2
status: in-progress
who: agent
depends: [S0]
owns: [src/terrain/terrain.js, src/terrain/chunks.js, tests/unit/chunks.test.js, tests/scenarios/terrain.mjs]
---

# T2 — Endless terrain that gets coarser with distance

## Goal
Replace the placeholder terrain mesh with endless sand built in square pieces ("chunks") around the vehicle: fine detail up close, coarse detail far away, with no visible holes, pops or stutter.

## Spec
`docs/SPEC.md` → "Sand terrain and deformation" → *Base dunes*; "Performance budget and fallbacks". Design notes: `docs/ARCHITECTURE.md` → "Terrain".

## Build
- Use a quadtree. Start from 1024 m root squares on a fixed world grid. A square splits into four when the vehicle is closer than `terrain.splitFactor × its size`; the smallest square is `terrain.minCell` (16 m).
- Every square, whatever its size, is a mesh with the same number of vertices (`terrain.cellVerts`, 33 per side), so big squares are automatically coarser.
- Heights come only from `game.terrain.heightAt(x, z)`. Normals come from the same height samples (sample one extra row and column around the edge; do not call `normalAt` per vertex).
- Hide the hairline cracks between squares of different sizes with "skirts": a strip of triangles hanging down from each square's edge.
- Never do more than `terrain.buildBudgetMs` (3 ms) of building in one frame. Keep showing the parent square until all four children are ready, so there is never a hole.
- Position each mesh at its square's corner and store vertex positions relative to it. Set `receiveShadow = true`. Give each geometry a correct bounding sphere so off-screen squares are skipped.
- Reuse geometry buffers from removed squares instead of allocating new ones.
- Split the code: `chunks.js` holds the pure logic (`selectCells(x, z, options)` returns the list of squares to show; `buildCellData(heightAt, cell, verts)` returns the position, normal and index arrays). `terrain.js` owns the meshes and the per-frame budget. Keep `game.terrain` exactly as it is.
- Add `terrain: { cells, vertices, maxBuildMs }` to `snapshot()` in `src/debug/hooks.js`.

## Done when
- `tests/unit/chunks.test.js`: the selected squares tile the whole view area with no gaps and no overlaps (areas add up, no two squares intersect); the square under the vehicle is the smallest size; moving 1 m changes at most a few squares; never more than 400 squares; built vertex heights equal `heightAt` at those points; normals are unit length.
- `tests/scenarios/terrain.mjs`: drive straight for 60 s and again while turning; `terrain.vertices` stays under 400,000, `terrain.maxBuildMs` under 6, no console errors. Save a screenshot from the chase view and one from `view: [0, 120, 1]`.
- You have looked at both pictures: no holes, no cracks of sky showing through the sand, no hard edge where the terrain ends before the haze.
- `npm run check` passes.

## Eric sees
You can drive in any direction for as long as you like and the desert never ends or pops in.

## Not in this task
Dune shapes (T1), sand colour and haze (T3), ruts (T5).
