---
id: V3
title: Long-travel suspension and good landings
milestone: M4
status: done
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

## Notes

**Built.** `springForce` now has a smooth progressive bump stop (travel is unchanged: 0.8 m treads, 0.9 m skis), damping that grows faster than speed, and extra damping inside the bump stop, all inside `src/vehicle/suspension.js` (pure maths, `vehicle.js` is untouched: it already hands each contact's whole tuning entry to `springForce`). With the new numbers a level drop onto flat sand at 15 m/s squeezes the springs to about 79% / 88% / 95% of travel for 2 / 4 / 6 m, the lowest hull corner stays 0.19 / 0.11 / 0.05 m above the sand, the skiff does not leave the ground again, vertical speed is under 0.01 m/s two seconds after touchdown, and `impactSpeed` is within 5% of `sqrt(2 g h)`. A new test hook `__erg.drop(height)` and `tests/scenarios/landing.mjs` check all of that in the browser, with pictures; `tests/unit/suspension.test.js` covers the spring maths.

**How the force works (and why it is not just "stiffer").**
- Spring: plain `stiffness x squeeze` up to `bumpStart` (0.8) of the travel; after that it adds `bumpForce x u^2` where `u` runs 0..1 over the last 20%. The force and its slope are continuous at the threshold (no step, no kink); the stop keeps stiffening if squeezed past full travel.
- Damper: `(damping + dampingQuad x speed) x speed`, for squeezing (`compressionDamping`) and springing back (`reboundDamping`, larger) alike. At ordinary speeds the old gentle damper is what you feel (so driving is unchanged); at 10 m/s the speed-squared part does most of the work. Inside the bump stop all damping is multiplied by `1 + bumpDamping x u^2` (a rubber-like stop that soaks energy up instead of throwing it back).
- I tried the obvious route first (stiffer spring, bigger bump stop, little damping) and it cannot work: a 6 m drop is about 200 kJ, which must be absorbed in under 0.8 m of travel by contacts capped at 30 kN, so most of it has to be dissipated, not stored; a spring-only stop stores it and returns it as a 1 to 3 m bounce, and a strong plain damper makes every dune bump harsh. The per-contact caps (`maxForce` 30 kN treads, 20 kN skis) are unchanged.
- The skis are damped nearly as hard as the treads (`dampingQuad` 190 versus 200): with the old light ski damping the nose dives (up to 0.5 rad) on a level landing. The ski spring reaches 0.1 m lower than the tread's, so on a level drop the skis touch a hair (about 0.01 s) before the treads.

**Shared files touched.**
- `src/tuning.js`, `vehicles.skiff.tread` and `vehicles.skiff.ski`: added `dampingQuad`, `bumpStart`, `bumpForce`, `bumpDamping`. No existing value was changed (stiffness, damping, caps, travel, mass, centre of mass are as V1 left them).
- `src/debug/hooks.js`: added the test-only helper `drop(height)` (it just sends `vehicle:place` with `{lift: height, speed: 15}`). Nothing renamed.
- `src/types.js`, `src/systems.js`: untouched.

**For the next tasks.**
- V4 (air control and flip assist): the new suspension absorbs landings instead of bouncing, which is what we want, but it also means a skiff that comes down on a flank at about 50 degrees of roll no longer springs back up the way the old soft springs sometimes did. I measured 150 desert seeds with the unit test's one-minute mixed-driving script (flips over in 3 of 150 now, 2 of 150 before) and with flat-out runs east and west (1 and 1 now, 2 and 1 before): the same, so nothing got worse, but the rare flips are all "one side lifts off on a turn at speed and rolls about 1 rad/s in the air, then lands near the tip-over angle". Air control and anti-flip are the real fix for that.
- Landing "tail first": the suspension cannot choose which end lands first, the attitude at takeoff decides. The centre of mass (`comY -0.45`, `comZ 0.3`) was already low and slightly rearward and I left it alone (moving it changes how the skiff drives, which belongs to V1). On a level drop the pitch stays under 0.03 rad, so it lands flat.
- `c.compression` on a contact is clamped to 1, so "bottomed out" shows as exactly 1.0 (the scenario checks `< 0.999`).
- The drop hook measures height from where the skiff would rest, so the real free fall is about 0.08 m (treads) to 0.18 m (skis) shorter than `height`: that is why `impactSpeed` is 1% to 5% under `sqrt(2 g h)`.
- Numbers worth Eric's eye (debug panel, `vehicles.skiff.tread` and `.ski`): `dampingQuad` (how firmly a big landing is caught: higher = shallower squash, harsher thump), `bumpForce` and `bumpDamping` (how the last 20% of travel feels), `reboundDamping` (how fast it settles). Everyday driving feels the old `compressionDamping` and `reboundDamping`.
- `docs/ARCHITECTURE.md` "Test hooks" does not mention `drop(height)`, and "Vehicle physics" does not mention the bump stop or the speed-squared damping; the coordinator may want to add a sentence (it is not in `owns`).
- The one timing-based unit test (`dunes.test.js`, "is fast") failed once while the machine was busy with other agents and passed on a re-run; it is not related to this task.

**Not met.** Nothing: every "Done when" line passes.
