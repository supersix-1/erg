# ERG roadmap

Twelve milestones, taken from the "Build order" in `docs/SPEC.md`. Each milestone has
one explicit goal, a handful of tasks that agents build, and a **gate**: a short
playtest only Eric can do. The live status board is `npm run tasks`.

## How the work flows

- A **task** (`docs/tasks/<ID>-….md`) is one unit of work for one agent. It names its
  goal, the files it owns, what it depends on, and exact "done when" checks.
- Tasks whose dependencies are done are **ready**. Ready tasks never own the same
  files, so all of them can be built at the same time by different agents.
- A **gate** (`G1`…`G12`) is Eric trying the milestone and saying whether it feels
  right. Agents cannot complete a gate.
- **Work-ahead limit:** agents may build up to 4 milestones past the last one Eric has
  signed off. The spec says not to move on until a step feels right; this lets several
  agents work in parallel without stacking a lot on something Eric has not tried.
  (The number is `WORK_AHEAD` in `scripts/tasks.mjs`.)

## Milestones

| # | Milestone | Goal: Eric can… | Tasks | Gate |
| --- | --- | --- | --- | --- |
| M1 | Project skeleton | open a link and see sky, sun, sand, a box that drives, and an FPS counter | S0 | G1 |
| M2 | Dunes | drive endlessly across real dune shapes that fade into haze | T1, T2, T3 | G2 |
| M3 | Blocky skiff that drives | feel a heavy vehicle on springs that drives, steers and slides | V1, V2 | G3 |
| M4 | Suspension and air | hit a crest at speed, steer in the air, and land with a deep soft squash | V3, V4 | G4 |
| M5 | Chase camera | watch it all through a camera that swings, pulls back and never clips | C2, C3 | G5 |
| M6 | Tracks in the sand | leave permanent ruts, berms and craters the skiff sinks into | T4, T5, T6, T7, T8 | G6 |
| M7 | Sand spray | throw sheets of sand off hard turns, plumes off the treads, dust in the wind | F1, F2, F3 | G7 |
| M8 | Touch and gamepad | play properly on a phone with thumbs, or with a controller | C4, C5 | G8 |
| M9 | Visual polish | take a screenshot at any moment and have it look like a film still | R1, R2, R3, R4, R5 | G9 |
| M10 | Real skiff model | look at a distinctive skiff with working treads, skis and cloth | V5, V6, V7 | G10 |
| M11 | Performance pass | get 60 fps on the laptop and 30+ on the phone, on every supported browser | P1, P2, P3, P4 | G11 |
| M12 | Share it | text the link to a friend, who gets in and drives without help | A1, U1, U2, S2 | G12 |

Task letters: **S** setup, **T** terrain and sand, **V** vehicle, **C** controls and
camera, **F** effects, **R** rendering look, **P** performance, **A** audio, **U** menus,
**G** gates.

## What depends on what

| Task | Needs first | | Task | Needs first |
| --- | --- | --- | --- | --- |
| T1, T2, T3 | S0 | | F1 | S0 |
| V1 | S0 | | F2 | F1, V1 |
| V2, V3, V4 | V1 | | F3 | F1, T1 |
| C2 | S0 | | C4, C5 | S0 |
| C3 | C2 | | R2, R3, R4 | S0 |
| T4 | S0 | | R1 | T3, T5 |
| T5 | T2, T3, T4 | | R5 | R1, R2 |
| T6 | V1, T4 | | V5 | V2 |
| T7, T8 | T4 | | V6, V7 | V5 |
| P1, P2 | S0 | | A1 | V1 |
| P3 | T5, T6, F2, R1, R2, R3 | | U1 | C5 |
| P4 | R5, T6, F2 | | U2 | U1, T8 |
| | | | S2 | A1, U2, P3 |

Each gate needs every task in its milestone. The exact lists are the `depends:` lines
in the task files; `npm run tasks -- --validate` checks them for loops and clashes.

## What unlocks when

With the work-ahead limit, this is what becomes available as Eric signs off gates.
Tasks on one line can all run at the same time.

| When | Agents can build |
| --- | --- |
| Now | **T1, T2, T3, V1**, then **V2, V3, V4** |
| G1 signed (the link opens) | **C2**, then **C3** |
| G2 signed (dunes feel right) | **T4**, then **T5, T6, T7, T8** |
| G3 signed (first drive) | **F1**, then **F2, F3** |
| G4 signed (jumps feel great) | **C4, C5** |
| G5 signed (camera) | **R2, R3, R4**, **R1** (after T5), then **R5** |
| G6 signed (tracks) | **V5**, then **V6, V7** |
| G7 signed (spray) | **P1, P2**, **P3** and **P4** (after their dependencies) |
| G8 signed (phone) | **A1, U1**, then **U2**, then **S2** |

## Open decisions for Eric

These do not block anything yet. Each has a default the agents will follow unless
Eric says otherwise.

1. **Skiff model: built in code, or hand-made in Blender?** The spec says to replace
   the blocks with a Blender model. An AI agent cannot use Blender here, so milestone
   M10 builds the detailed skiff in code instead (no extra download, everything stays
   tunable). If Eric makes or commissions a `.glb` model later, swapping it in is a
   small follow-up task.
2. **Where deformation data lives.** The spec says sand deformation and slumping run
   on the graphics card. This roadmap keeps the data in normal memory and sends a copy
   to the graphics card to draw (reasons in `docs/ARCHITECTURE.md` → "Sand
   deformation"). The result looks the same; it is simpler, testable, and works on
   every browser.
3. **Tracks beyond about 50 m from the vehicle are stored but not drawn.** Drawing
   distant tracks is possible later with a second, coarser texture. Not planned for v1.
4. **Hosting.** GitHub Pages is set up. GitHub's free plan only serves Pages from a
   public repository. itch.io is supported too (`npm run zip`, task S2).

## After version 1

Not planned in detail, and not to be built yet (see "Future plans and decisions" in
the spec): outpost runs, fuel, cargo damage, the sand yacht. The code already leaves
room for them: vehicles are defined by a tuning entry, terrain comes from a seed, and
hard landings send a `vehicle:landing` event.
