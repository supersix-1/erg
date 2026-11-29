# ERG architecture

How the code is organised and the design decisions every task builds on. Read the
sections your task points to. `docs/SPEC.md` says **what** the game is; this file says
**how** it is put together.

## Conventions

| Thing | Rule |
| --- | --- |
| Units | Metres, seconds, kilograms, newtons. Angles in tuning are degrees (`…Deg`); in maths, radians. |
| Axes | **+Y is up.** A vehicle's own forward is **−Z**, its right is **+X**. |
| Wind | Blows toward **+X**. Dune crests run roughly along Z; the steep slip face looks toward +X. |
| Compass | Sun azimuth: 0° = −Z, 90° = +X. |
| Steering | `steer = +1` is full right. |
| Randomness | World content never uses `Math.random()`. Use `src/core/rng.js` with the world seed. |
| Language | Plain JavaScript modules with JSDoc comments. No TypeScript, no framework. |

## How the game runs

`src/main.js` calls `createGame()` in `src/game.js`, which builds one shared object,
`game` (typedef `Game` in `src/types.js`), and then creates every **system** listed in
`src/systems.js`, in order.

A system is a function `createX(game)` that returns an object with optional hooks:

| Hook | When | Use it for |
| --- | --- | --- |
| `frameStart(dt)` | Once per drawn frame, first | Reading input |
| `fixedUpdate(h)` | 0–5 times per frame, always `h = 1/60` | Physics and anything that must behave the same at every frame rate |
| `update(dt, alpha)` | Once per drawn frame, after physics | Visuals, camera, effects. `alpha` blends between the last two physics ticks |
| `dispose()` | On shutdown | Freeing GPU memory |

Systems publish their public part on `game` (`game.terrain`, `game.vehicle`, `game.input`,
`game.sun`, …) and talk to each other only through those objects and through events
(`game.events.on` / `emit`; the list is the `GameEvents` typedef). A system never
imports another system's file.

Order inside one physics tick: Rapier steps the world, **then** the vehicle reads the
new state and applies forces for the next step. So `createPhysicsStep` comes before
`createVehicle` in `src/systems.js`.

Each frame is drawn by `game.post.render()`, never by calling the renderer directly.

## Shared files and their rules

Most files belong to exactly one task (the `owns:` list in its task file). A few are
shared by everyone, each with one rule:

| File | Rule |
| --- | --- |
| `src/tuning.js` | Add values only inside your own system's section. Numbers, booleans and `'#rrggbb'` colours only. |
| `src/systems.js` | Add at most one line, in the right place in the order. |
| `src/types.js` | Add fields and events. Never rename or remove one without following "Changing a contract" in `CLAUDE.md`. |
| `src/core/settings.js` | Add entries to `DEFAULTS`. |
| `src/debug/hooks.js` | Add fields to `snapshot()` and new test-only helpers. Never rename or remove. |
| `package.json` | Add scripts. New dependencies need Eric's OK (they grow the download). |

## Tuning versus settings

- **Tuning** (`src/tuning.js`) is how the game is built to feel. One file, a section per
  system, every value live-editable in the debug panel (the `` ` `` key). The panel
  builds itself from the object, and sends `tuning:changed` when a slider moves. Read
  values from `game.tuning` each time you use them (do not copy them into constants),
  so sliders take effect immediately.
- **Settings** (`src/core/settings.js`) are one player's preferences (quality override,
  shake on/off, volume), remembered in the browser. Read with `game.settings.get(name)`.
- **Quality** (`game.quality`) is the preset for this device (particle count, shadow
  cascades, …). It does not change while the game runs.

## Rendering backends and what can be tested

The renderer is Three.js's `WebGPURenderer`. It uses WebGPU where the browser has it
and falls back to WebGL 2 otherwise (`?webgl=1` forces the fallback). Shaders are
written once in TSL and compile for both.

**Cloud machines have no graphics card, and their browsers cannot draw with WebGPU.**
So `npm run smoke` tests the WebGL path only. Consequences:

- Every feature must work on WebGL. No compute shaders, no storage textures, no
  WebGPU-only features, unless the task explicitly provides a WebGL alternative.
- WebGPU itself is checked by Eric on real devices (task P3 collects the results).
- The headless browser draws only a few frames per second. Scenarios therefore use
  `advance(seconds)`, which runs exact 60-per-second ticks without waiting for real
  time. Frame-time comparisons in that browser are rough; treat them as a sanity
  check, not a measurement.

Before using any Three.js API you are not certain of, read it in `node_modules/three/`
(`src/` for the library, `examples/jsm/` for add-ons). The version is pinned and its
WebGPU and TSL APIs differ from older tutorials.

## Terrain

**One question, one place to ask it.** `game.terrain.heightAt(x, z)` is the only way
anything learns the height of the sand: the terrain mesh, the vehicle's contacts, the
camera, the crest finder. It returns the dune shape (`src/terrain/dunes.js`, a pure
function of position and seed) plus the deformation offset (ruts and craters). Because
physics and visuals ask the same function, the vehicle always sits exactly on what you
see.

The dune function runs on the CPU (normal JavaScript), not on the graphics card. That
keeps a single implementation, makes it unit-testable, and works identically on WebGL.
The price is that building terrain meshes costs CPU time, which is why task T2 builds
within a per-frame time budget and task P4 can move building to a background thread.

**Mesh.** A quadtree of squares around the vehicle (task T2): 1024 m root squares that
split into four when the vehicle is near, down to 16 m. Every square has the same
number of vertices, so far squares are coarse and near ones fine. Skirts hide the
cracks between sizes.

## Sand deformation

The spec says "do work on the GPU". For deformation this project deliberately keeps
the **data on the CPU** and sends a copy to the graphics card for drawing:

- The physics must read rut depths every tick. Reading data back from the graphics
  card is slow and arrives frames late.
- Saving tracks to the browser's database needs the data in normal memory anyway.
- It behaves identically on WebGPU and WebGL, and can be unit tested.
- The work is tiny: a tread stamp touches a few dozen cells per tick.

If profiling later shows a real cost, a GPU slumping pass can be added without
changing any contract.

**Data (task T4).** The world is a grid of 64 m tiles. A tile is a `Uint16Array`
(640 × 640 cells at 10 cm on desktop presets; 320 × 320 at 20 cm on low). 32768 means
"no change"; one step is 0.25 mm. Tiles exist only where something has been stamped.
`game.deform.offsetAt(x, z)` reads them with bilinear blending and is installed into
the heightfield with `game.terrain.setDeformation`.

**Stamps.** `stampGroove` and `stampCrater` are *floors*, not additions: a cell becomes
the lower of what it was and what the stamp asks for. Driving the same rut twice does
not dig to the centre of the earth, and a contact that sinks into its own fresh groove
settles instead of chasing it downward.

**Getting it on screen (task T5).** One texture, the *patch*
(`quality.deformationSize` pixels, about 102 m across), follows the vehicle. It is
refilled from the tiles when it moves and patched when tiles change. The format is two
8-bit channels holding the two bytes of each cell: every device can filter it, and
because decoding is a straight-line formula, filtered values decode correctly. The
sand material adds the decoded offset to vertex height and rebuilds the normal from
the texture's slope, so rut walls are lit crisply even where the mesh is coarser than
the texture. Beyond the patch, tracks are not drawn (they are still stored).

**Slumping (task T7).** For about 1.5 s after a stamp, cells in the stamped rectangle
that are steeper than 33° pass sand to their lower neighbour. Then the rectangle is
dropped and never changes again. There is no wind erosion: marks are permanent.

**Persistence (task T8).** Only the 3 × 3 tiles around the vehicle are kept at full
detail. A tile the vehicle leaves is shrunk to 256 × 256, compressed, kept in memory
and written to IndexedDB. Untouched tiles are never stored. Cap: about 200 MB.

## Vehicle physics

One Rapier dynamic rigid body (3,000 kg). **There is no terrain collider.** The ground
is felt through *contact points* that sample `heightAt`: 6 hidden points along each
tread (more than the 4 visible wheels, so the tread spreads its weight) and 2 per ski.

Each tick, per contact:

1. World position of the contact's mount on the hull.
2. Sand height under it → how far the spring is compressed, and how fast.
3. Spring + damper force (`suspension.js`, pure), pushing only, capped.
4. Grip force from the contact's sliding velocity and load (`traction.js`, pure).
   Treads: strong lengthwise, medium sideways. Skis: almost none lengthwise, strong
   sideways along the direction the ski points. That difference is what steers.
5. Apply both to the body at the contact point.

The vehicle is described entirely by its entry in `tuning.vehicles` (sizes, mass,
contact layout, springs, grip). A second vehicle later is a new entry.

`game.vehicle` (typedef `VehicleState`) is what everyone else reads. Its `contacts[]`
carry `load`, `slipSide` and `slipLong` per contact; tracks (T6), spray (F2) and sound
(A1) are all driven from those numbers. The event `vehicle:landing` carries
`impactSpeed`; craters, the landing burst, camera shake, the thump and (later) cargo
damage all listen to it.

The visible model is separate from the physics: `createSkiffVisual(def)` returns
`{ object, update(state, dt) }` and only ever *reads* the state.

## Particles

All airborne sand is cosmetic. Particles never land, pile up or collide.

They are **stateless** (task F1): when a particle is launched its start position,
velocity and birth time are written once into per-instance attributes. The vertex
shader computes where it is now from its age (start + velocity × age, with drag,
gravity and wind). Nothing is simulated per frame, no compute shader is needed, and
the same code runs on WebGPU and WebGL. The pool is a fixed-size ring
(`quality.particles`): new particles overwrite the oldest.

Two kinds, two draw calls: small sharp **grains** and soft lingering **dust** that
drifts downwind and glows when the sun is behind it.

## URL options

| Option | Effect |
| --- | --- |
| `?webgl=1` | Force the WebGL fallback |
| `?quality=low\|medium\|high` | Force a quality preset |
| `?seed=N` | Use a different desert |
| `?flat=1` | Perfectly level sand (physics tests) |
| `?debug=1` | Start with the tuning panel open |
| `?fps=0` / `?fps=1` | Hide / show the FPS counter |

## Test hooks

`window.__erg` (see `src/debug/hooks.js`): `advance(seconds)` fast-forwards game time,
`snapshot()` returns a plain summary of the game's state, `view(dx, dy, dz)` looks at
the vehicle from a fixed offset for screenshots. Scenarios in `tests/scenarios/` use
these through `npm run smoke`.
