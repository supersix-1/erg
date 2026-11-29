---
id: V1
title: Skiff physics: a rigid body riding on spring contacts
milestone: M3
status: done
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

## Notes

**Built.** The skiff is one Rapier dynamic body (3,000 kg, low and slightly rearward centre of mass, explicit inertia, no colliders). Every tick it asks `game.terrain.heightAt`/`normalAt` under 16 hidden spring contacts (6 per tread, 2 per ski) and adds spring, grip, engine and brake forces at the point where each contact meets the sand, plus 8 stiff hull-corner push-out springs. Treads are belts with their own speed (`slipLong` = belt speed minus ground speed): engine, brakes, handbrake, rolling resistance and a small outer-pushes-harder tread difference at low speed move the belts, and the sand's grip moves the vehicle. Skis steer, and their steering angle is limited at speed by `ski.maxLateralAccel` (without that limit full lock at 25 m/s spins it out). The stand-in (`stepStandIn`, `standIn` tuning) is gone. Pure logic is in `contacts.js`, `suspension.js` and `traction.js`; `assists.js` is an empty `applyAssists(ctx)` called once per tick after the forces are added (the context object is reused every tick).

**Shared files touched.**
- `src/tuning.js`: replaced `vehicles.skiff.standIn` with the real settings (`mass`, `comY/comZ`, `inertia*`, `hull`, `tread`, `ski`); `size` is unchanged. All of it is live from `game.tuning`; changing a `vehicles.skiff.*` slider also rebuilds the contact layout and mass properties.
- `src/types.js`: added `VehicleState.angularVelocity`; added the event `vehicle:place` (`{x?, z?, yawDeg?, lift?, speed?}`: stand the vehicle upright and level, used by the scenario and available to V3's `drop` hook as `{lift: height, speed: 15}`); reworded the `vehicle:landing` comment (it is now sent by V1, after more than 0.15 s of airtime, for every landing: listeners decide what is hard).
- `src/debug/hooks.js`: `snapshot().vehicle` gained `up`, `headingDeg` (0 = facing -Z, 90 = +X, grows when turning right), `groundedContacts`, `angularSpeed`. Nothing renamed.
- `src/systems.js` is untouched.

**For the next tasks.**
- V2: contacts are in `state.contacts` in this order: left tread front to back (6), right tread (6), left ski (2), right ski (2). `compression` is 0..1 of the travel (0.8 m treads, 0.9 m skis). `contacts[i].point` is the sand under the mount. At rest the hull centre is about 1.1 m above flat sand (belly 0.55 m up): the springs hang 0.55 m below the hull at rest, so the placeholder model (hull slab at 1.1 m, treads reaching only 0.85 m below centre) visibly floats about 0.25 m until V2 draws the wheels at the contacts.
- V3: bump stops go inside `springForce` (it already receives the params entry that has `travel`). Today a 6 m drop onto flat sand (`vehicle:place {lift: 6, speed: 15}`) bottoms out the springs (compression 100%) and the hull centre dips to about 0.28 m above the sand, so the hull corners do touch it; that is yours to fix. Impact speeds already match `sqrt(2 g h)` within 2%.
- V4: `applyAssists(ctx)` gets `{game, body, state, input, def, forward, up, right, h}`; forces/torques added to `body` there are kept for this tick. `action:reset` currently calls the same `place()` as `vehicle:place` (upright, level, where it is, same heading, 0 speed, springs just touching).
- A tread's engine pushes with `driveForce` that fades to zero at `topSpeed` (28.5 m/s, which settles near 25 m/s with rolling resistance). Pedals: the brake pedal brakes while rolling forward at more than 0.5 m/s, and reverses below that. With no pedal pressed, a light "idle brake" (`idleBrakeForce`, fading out by `idleBrakeSpeed`) slows the skiff below a couple of metres per second, and below `parkSpeed` (0.3 m/s) the treads lock like a handbrake, so a parked skiff stays put on dune slopes up to about 16 degrees (across a slope it may still creep a few cm/s). On steeper faces it cannot stop a rolling skiff and it keeps going until the slope eases; the handbrake holds it. Pressing any pedal unlocks it.
- Numbers worth Eric's eye (all in `vehicles.skiff` in the debug panel): `ski.maxLateralAccel` (turn sharpness at speed; higher spins out sooner), `ski.muSide` and `tread.muSide` (the balance between the nose holding and the tail sliding; the nose is set to let go first so full lock at speed pushes wide instead of spinning), `tread.driveForce` (acceleration), `tread.brakeForce`, `tread.idleBrakeForce`, `comY`, `inertia*`. Squat and nose dip are only about 2 to 3 degrees with the starting spring numbers; softer springs or a higher centre of mass make them bigger.
- Ski stiffness 4700 is chosen so the hull sits level on flat sand (nose within 0.02 degrees); if the tread numbers change, re-level it.
- Tests: `tests/unit/vehicle.test.js` also runs the real vehicle on the real Rapier engine in Node (about 2 s), including a test that zeroes or triples every setting in turn and checks nothing becomes a bad number (the debug panel can do that). The browser scenario plays its scripts inside one `page.evaluate` with real key events, so two runs match exactly; flat-out runs across the dunes are in it as well, east and west, which is the roughest ride the placeholder dunes give.
- `docs/ARCHITECTURE.md` "Vehicle physics" does not mention the tread belt state, the ski steering limit or `vehicle:place`; the coordinator may want to add a sentence (I did not touch it, it is not in `owns`).

**Not met.** Nothing: every "Done when" line passes.
