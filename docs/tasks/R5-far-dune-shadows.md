---
id: R5
title: Dunes shading each other in the distance
milestone: M9
status: todo
who: agent
depends: [R1, R2]
owns: [src/terrain/chunks.js, src/terrain/terrain.js, src/terrain/sandMaterial.js, tests/unit/sunVisibility.test.js, tests/scenarios/far-shadows.mjs]
---

# R5 — Dunes shading each other in the distance

## Goal
Give the whole landscape the long shadows of a low sun, beyond the reach of the real-time shadows: every far dune's shaded side and the shadow it throws across the next trough.

## Spec
`docs/SPEC.md` → "Visual direction" → opening paragraph and *Lighting and sky* ("Baked or approximated shadows for far dunes").

## Build
- When a terrain square is built, compute for each vertex how much of the sun it can see: step from the vertex toward the sun (`game.sun.direction`) through `heightAt` for about 8 steps of growing length; if the sand rises above the line to the sun, the vertex is in shadow. Soften the result (how far below the line the sand is) so the edge is not jagged.
- Store it as a per-vertex attribute. In the sand material, multiply the direct sunlight by it, blending from the real-time shadows near the vehicle to this value beyond their range, so shadows are never applied twice.
- Put the calculation in a pure function for unit tests. It adds to terrain build cost; stay inside `terrain.buildBudgetMs` per frame.
- If the sun direction changes (panel slider), rebuild squares gradually.

## Done when
- Unit tests: a point behind a tall ridge (on the side away from the sun) is in shadow; a point on the sunward slope is lit; a flat plain is fully lit.
- `tests/scenarios/far-shadows.mjs`: pictures from a high view show dark lee sides and shadow bands in the troughs out to the haze; `terrain.maxBuildMs` still under 6; no console errors.
- You have looked at the pictures: no visible line where real-time shadows hand over to the approximated ones.
- `npm run check` passes.

## Eric sees
The whole desert striped with long evening shadows.

## Not in this task
Changing the real-time shadows (R2).
