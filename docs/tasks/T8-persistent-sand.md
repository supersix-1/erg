---
id: T8
title: Tracks that stay forever, even after a reload
milestone: M6
status: todo
who: agent
depends: [T4]
owns: [src/terrain/deform/store.js, src/terrain/deform/codec.js, tests/unit/codec.test.js, tests/scenarios/persistence.mjs]
---

# T8 — Tracks that stay forever, even after a reload

## Goal
Every mark stays. Drive away and come back, or close the page and reopen it, and the tracks are still there.

## Spec
`docs/SPEC.md` → "Sand terrain and deformation" → *Persistent sand*; "Performance budget" → *Memory for persistent sand*.

## Build
- `codec.js` (pure): shrink a full-detail tile to 256 × 256 (about 25 cm) by averaging, and grow it back by bilinear blending. Compress and decompress the bytes with the browser's built-in `CompressionStream('deflate-raw')` / `DecompressionStream`.
- `store.js`: implement `createTileStore()` for real.
  - Full-detail tiles are kept only for the 3 × 3 tiles around the vehicle (the tile set asks the store when it needs a tile and hands tiles back when the vehicle leaves).
  - A tile handed back is shrunk, compressed and kept in a `Map`, and written to IndexedDB (the browser's built-in database) in the background.
  - Save changed near tiles every few seconds and on `visibilitychange` / `pagehide`.
  - On start, load the index of saved tiles; load each tile's data when the vehicle gets near.
  - Key saved data by world seed, so a different seed is a different desert.
  - Limit: about 200 MB of saved data. Past that, re-shrink the least recently visited tiles to 128 × 128 rather than deleting them.
  - `clear()` wipes memory and IndexedDB for this seed (this is "Reset Desert"; wire it to `game.deform.reset()`).
  - If IndexedDB is unavailable (private browsing), carry on with memory only and do not throw.
- Never block a frame: all database work is asynchronous, and compression runs a tile at a time.

## Done when
- Unit tests: shrink then grow keeps a smooth rut within 2 cm of the original; an untouched tile compresses to under 1 KB; compress then decompress returns identical bytes.
- `tests/scenarios/persistence.mjs`: stamp marks, drive 400 m away and back, and the marks read the same within 3 cm; reload the page and they are still there; after `game.deform.reset()` and a reload they are gone. No console errors.
- `npm run check` passes.

## Eric sees
Come back tomorrow and yesterday's tracks are still in the sand.

## Not in this task
The Reset Desert button itself (U2).
