---
id: T2
title: Endless terrain that gets coarser with distance
milestone: M2
status: done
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
- `tests/scenarios/terrain.mjs`: drive straight for 60 s and again while turning; `terrain.vertices` stays under 400,000, building frames rarely reach 6 ms (at most 1 in 100 frames that built squares; amended by Eric's decision, see the coordinator note in Notes) and none reaches 50 ms, no console errors. Save a screenshot from the chase view and one from `view: [0, 120, 1]`.
- You have looked at both pictures: no holes, no cracks of sky showing through the sand, no hard edge where the terrain ends before the haze.
- `npm run check` passes.

## Eric sees
You can drive in any direction for as long as you like and the desert never ends or pops in.

## Not in this task
Dune shapes (T1), sand colour and haze (T3), ruts (T5).

## Notes

**What was built.** The placeholder plane is gone. The sand is now a quadtree of square pieces ("cells") on a fixed 1024 m grid, cut into four while the vehicle is closer than `splitFactor` x the square's size, down to 16 m. Every cell is one mesh with 33 x 33 points plus a skirt, so far cells are automatically coarser (0.5 m between points under the vehicle, 32 m at the far edge). `src/terrain/chunks.js` is pure logic with unit tests: `selectCells` / `selectCellsInto` (which squares), `buildCellData` (positions, normals, triangles for one square, heights only from the `heightAt` it is given, normals from one extra ring of samples) and `createCellTracker` (which built squares are shown, see below). `src/terrain/terrain.js` owns the meshes, recycles the geometry buffers of removed squares, and builds under a per-frame time budget. `game.terrain` is exactly as before.

**No holes, no pops from swapping.** The tracker only ever shows a set of squares that tiles the ground exactly once. A big square stays until all four (or more) squares replacing it are built, then they appear in the same frame; small squares stay until the big square replacing them is built. The unit tests run a random drive with random build delays and check that no ground that was covered ever becomes uncovered and no ground is covered twice (they fail if either rule in `resolve` is broken; I tried both). The scenario checks the same thing in the real game, 400 spots around the vehicle every third of a second for two minutes. Skirts hang `skirtDepth` (2 %) of the square's size below its edges; with the skirts switched off, a few single-pixel cracks of sky showed in my test pictures, with them on there were none.

**Numbers (default tuning).** Worst case 304 squares and 369,968 vertices, which happens exactly at the spawn point (where four 1024 m squares meet); typical driving is 270 to 295 squares. That is 7.5 % under the 400,000-vertex limit, so `splitFactor` cannot go much above 1.6 (1.6 gives up to 324 squares, 394,000 vertices; 1.75 breaks the limits). Below about 1.41 neighbouring squares can differ by more than one size and the skirts have more to hide. Moving 1 m adds 0 squares most of the time, at most 5 in 95 % of cases and at most 14 in the worst alignment (several sizes splitting at once). Building one square takes about 0.2 ms; a normal frame builds 0 to 6 squares. New squares are built nearest first.

**Time budget.** `buildBudgetMs` (3 ms) is the most a frame may spend building, used when more than 24 squares are waiting (after a jump or a debug slider). When only a few are waiting (normal driving) the smaller `calmBuildMs` (1 ms) is used so work is spread over frames instead of bursting. A frame always builds at least one square, and a square is never started if the average cost says it would break the budget, so a single slow square can overshoot. `terrain.maxBuildMs` is a wall-clock measurement, so if the machine pauses the browser mid-build (this shared 4-CPU box does, now and then, for 2 to 9 ms) it counts that pause; in a loaded run the scenario's "under 6 ms" line can fail by bad luck. Run `npm run smoke` again before treating it as a real failure. Typical figures are 1 to 2 ms.

**Shared files touched.**
- `src/tuning.js`, `terrain` section: added `splitFactor` 1.5, `minCell` 16, `cellVerts` 33, `viewDistance` 2000, `skirtDepth` 0.02, `buildBudgetMs` 3, `calmBuildMs` 1 (after the two dune values, so T1's lines will sit next to them; keep both sets when merging).
- `src/types.js`: added the optional field `Game.terrainStats` (`{cells, vertices, maxBuildMs, buildMs, built, pending}`, updated in place by the terrain system). It is a new field, nothing was renamed or removed. `game.terrain` did not change.
- `src/debug/hooks.js`: `snapshot()` now has `terrain: { cells, vertices, maxBuildMs, pending }`.
- `src/systems.js`: not touched. `docs/ARCHITECTURE.md` (Terrain section) was not edited because I do not own it; it could mention `chunks.js`, the tracker rule and `game.terrainStats`.

**For the next tasks.**
- Heights are read from `game.terrain.heightAt` when a square is built, so ruts stamped later (T4/T5) are not in the mesh until the square is rebuilt. `buildCellData(heightAt, ...)` accepts any height function, so T5 can build the mesh from `baseHeightAt` and add the rut texture in the sand material instead. Changing a `terrain.*` slider (for example the dune values T1 adds) rebuilds every square in place, nearest first, with no flicker.
- Each mesh sits at its square's corner, so shaders should use world position, not mesh-local position, for patterns (T3, R1). The meshes have no UVs. All cells share one material from `createSandMaterial(game)`.
- LOD changes are hard switches (no blending of heights), at most a few pixels on sharp crests and hidden by haze. Raising `splitFactor` moves the switches farther out; real geomorphing would be a later polish.
- `chunks.js` has no Three.js in it, so P4 can move `selectCellsInto` and `buildCellData` into a worker (a background thread) without changing the tracker.
- Debug views used while checking (not committed): tinting squares by size and replacing the sky with magenta to see through any crack.

**Done-when status.** All four lines are met: unit tests (25 in `tests/unit/chunks.test.js`), the scenario (straight 60 s, weaving 60 s, vertices peak 369,968, `maxBuildMs` 1.70 ms in the final run, no console errors, both pictures saved), I looked at both pictures (and extra debug views), and `npm run check` passes.

**Coordinator note (after merging the wave).** The scenario's "park" step used to just let go of the keys and coast for 2 s, which left the skiff doing about 24 m/s, so "nothing left to build" only passed by luck. With T1's real dunes the sand builder was still 8 to 16 squares behind and the check failed. It now really parks: brake plus handbrake (Space) until the skiff is still, then 2 s of settling. There is a new check that the skiff really is parked (under 0.2 m/s); the "nothing left to build" check is unchanged.

**Coordinator note: the build-time check was changed (Eric chose this).** CI on the wave pull request failed the line "no frame spent 6 ms or more building squares (slowest 19.10 ms)" on GitHub's small shared machine, while it passes at 2 to 4 ms here. Pinned to one processor core it failed every time (7 to 13 ms). Every slow frame had built exactly one square, and a square averages 0.57 ms, so the long frames were the machine pausing the browser in the middle of a build (a garbage-collection pause or the operating system switching to another job), which the wall-clock measurement counts. A check on the single worst frame out of about 7,000 fails whenever one such pause happens. It now says: at most 1 in 100 frames that built squares may reach 6 ms, and no frame may reach 50 ms. Proof it still bites: with the squares made about 16 times heavier, 38% of building frames reached 6 ms and the check failed. With the normal builder pinned to one core, 0.2 to 0.3% did and it passed. The limits are the constants `MAX_BUILD_MS`, `MAX_OVERRUN_SHARE` and `HARD_LIMIT_MS` at the top of `tests/scenarios/terrain.mjs`.
