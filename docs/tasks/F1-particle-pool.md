---
id: F1
title: Particle pool for sand spray
milestone: M7
status: todo
who: agent
depends: [S0]
owns: [src/fx/particles.js, tests/unit/particles.test.js, tests/scenarios/particles.mjs]
---

# F1 — Particle pool for sand spray

## Goal
Build the engine that draws thousands of flying sand grains and dust puffs cheaply. Nothing triggers it yet (that is F2).

## Spec
`docs/SPEC.md` → "Sand spray and effects" → *How it is built*; "Performance budget" (particle counts). Design: `docs/ARCHITECTURE.md` → "Particles".

## Build
- New system `createParticles` in `src/fx/particles.js`; add one line in `src/systems.js` **before** `createSpray`. It publishes `game.particles` (the `Particles` contract in `src/types.js`).
- Fixed pool of `game.quality.particles` slots, used as a ring: new particles overwrite the oldest.
- **No per-frame simulation.** When a particle is launched, write its start position, start velocity, birth time, lifetime, size and a random seed into per-instance attributes, once. The vertex shader works out where it is now from `age = time − birth`: start + velocity × age, slowed by drag, pulled down by gravity, and (for dust) pushed along by the wind. A particle older than its lifetime is drawn with zero size.
- Two kinds, two draw calls:
  - **grain**: small, sharp, sunlit specks; short life (about 0.6–1.2 s); fall fast.
  - **dust**: soft, larger puffs that grow and fade over 2–4 s and drift downwind (+X). Dust takes the sand colour and glows when the sun is behind it (brighter when the view direction is close to the sun direction).
- Each is one instanced quad that always faces the camera. No sorting. Dust blends softly; grains can be opaque.
- Upload only the range of the attribute buffers that changed this frame.
- Must work on both WebGPU and WebGL. Use instanced attributes and TSL only: no compute shaders. Check `node_modules/three/examples/` for the current instancing API before writing.
- Keep the ring bookkeeping pure (`allocate(count)` returns the slots to write) for unit tests.
- Numbers in `tuning.spray.particles`. Add `particles: { alive, capacity }` to `snapshot()`.

## Done when
- Unit tests: allocation wraps around; asking for more than the capacity is clamped; the alive count never exceeds capacity; a particle's position at a given age matches a reference calculation in JavaScript.
- `tests/scenarios/particles.mjs`: a test hook emits a burst of each kind; pictures at 0.2 s and 1.5 s show grains fallen and dust drifting; with the pool full on `quality=high` the frame time grows by less than 25% on the test machine; no console errors.
- `npm run check` passes.

## Eric sees
Nothing yet, unless the test burst is triggered.

## Not in this task
Deciding when and where to spray (F2, F3).
