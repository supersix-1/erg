---
id: T1
title: Real dune shapes
milestone: M2
status: done
who: agent
depends: [S0]
owns: [src/terrain/dunes.js, tests/unit/dunes.test.js]
---

# T1 — Real dune shapes

## Goal
Replace the placeholder inside `duneHeight()` so the desert has believable dunes: sharp crests, long gentle slopes facing the wind, short steep slip faces behind, flat stretches between dune fields.

## Spec
`docs/SPEC.md` → "Sand terrain and deformation" → *Base dunes*.

## Build
- Keep the signature `duneHeight(x, z, seed, t)` and keep it a pure function: same inputs, same answer, no stored state, no `Math.random()`. Use `hash2` / `createRng` from `src/core/rng.js` for any randomness.
- Wind blows toward **+X**. Crests run roughly along Z. The gentle (windward) side faces −X; the steep (lee) side faces +X.
- Layer it: (1) a slow large-scale mask that makes some areas big dune fields and others nearly flat, (2) the main dune ridges, with a lopsided profile, bent by domain warping so crest lines curve and fork, (3) a smaller secondary set of dunes at a different angle, (4) no fine ripples here (those are surface shading, task R1).
- Nothing may be steeper than dry sand can hold: about 34°. Clamp or reshape so the lee face sits at 30–34° and never exceeds it.
- Typical dune height 6–25 m, crest spacing 80–200 m. Put every shape number in the `terrain` section of `src/tuning.js`.
- It runs hundreds of thousands of times while terrain builds. Keep it cheap: no object allocation, at most about 6 noise lookups per call.

## Done when
- `tests/unit/dunes.test.js` covers, and passes: same seed gives same height; different seeds differ; continuous (existing test); over 50,000 scattered sample points the steepest slope is ≤ 35°; at least 3% of points are steeper than 25° and at least 40% are gentler than 12°; slopes falling toward +X are on average at least 1.5× steeper than slopes rising toward +X; heights stay between −10 m and 50 m; 200,000 calls finish in under 400 ms.
- `npm run check` passes.
- You have looked at `artifacts/smoke-webgl.png` and the dunes read as dunes, with visible crest lines.

## Eric sees
Dunes with knife-edge crests and a clear steep side, instead of smooth rolling hills.

## Not in this task
The terrain mesh (T2), the sand's colour and shading (T3, R1), ruts (T4).

## Notes

**What was built.** `duneHeight()` in `src/terrain/dunes.js` now makes real dunes. A very slow "field" mask makes big dune fields with nearly flat sand between them (about 20% of the desert is flat, about two thirds is dune field). The main ridges are a lopsided sawtooth along X: a long gentle windward slope that rises to a knife-edge crest, then a straight steep face. The steep face's width is worked out from the dune's height and how much the warp squeezes it, so its slope stays at `leeSlopeDeg` (31 by default) wherever the crest lines bend. A second, lower, slightly leaning set of ridges with a different warp is merged in with `max`, which makes crest lines cross, merge and fork. Small gentle cross ridges at 35 degrees ride on the windward slopes only (never on a steep face). Measured over 20 seeds and up to a million points: steepest slope 32 to 33.2 degrees (limit 35), about 11% of ground steeper than 25 degrees, about 79% gentler than 12 degrees, falling-toward-+X slopes about 3.4 times steeper than rising ones, heights 0 to 25 m, 200,000 calls in about 90 ms, three noise lookups per call, no allocation.

**Shared file touched.** `src/tuning.js`, only inside the `terrain:` section. `duneHeight` and `duneSpacing` keep their names and meaning ("typical", since dunes now vary around them); 28 new values were added (heights, lee angle, field size and edge softness, warp, second ridge set and its warp shares, cross ridges and where on the slope they grow and fade, start area). Every look number is one of these sliders and is read from the tuning at the moment of use; a unit test names any slider that changes nothing, or that makes the desert turn to NaN ("not a number") when dragged to 0. `src/terrain/heightfield.js` still documents `terrain` tuning as `{duneHeight, duneSpacing}` in a comment; the comment is out of date but harmless and that file is not owned by T1.

**For the next task.**
- The area within 700 m of the start (`startFieldRadius`) is always dune field, fading out over the next 900 m, so the first view is dunes and not a flat patch. The slope at the start point is under 25 degrees for seeds 1 to 5 (about 13 degrees for seed 1).
- `leeSlopeDeg` is capped at 33 inside the function whatever the slider says. Warping can add a degree or two on top, so the very steepest ground can reach about 35 degrees if the slider is dragged to the top.
- Only safety limits are fixed constants at the top of `dunes.js`, on purpose: the 33 degree cap on the steep face, the smallest and largest share of a dune the steep face may take (a zero there would divide by zero), the floor of 0.55 on how much the warp may stretch a dune (so a stretched dune cannot grow absurdly tall), and the smallest width of a soft blend zone (0.01, so a slider dragged to 0 cannot divide by zero). Every look number is a slider, including the dune-field edge softness (`fieldEdgeWidth`), the cross-ridge ramp and fade window (`crossRise`, `crossFadeStart`, `crossFadeEnd`) and the second set's warp shares (`secondBigWarp`, `secondSmallWarp`). Those two shares do more than help the blends join: they set how differently the second set's crest lines bend compared with the main set's (the default big share is negative, so it bends the opposite way), which is what makes crest lines cross, merge and fork. The debug panel gives a slider whose default is negative a range from three times that value up to 0, so `secondBigWarp` cannot be dragged above 0 there; edit `src/tuning.js` for that.
- Crests are sharp in the data (a real corner in the height), but the placeholder terrain mesh is 6 m squares, so crests look softer on screen than they are. T2's finer near chunks (16 m squares with 33 vertices, about 0.5 m) will show them properly.
- The unit test for the 200,000-call speed limit has about four times the headroom here; if a very slow machine ever makes it flaky, run it again before suspecting the code.

**Done-when check.** All lines met. I looked at `artifacts/smoke-webgl.png` (the dunes read as dunes: sharp crest lines with dark steep faces on the downwind side, long gentle slopes, haze fading the far dunes) and at extra views from the side, above and the lee side.

**Repair round 1.** The six look numbers that were hidden in `dunes.js` (the second set's two warp shares, the three cross-ridge ramp and fade positions, and the dune-field edge softness) are now sliders in the `terrain:` section with their old values as defaults. I compared 120,000 heights (seeds 1 to 3) before and after: they are identical to the last digit, so nothing looks different. I looked at the new `artifacts/smoke-webgl.png` again: same dunes, with visible crest lines and dark steep faces on the downwind side.

**Coordinator note (after merging the wave).** T2 added seven mesh-building numbers to the same `terrain` tuning section (`splitFactor`, `minCell`, `cellVerts`, `viewDistance`, `skirtDepth`, `buildBudgetMs`, `calmBuildMs`). They are read by `terrain.js` and `chunks.js`, not by `duneHeight`, so the "reads every shape slider live" test now skips exactly those seven names. Every other key in the section, including any new dune slider, is still tested.
