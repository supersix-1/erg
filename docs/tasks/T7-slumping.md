---
id: T7
title: Rut walls crumble, then settle
milestone: M6
status: todo
who: agent
depends: [T4]
owns: [src/terrain/deform/slump.js, tests/unit/slump.test.js]
---

# T7 — Rut walls crumble, then settle

## Goal
Make fresh rut walls crumble for a second or two after they are made, then freeze for good.

## Spec
`docs/SPEC.md` → "Sand terrain and deformation" → *Slumping*, *Slumping only right after a mark is made*. Design: `docs/ARCHITECTURE.md` → "Sand deformation" → *Slumping*.

## Build
- Fill in `slumpStep(tileSet, dt)` in `slump.js`. It works on the tile data in normal memory (not on the graphics card), only on recently stamped areas.
- Keep a short list of "fresh" rectangles: each stamp's dirty rectangle, grown by a few cells, with a timer of `deform.slumpSeconds` (about 1.5 s).
- Each tick, for every cell in a fresh rectangle: if the height step to a neighbour is steeper than `deform.slumpAngleDeg` (33°), move a fraction of the excess from the high cell to the low cell. Moving sand this way keeps the total amount of sand the same.
- When a rectangle's timer runs out, drop it. Nothing ever changes there again unless it is stamped again.
- Skip everything when `game.quality.slumping` is false.
- Cap the work: at most `deform.slumpMaxCells` cells per tick; if there are more, process the oldest rectangles first.

## Done when
- Unit tests: a vertical-walled trench ends with no wall steeper than 34° after 2 s; the sum of all cell values is unchanged (within rounding); a slope gentler than the limit is untouched; nothing changes after the timer expires; nothing changes when slumping is off; slumping across a tile edge leaves no seam.
- 2 s of slumping on a 60 m rut costs under 1 ms per tick in the unit test.
- `npm run check` passes.

## Eric sees
The crisp edge of a fresh rut softens just behind the skiff.

## Not in this task
A graphics-card version of slumping. Only consider it later if profiling shows this costs too much.
