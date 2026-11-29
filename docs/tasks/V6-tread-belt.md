---
id: V6
title: Tread belt, road wheels and swing arms
milestone: M10
status: todo
who: agent
depends: [V5]
owns: [src/vehicle/model/treads.js, src/vehicle/model/beltPath.js, tests/unit/beltPath.test.js, tests/scenarios/treads.mjs]
---

# V6 — Tread belt, road wheels and swing arms

## Goal
Build the tracked running gear you watch from the chase camera: four big road wheels per side on swing arms, with a belt of track links that wraps around them, scrolls, bends over bumps and sags.

## Spec
`docs/SPEC.md` → "Driving physics and suspension" → *How the tracked suspension works* (visual tread belt, belt sag, swing arms, keeping the belt the right length); "Vehicle" → *Moving parts the player sees*.

## Build
- `beltPath.js` (pure): given the positions and radii of the drive sprocket, the four road wheels and the rear idler (all in the tread's side-on 2D plane), return the closed path the belt follows: straight runs tangent to the wheels, arcs around them. Also return its total length and a function giving position and angle at any distance along it.
- The rear idler sits on a sprung arm: solve its position each frame so the path length stays equal to the belt's fixed length (a few steps of a simple search is enough). Hide any leftover with link spacing.
- Top run: add a slight droop between wheels, plus a short extra slap after `vehicle:landing`. Visual only.
- Links: one `InstancedMesh` of track links per side placed along the path, offset by distance travelled by that tread so they scroll at track speed (use the contacts' ground speed plus `slipLong`).
- Road wheels: positioned from the hidden contact points' compression (as V2 did), each on a visible trailing swing arm that rotates to match. Wheels spin at track speed.
- Keep the module's contract: `createTreads(def)` returns `{ object, update(state, dt) }`.

## Done when
- Unit tests: path length for a known wheel layout matches a hand calculation; the path is closed and continuous (no jumps in position or angle); solving the idler keeps the length within 1 cm across the full range of suspension travel.
- `tests/scenarios/treads.mjs`: side-view pictures at rest, fully compressed (after a drop) and fully extended (in the air); links do not pass through wheels; no console errors.
- `npm run check` passes.

## Eric sees
Tracks that actually go round, and wheels working over every bump.

## Not in this task
Any change to the physics.
