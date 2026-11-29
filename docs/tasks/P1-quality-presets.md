---
id: P1
title: Automatic quality presets
milestone: M11
status: todo
who: agent
depends: [S0]
owns: [src/core/quality.js, src/core/benchmark.js, tests/unit/quality.test.js, tests/unit/benchmark.test.js]
---

# P1 — Automatic quality presets

## Goal
Pick Low, Medium or High automatically the first time the game runs on a device, remember it, and let the player override it.

## Spec
`docs/SPEC.md` → "Performance budget and fallbacks" → *Quality presets*.

## Build
- `benchmark.js`: on first run, measure real frame times for about 2 seconds while the game is already showing (start on Medium). Use the middle value (median), ignoring the first half second. Turn the result into a preset with a pure function `presetFromFrameTime(ms, isPhone)`.
- Remember the result with a new setting `benchmarkedQuality` (add it to `DEFAULTS` in `src/core/settings.js`). Order of preference at start-up: `?quality=` in the URL, then the player's `quality` setting if not `'auto'`, then the remembered benchmark, then the device guess.
- A preset change needs a reload to apply fully. If the benchmark picks something different from what is running, save it and apply it on the next start; do not reload under the player.
- Re-run the benchmark if the game version changes (keep a version number with the saved result).

## Done when
- Unit tests: `presetFromFrameTime` thresholds; the order of preference; a wrong or corrupt saved value falls back safely.
- `npm run check` passes.

## Eric sees
The game picks sensible quality by itself on the laptop and the phone.

## Not in this task
Changing resolution on the fly (P2). The settings menu (U2).
