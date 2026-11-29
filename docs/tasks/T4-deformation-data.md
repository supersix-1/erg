---
id: T4
title: Sand deformation data: tiles and stamps
milestone: M6
status: todo
who: agent
depends: [S0]
owns: [src/terrain/deform/deform.js, src/terrain/deform/tiles.js, src/terrain/deform/stamps.js, src/terrain/deform/slump.js, src/terrain/deform/store.js, tests/unit/deform.test.js]
---

# T4 — Sand deformation data: tiles and stamps

## Goal
Build the data layer that remembers every mark pressed into the sand, and make the physics feel those marks. Nothing is drawn yet (that is T5).

## Spec
`docs/SPEC.md` → "Sand terrain and deformation" → *Deformation patch*, *What leaves marks*, *Persistent sand* (first two bullets). Design: `docs/ARCHITECTURE.md` → "Sand deformation". Read that section first; it explains why this data lives in normal memory rather than on the graphics card.

## Build
- The world is cut into 64 m × 64 m **tiles** on a fixed grid. A tile is created the first time a stamp touches it. Untouched desert stores nothing.
- A tile is a `Uint16Array` of height changes: `quality.deformationSize >= 1024` → 640 × 640 cells (10 cm each), otherwise 320 × 320 (20 cm). The value 32768 means "no change"; one step is 0.25 mm (so the range is about ±8 m).
- `tiles.js` (pure): create/get tiles by grid key, read with bilinear blending (`offsetAt(x, z)` in metres, 0 where no tile exists), write a cell, and track a "dirty rectangle" per tile (the area changed since last asked).
- `stamps.js` (pure, works on the tile set):
  - `stampGroove({ ax, az, bx, bz, width, depth, berm, rough })`: a groove along the segment with soft edges, plus a low ridge (berm) along both sides. Grooves are **floors**: a cell becomes `min(current, −depth × profile)`, so driving the same rut twice does not dig deeper. Berms only raise cells that are not already below zero. `rough` (0..1) adds repeatable jitter to depth for messy gouges.
  - `stampCrater({ x, z, radius, depth, rim })`: a shallow bowl with a raised rim, same floor rule.
  - Stamps that cross tile edges must be seamless.
- `deform.js`: the system. Publishes `game.deform` (the `Deform` contract in `src/types.js`) and calls `game.terrain.setDeformation(offsetAt)` so physics and visuals see the marks. Add one line for it in `src/systems.js` directly after `createTerrain`.
- Create two small files for later tasks, and call them from `deform.js`:
  - `slump.js` exporting `slumpStep(tileSet, dt)` that does nothing yet (T7).
  - `store.js` exporting `createTileStore()` with `load(key)`, `save(key, tile)`, `clear()` that keep tiles in a plain in-memory `Map` for now (T8 makes it permanent).
- Add `deform: { tiles, dirtyCells }` to `snapshot()`.

## Done when
- Unit tests: no tiles until the first stamp; `offsetAt` is 0 on untouched sand; a groove's centre is at `−depth` and its berms are above zero; stamping the same groove twice changes nothing; a groove crossing a tile edge reads continuously (no jump larger than 2 mm between neighbouring samples across the edge); a crater is deepest at its centre with a raised rim; values clamp instead of wrapping around at the range limits; the dirty rectangle covers exactly the stamped area.
- With a groove stamped under it (test hook or unit test with the heightfield), `game.terrain.heightAt` returns dune height minus the groove depth.
- `npm run check` passes.

## Eric sees
Nothing new yet. This is plumbing for the next three tasks.

## Not in this task
Drawing the marks (T5), the vehicle making marks (T6), crumbling walls (T7), saving (T8).
