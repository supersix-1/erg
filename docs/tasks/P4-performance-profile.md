---
id: P4
title: Profile and remove the worst hitches
milestone: M11
status: todo
who: agent
depends: [R5, T6, F2]
owns: [src/terrain/chunkWorker.js, src/terrain/chunks.js, src/terrain/terrain.js, docs/PERFORMANCE.md]
---

# P4 — Profile and remove the worst hitches

## Goal
Find what costs the most frame time and fix the top offenders, so the game meets 60 fps on a mid-range laptop and 30+ on a recent phone with no visible stutter.

## Spec
`docs/SPEC.md` → "Performance budget and fallbacks" (the whole section).

## Build
- Measure first. Add simple timers (`performance.now()`) around each system's `fixedUpdate` and `update` in `src/game.js`, shown in a debug-only breakdown and included in `snapshot()` as `timings`. Write the before-numbers into `docs/PERFORMANCE.md`.
- Likely fixes, in the order to try them, each only if the numbers say it is needed:
  1. Terrain building causing stutter when driving fast: move `buildCellData` into a Web Worker (`chunkWorker.js`), a separate thread that builds in the background and sends the arrays back.
  2. Deformation texture upload: upload only when something changed; upload only the changed rows if the renderer allows it.
  3. Too many triangles near the vehicle: raise `terrain.nearSpacing` on low and medium.
  4. Per-frame memory allocation (causes periodic pauses): reuse vectors and arrays in hot loops.
- Re-measure and record the after-numbers.
- Eric's devices are the real test: ask him for the FPS counter readings on his laptop and phone before and after.

## Done when
- `docs/PERFORMANCE.md` has before and after tables per system and per preset.
- In a 60 s scripted drive at top speed, no single frame's game-side work (everything except the GPU) exceeds 8 ms on the test machine.
- `npm run check` passes.

## Eric sees
No hitching when driving flat out across new terrain.

## Not in this task
Visual changes, except lowering detail on low presets.
