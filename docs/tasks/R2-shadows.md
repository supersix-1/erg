---
id: R2
title: Sun shadows near the vehicle
milestone: M9
status: todo
who: agent
depends: [S0]
owns: [src/render/shadows.js, tests/scenarios/shadows.mjs]
---

# R2 — Sun shadows near the vehicle

## Goal
Give the vehicle and nearby sand real-time shadows from the low sun: long, soft-edged and stable.

## Spec
`docs/SPEC.md` → "Visual direction" → *Lighting and sky* (second bullet); "Performance budget" (shadow rows).

## Build
- New system `createShadows` in `src/render/shadows.js`; add one line in `src/systems.js` after `createLighting`.
- Use cascaded shadow maps (several shadow textures covering near, middle and far distance). Three.js ships this for the WebGPU renderer in `node_modules/three/examples/jsm/csm/CSMShadowNode.js`; read it and its example before writing.
- Number of cascades comes from `game.quality.shadowCascades` (3, 2 or 1; 0 means no shadows at all). Shadow distance about 150 m on high, 60 m on low.
- Attach to `game.sun.light`. Do not edit `lighting.js`.
- Terrain meshes already set `receiveShadow`; vehicle meshes already set `castShadow`. Terrain should also cast onto itself near the vehicle so ruts and berms shade properly.
- Tune bias so there are no stripes on the sand ("shadow acne") and no gap under the vehicle. A very low sun makes this hard: test at the default 12°.
- Fade shadows out smoothly at the far edge of the last cascade.
- Numbers in `tuning.shadows`.

## Done when
- `tests/scenarios/shadows.mjs` on high and low quality: pictures from chase view and side view show the vehicle's shadow; no console errors; frame time growth under 35% on high on the test machine.
- You have looked at the pictures: one long shadow attached to the vehicle, no stripes on lit sand, no hard cut-off line.
- `npm run check` passes.

## Eric sees
The skiff throws a long shadow across the dunes.

## Not in this task
Shadows of far dunes on each other (R5).
