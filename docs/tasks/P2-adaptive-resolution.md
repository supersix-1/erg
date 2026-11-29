---
id: P2
title: Adaptive resolution
milestone: M11
status: todo
who: agent
depends: [S0]
owns: [src/render/adaptiveResolution.js, src/render/renderer.js, tests/unit/adaptiveResolution.test.js]
---

# P2 — Adaptive resolution

## Goal
Hold the frame rate by lowering the drawing resolution a step when the device struggles, and raising it again when there is room.

## Spec
`docs/SPEC.md` → "Performance budget and fallbacks" → *Adaptive resolution* and the render resolution row.

## Build
- `renderer.js`: let the render scale be changed while running (`setRenderScale(scale)`), keeping the canvas the same size on the page.
- New system `createAdaptiveResolution`; add one line in `src/systems.js` after `createFpsCounter`.
- A pure controller `stepController(state, frameMs, dt, tuning)`: if the frame time has been above target for `adaptive.downSeconds` (about 3 s), go down one step; if it has been comfortably below target for `adaptive.upSeconds` (about 10 s), go up one step. Steps of about 10%, between 50% and the preset's `renderScale`. The gap between the "too slow" and "fast enough" thresholds must be wide enough that it never flips back and forth.
- Target is 60 fps on desktop presets and 30 fps on low.
- Ignore frames while paused or while the tab is hidden. Show the current scale in the FPS counter line.

## Done when
- Unit tests feeding frame times to the controller: steady slow frames step down after the delay; steady fast frames step back up; frame times hovering at the threshold cause no more than one change per 10 s; never leaves the allowed range.
- `npm run check` passes.

## Eric sees
The game stays smooth in heavy moments, going slightly softer instead of choppy.

## Not in this task
Changing presets (P1).
