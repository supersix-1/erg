---
id: F2
title: Sand spray from the treads and skis
milestone: M7
status: todo
who: agent
depends: [F1, V1]
owns: [src/fx/spray.js, src/fx/sprayRules.js, tests/unit/sprayRules.test.js, tests/scenarios/spray.mjs]
---

# F2 — Sand spray from the treads and skis

## Goal
Throw sand where the vehicle works the surface: a big fan off the outside tread in a hard turn, twin plumes when accelerating, a thin trail when cruising, a ring on hard landings, and a small wake off the skis.

## Spec
`docs/SPEC.md` → "Sand spray and effects" (all of it except crest drift). This is a headline feature: "Hard turns at speed throw sheets of sand off the outside of the turn."

## Build
- `sprayRules.js` (pure): from one contact's `slipSide`, `slipLong`, `load`, speed and side, return what to emit: how many grains and dust puffs per second, at what speed, in what direction, with how much spread. One function per effect in the spec's table: turn spray, roostertail, cruise trail, ski spray. Each has a threshold and scales smoothly above it; nothing switches on abruptly.
  - Turn spray leaves the **outside** tread, angled up and away from the turn and slightly back.
  - Roostertail goes straight back and up from both treads.
- `spray.js` (the system already in `src/systems.js`): each frame, read `game.vehicle.contacts`, run the rules, and call `game.particles.emit`. Carry fractional particles over between frames so low rates still emit. Emit along the path travelled this frame, not all at one point, so fast movement leaves no gaps.
- Landing burst: on `vehicle:landing`, a ring of grains and dust outward from each grounded contact, scaled by `impactSpeed`.
- Scale all rates by `game.quality.particles / 20000` so phones emit proportionally fewer.
- Numbers in `tuning.spray`.

## Done when
- Unit tests: nothing below thresholds; rates rise with slip; turn spray direction points to the outside of the turn and upward for both left and right turns; the roostertail points backward; the rate carry-over emits the right total over many frames.
- `tests/scenarios/spray.mjs` on `flat=1`: cruising straight gives a small alive count; a full-speed handbrake turn gives at least 10× more; a 4 m drop produces a burst. Pictures saved for each from the chase view and from the side.
- You have looked at the turn picture: there is a clear fan of sand off the outside tread.
- `npm run check` passes.

## Eric sees
Sheets of sand flying off the outside of every hard turn.

## Not in this task
Wind off dune crests (F3). Sound (A1).
