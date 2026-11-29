---
id: V3
title: Long-travel suspension and good landings
milestone: M4
status: in-progress
who: agent
depends: [V1]
owns: [src/vehicle/suspension.js, tests/unit/suspension.test.js, tests/scenarios/landing.mjs]
---

# V3 — Long-travel suspension and good landings

## Goal
Make big landings feel great: the suspension squashes deep, does not slam, and settles in one motion instead of bouncing.

## Spec
`docs/SPEC.md` → "Driving physics and suspension" → *Suspension for air*, *Why this is stable*, the tuning table.

## Build
- Work inside `springForce` and the suspension numbers in `tuning.vehicles.skiff`. Do not restructure `vehicle.js`.
- Travel: 0.8 m treads, 0.9 m skis.
- Progressive bump stop: in the last 20% of travel the spring stiffens sharply (smooth curve, no step).
- More damping while the spring extends (rebound) than while it compresses.
- Keep the per-contact force cap. Tune so that a 6 m drop onto flat sand uses 85–100% of travel without the hull touching the sand.
- The vehicle should land tail-first and stay planted (centre of mass low and slightly rearward).

## Done when
- Unit tests: force rises faster in the last 20% of travel; rebound damping is larger than compression damping at the same speed; the force is continuous across the bump-stop threshold.
- `tests/scenarios/landing.mjs` on `flat=1`: add a test-only `__erg.drop(height)` hook that places the vehicle `height` metres up, level, at 15 m/s. After drops of 2, 4 and 6 m: peak compression is under 100%; the hull corners never touch the sand; it leaves the ground again at most once and by less than 0.15 m; vertical speed is under 0.1 m/s within 2 s; a `vehicle:landing` event fires with `impactSpeed` within 10% of the expected `sqrt(2 × g × height)`.
- `npm run check` passes.

## Eric sees
Jump off a crest and the skiff lands with a deep, soft squash and stays down.

## Not in this task
Air control and flip assist (V4). Camera reaction to landings (C3).
