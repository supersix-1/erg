---
id: R3
title: Post-processing and film grade
milestone: M9
status: todo
who: agent
depends: [S0]
owns: [src/render/post.js, tests/scenarios/post.mjs]
---

# R3 — Post-processing and film grade

## Goal
Give the whole picture its cinematic finish: glow around the sun and sparkles, filmic contrast, a gentle darkening at the corners, and light film grain.

## Spec
`docs/SPEC.md` → "Visual direction" → *Atmosphere and post-processing*; "Performance budget" (post-processing row).

## Build
- Inside `createPost` in `src/render/post.js`. Keep the contract: `game.post.render()` draws the frame.
- Use the Three.js WebGPU post-processing pipeline with TSL nodes. Its class has been renamed between releases, so open `node_modules/three/src/renderers/common/` and `node_modules/three/examples/jsm/tsl/display/` to see what the pinned version provides. Do not write from memory.
- Full chain (`game.quality.post === 'full'`): scene → bloom (only the brightest parts) → tone mapping (ACES, or AgX; pick by eye and note which) → colour grade (a touch of warmth and contrast) → vignette → film grain.
- Minimal chain (`'minimal'`, phones): tone mapping and vignette only.
- Motion blur only when `game.quality.motionBlur` is true, only from camera movement at high speed, kept subtle.
- Heat shimmer is optional: only if everything else is done and the frame budget allows.
- Every strength in `tuning.post`, live-tunable. Rebuild the chain if a setting that changes its structure is toggled.

## Done when
- `tests/scenarios/post.mjs`: pictures on high and low quality, toward and away from the sun; no console errors on WebGL; frame time growth under 25% on high and under 8% on low on the test machine.
- You have looked at the pictures: the sun glows without washing out the frame; corners are slightly darker; blacks are not crushed; grain is barely visible.
- `npm run check` passes.

## Eric sees
The game suddenly looks like a film still.

## Not in this task
The sky itself (R4).
