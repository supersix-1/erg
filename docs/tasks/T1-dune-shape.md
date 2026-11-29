---
id: T1
title: Real dune shapes
milestone: M2
status: in-progress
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
