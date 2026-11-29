---
id: R4
title: Sky polish
milestone: M9
status: todo
who: agent
depends: [S0]
owns: [src/render/sky.js, tests/scenarios/sky.mjs]
---

# R4 — Sky polish

## Goal
Finish the sky: a richer gradient, a soft believable sun glow, and faint high haze.

## Spec
`docs/SPEC.md` → "Visual direction" → *Lighting and sky* (third bullet).

## Build
- Inside `createSky` in `src/render/sky.js`. It must stay a single TSL node set on `scene.backgroundNode`.
- Gradient with three stops (horizon haze, mid sky, zenith) and a warm band spreading sideways from the sun along the horizon.
- Sun: a small bright disc, a tight inner glow and a wide soft outer glow.
- Faint high haze: thin, soft streaks using cheap procedural noise, lit warm near the sun. Nearly static.
- Changing `sun.elevationDeg` or `sun.azimuthDeg` in the panel must move the sun live and keep the sky consistent (this is the hook for a time-of-day slider later; do not build the slider).
- Keep the horizon colour equal to `atmosphere.hazeColor` so the terrain haze still blends in.
- Numbers in `tuning.sky`.

## Done when
- `tests/scenarios/sky.mjs` saves pictures looking toward the sun, away from it and straight up; no console errors.
- You have looked at the pictures: no visible banding or seam; the join between sky and far dunes is invisible.
- `npm run check` passes.

## Eric sees
A sky worth taking a screenshot of.

## Not in this task
Clouds, stars, night, a time-of-day slider.
