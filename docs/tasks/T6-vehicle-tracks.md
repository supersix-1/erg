---
id: T6
title: The skiff leaves tracks
milestone: M6
status: todo
who: agent
depends: [V1, T4]
owns: [src/vehicle/tracks.js, tests/unit/tracks.test.js, tests/scenarios/tracks.mjs]
---

# T6 — The skiff leaves tracks

## Goal
Make the skiff mark the sand as it drives: two wide tread ruts with berms, two thin ski lines, craters on hard landings, and deeper messy gouges when the treads spin or slide.

## Spec
`docs/SPEC.md` → "Sand terrain and deformation" → *What leaves marks*, *Tread texture inside the ruts*, *Physics agrees with visuals*.

## Build
- New system `createTracks` in `src/vehicle/tracks.js`; add one line for it in `src/systems.js` after `createVehicle`. It reads `game.vehicle.contacts` and calls `game.deform`.
- Each physics tick, for each tread: take the front-most grounded contact and stamp a groove from where it was last tick to where it is now. Stamping at the front means the rest of the tread rides in its own rut, so the vehicle really sinks in.
- Depth grows with the load on the tread and shrinks a little with speed. Width is the tread width. Berm height is a fraction of depth. All numbers in `tuning.tracks`.
- Skis: a narrow, shallow groove each, no berm.
- Slip: add depth and `rough` in proportion to `slipLong` (wheel spin) and `slipSide` (sliding).
- Cleat marks: every `tracks.cleatSpacing` metres travelled, stamp a short, slightly deeper bar across the tread groove so close-up ruts read as tread marks.
- On `vehicle:landing`, stamp a wide shallow crater under each grounded contact, scaled by `impactSpeed`.
- Do not stamp while the contact is in the air, and do not draw a line across the gap when it touches down again.
- Keep the decision logic pure (`planStamps(prevContacts, contacts, tuning)` returns a list of stamps) so it can be unit tested.

## Done when
- Unit tests: no stamps while airborne; no stamp spanning a jump; depth increases with load; slip increases depth and roughness; cleat bars appear at the configured spacing; a landing produces one crater per grounded contact.
- `tests/scenarios/tracks.mjs` on `flat=1`: after driving 30 m straight, the sand 10 m behind the vehicle under each tread is lower than untouched sand beside it by 60–140% of the configured depth, and higher than untouched at the berm; the hull rides lower than before by roughly the rut depth; after a 3 m drop there is a crater. Pictures saved from behind and above.
- `npm run check` passes.

## Eric sees
Two ruts follow you everywhere, and donuts chew the sand up.

## Not in this task
Drawing (T5). Crumbling walls (T7). Saving (T8).
