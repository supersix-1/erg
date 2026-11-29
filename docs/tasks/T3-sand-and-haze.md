---
id: T3
title: Basic sand colour and distance haze
milestone: M2
status: done
who: agent
depends: [S0]
owns: [src/terrain/sandMaterial.js, src/render/atmosphere.js, tests/scenarios/haze.mjs]
---

# T3 — Basic sand colour and distance haze

## Goal
Make the sand and the air look like a desert at golden hour at a basic level: sand colour that shifts with height and slope, and dunes that fade into warm haze in layers toward the horizon.

## Spec
`docs/SPEC.md` → "Visual direction" → *Sand material* (first bullet only) and *Atmosphere* (first bullet).

## Build
- `createSandMaterial(game)` must keep returning one material. Write its colour with TSL nodes: paler on crests, warmer and darker in troughs (use world height and the surface normal's Y). Keep it subtle.
- Haze: replace the plain `THREE.Fog` with a TSL fog node that thickens with distance and thins with height above the ground, so far dunes separate into layers. Tint the haze toward `sky.glowColor` when looking toward the sun (`game.sun.direction`).
- The haze colour at the horizon must match the sky's horizon colour so the join is invisible. Both already read `atmosphere.hazeColor`.
- All numbers go in the `sand` and `atmosphere` sections of `src/tuning.js`, and react to `tuning:changed`.
- Check the current Three.js API in `node_modules/three/src/nodes/fog/` before writing fog code; do not rely on memory.

## Done when
- `tests/scenarios/haze.mjs` saves a chase-view screenshot and a high one (`view: [0, 60, 80]`) with no console errors.
- You have looked at the pictures: the far edge of the terrain is not visible as a line; distant dunes are visibly paler than near ones; crests are lighter than troughs.
- `npm run check` passes.

## Eric sees
Dunes fading away in soft layers toward the horizon instead of ending at a hard edge.

## Not in this task
Ripples, sparkle, disturbed-sand shading (R1). Shadows (R2). Bloom and grading (R3).

## Notes
**What was built.** The sand now has a colour that changes with height and slope: three colours (trough, middle, crest) blended by world height, plus a small lean toward a darker warm colour on steep faces. All of it is a TSL colour node on the one material `createSandMaterial` still returns. The plain `THREE.Fog` is gone: `src/render/atmosphere.js` now sets `scene.fogNode`, a haze that adds up how much air lies between the camera and each pixel (thick near the ground, thinning with height), so a crest that pokes up stays clearer than the trough behind it and far dunes separate into layers. Looking toward the sun the haze takes on the sky's own sun glow. Beyond `atmosphere.hazeEnd` the haze is solid whatever the height, so the edge of the world can never show.

**Shared files touched.** Only `src/tuning.js`, inside the `atmosphere` and `sand` sections (new keys: `hazeSolidStart`, `hazeDensity`, `hazeHeightFalloff`, `hazeBaseHeight`, `hazeSunTint`; `crestColor`, `troughColor`, `troughHeight`, `crestHeight`, `steepColor`, `steepAmount`, `steepStartDeg`, `steepEndDeg`). Existing keys kept their names and values.

**Scenario `tests/scenarios/haze.mjs`.** Saves `haze-chase.png` and `haze-high.png` (the two pictures the task asks for) plus `haze-skyline.png`, `haze-wide.png`, `haze-wide-clear.png` and `haze-wide-flatsand.png`. It freezes the world (`game.paused = true`, set directly so no pause menu appears) and measures from the pictures: (1) no colour step between sky and far sand at the horizon (1.5 of 255; with haze switched off the same test reads 69, so it does catch a visible edge); (2) haze changes nearby sand by under 15 and far dunes by about 75, and pulls far dunes toward the horizon colour; (3) with the colour variation switched on the highest sand gets lighter and the lowest darker. `haze-wide-clear.png` is worth opening once: it is the same view with haze off, and shows the hard edge the haze hides.

**Things the next task should know.**
- The haze colour near the sun copies the sky's glow formula from `src/render/sky.js` (the `pow(toSun, glowSize)` lines in `atmosphere.js`), so the horizon joins the sky invisibly. If R4 (sky polish) changes that formula in `sky.js`, change the same lines in `atmosphere.js`; the seam check in the scenario will fail if they drift apart. `hazeSunTint` (1 = identical to the sky) scales it.
- The haze reads each pixel's world position and the camera position, so it works on any mesh; T2's new terrain only needs to keep using the material from `createSandMaterial(game)`. It assumes terrain farther than `hazeEnd` can be anything, because it is fully hidden.
- `sand.troughHeight` / `crestHeight` are in metres and fit the placeholder dunes (about -7 to +18 m, most between -4 and 14). If T1 changes the dune heights a lot, retune those two (the debug panel has sliders).
- `sand.color` is now the *middle* colour; the sand you see ranges from `troughColor` to `crestColor`. T5 and R1 add to the colour node in `sandMaterial.js` rather than replacing it.
- Eric, for the "feels wrong" sliders: `atmosphere.hazeDensity` (how soon dunes fade), `atmosphere.hazeHeightFalloff` (how much more clearly crests stand out from troughs), `atmosphere.hazeStart` (how far you see crisply).
- WebGPU was not tested (cloud machines cannot draw with it). Everything is plain TSL maths that compiles for both; Eric's real-device check is task P3.
