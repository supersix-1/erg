---
id: V1
title: Skiff physics: a rigid body riding on spring contacts
milestone: M3
status: in-progress
who: agent
depends: [S0]
owns: [src/vehicle/vehicle.js, src/vehicle/contacts.js, src/vehicle/suspension.js, src/vehicle/traction.js, src/vehicle/assists.js, tests/unit/vehicle.test.js, tests/unit/suspension.test.js, tests/unit/traction.test.js, tests/scenarios/driving.mjs]
---

# V1 — Skiff physics: a rigid body riding on spring contacts

## Goal
Replace the stand-in vehicle with real physics: one heavy rigid body held off the sand by springs along two rear treads and two front skis, which drives, brakes, steers and slides.

## Spec
`docs/SPEC.md` → "Driving physics and suspension" (*Contact points*, *Hidden contact points*, the tuning table) and "Vehicle" → *Layout*. Design notes: `docs/ARCHITECTURE.md` → "Vehicle physics".

## Build
- One Rapier **dynamic** body. Set mass (3,000 kg), centre of mass (low, slightly rearward) and rotational inertia explicitly. There is **no terrain collider**: the ground is felt only through `game.terrain.heightAt` / `normalAt`.
- `contacts.js` (pure): from the vehicle definition in `tuning.vehicles.skiff`, build the list of contact points in hull coordinates: 6 per tread (evenly spaced, more than the visible wheels) and 2 per ski.
- Each tick, for each contact: find its world position, sample the sand height under it, work out how far the spring is squeezed and how fast, and push the body up at that point with `suspension.js`'s pure `springForce(compression, speed, params)`. Never pull down. Cap each force (a single spike must not launch the vehicle).
- `traction.js` (pure): given a contact's ground velocity, its rolling direction and its load, return the grip force. Treads: strong lengthwise, medium sideways, so the rear can slide. Skis: very low lengthwise, strong sideways along the direction the ski points. Grip can never exceed `load × friction`.
- Drive and brake act through the tread contacts. Steering turns the skis, plus a small left/right tread speed difference for tight turns at low speed. Handbrake locks the treads.
- Stop the hull sinking into the sand: stiff push-out springs at the hull's 8 corners.
- Rapier keeps forces until told otherwise: call `body.resetForces(true)` at the start of every tick, then add this tick's forces.
- Fill in **every** field of `VehicleState` (see `src/types.js`), including `contacts[]` with `grounded`, `compression`, `load`, `slipSide`, `slipLong`. Emit `vehicle:landing` with `impactSpeed` when the vehicle touches down after `airTime > 0.15`.
- `action:reset` puts the vehicle upright just above the sand where it is, with zero speed.
- Create `assists.js` exporting `applyAssists(ctx)` that does nothing yet, and call it once per tick (task V4 fills it in).
- Remove the stand-in (`stepStandIn`, `tuning.vehicles.skiff.standIn`). Starting numbers: tread spring ≈ 8,000 N/m per contact, compression damping ≈ 800, rebound ≈ 1,500 N·s/m, travel 0.8 m; skis softer, travel 0.9 m. Top speed target 25 m/s (90 km/h) on flat sand.
- Add to `snapshot().vehicle`: `up` (the hull's up vector), `headingDeg`, `groundedContacts`, `angularSpeed`.

## Done when
- Unit tests for `springForce` (zero when fully extended, grows with compression, damping opposes motion, never negative, capped), for traction (never exceeds the friction limit, opposes sliding, zero with zero load) and for the contact layout (symmetric left/right, counts as specified).
- `tests/scenarios/driving.mjs`, on `flat=1`: at rest for 3 s the vehicle is still (speed < 0.05 m/s) and level; holding W for 15 s reaches 21–29 m/s; W + D for 5 s turns right by more than 45°; S brings it to a stop from full speed. On dunes: 60 s of scripted mixed input never produces a non-number, the hull centre is never more than 0.3 m below the sand, and the hull is right way up in more than 90% of samples. Running the same script twice ends in the same place (within 1 mm).
- `npm run check` passes.

## Eric sees
The box now has weight: it squats when it accelerates, dips when it brakes, leans in turns and slides its tail out.

## Not in this task
Moving visual parts (V2), bump stops and landing tuning (V3), air control and flip reset polish (V4), ruts (T6).
