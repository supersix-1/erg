---
id: S0
title: Project skeleton
milestone: M1
status: done
who: agent
depends: []
owns: []
---

# S0 — Project skeleton

## Goal
A game that starts in the browser with a sky, a sun, placeholder sand, a placeholder vehicle you can drive with the keyboard, an FPS counter, a tuning panel, automated checks, and a publish pipeline.

## What exists (all done)
- Vite + Three.js (WebGPU renderer with WebGL fallback) + Rapier, all pinned in `package.json`.
- The frame loop with fixed 60-per-second physics ticks (`src/game.js`, `src/core/loop.js`).
- Every system wired in `src/systems.js`, with empty slots for spray, audio and UI.
- Contracts in `src/types.js`. Settings in `src/tuning.js`. Player preferences in `src/core/settings.js`.
- Placeholder dunes, a placeholder terrain mesh, a stand-in vehicle and a stand-in camera. Later tasks replace each one.
- `npm run check`: lint, unit tests, task-file validation, build, size budget, browser smoke test.
- GitHub Actions: `ci.yml` runs the checks on every pull request; `deploy.yml` publishes `main` to GitHub Pages.
