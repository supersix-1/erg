---
id: F3
title: Wind blowing sand off the dune crests
milestone: M7
status: todo
who: agent
depends: [F1, T1]
owns: [src/fx/crestDrift.js, tests/unit/crestDrift.test.js, tests/scenarios/crest-drift.mjs]
---

# F3 — Wind blowing sand off the dune crests

## Goal
Add life to the landscape: thin streamers of fine sand blowing off nearby dune crests.

## Spec
`docs/SPEC.md` → "Sand spray and effects" → *Crest drift*.

## Build
- New system `createCrestDrift`; add one line in `src/systems.js` after `createSpray`.
- Find crests near the camera without any new terrain API: scatter repeatable sample points (from `hash2`) in a ring 20–150 m around the camera and keep those where the sand is higher than the points a few metres up-wind and down-wind and the down-wind side falls away steeply.
- Search a small batch of points per frame (a fixed budget), keep a list of found crest points, and drop those that fall out of range.
- Emit slow dust from the crest points, moving with the wind (+X) and slightly up, with gusts (strength varies slowly with time and position).
- Use only a small share of the pool (`spray.crestShare`, about 10%). Off when `game.quality.name` is `low`.
- Keep crest finding pure for unit tests.

## Done when
- Unit tests: on a synthetic ridge the finder returns points on the ridge line and none on the flat; the per-frame search budget is respected.
- `tests/scenarios/crest-drift.mjs`: after 5 s standing still, some particles are alive on `quality=high` and none on `quality=low`. Picture saved.
- `npm run check` passes.

## Eric sees
Wisps of sand streaming off the sharp tops of dunes.

## Not in this task
Any change to the dune shape.
