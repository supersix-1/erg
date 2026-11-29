// Shared "contracts": the shapes of the objects that systems hand to each other.
// This file contains no running code, only descriptions (JSDoc typedefs) that editors
// and agents can read. If you need to change a contract, stop and follow the
// "Changing a contract" rule in CLAUDE.md, because other systems depend on it.

/**
 * A system is one self-contained part of the game (terrain, vehicle, camera...).
 * All hooks are optional.
 * @typedef {object} System
 * @property {string} name
 * @property {(dt: number) => void} [frameStart]  Once per drawn frame, before physics. Read input here.
 * @property {(h: number) => void} [fixedUpdate]  Physics tick. Always h = 1/60 s, 0..5 times per frame.
 * @property {(dt: number, alpha: number) => void} [update]  Once per drawn frame, after physics.
 *   `alpha` (0..1) is how far we are between the previous and the current physics tick.
 * @property {() => void} [dispose]
 */

/**
 * What the player is asking for right now. All values are smooth ("analog").
 * @typedef {object} InputState
 * @property {number} throttle   0..1
 * @property {number} brake      0..1 (also reverse when stopped)
 * @property {number} steer      -1 (full left) .. +1 (full right)
 * @property {boolean} handbrake
 */

/**
 * One place where the vehicle touches the sand (a point along a tread, or a ski).
 * @typedef {object} VehicleContact
 * @property {'tread'|'ski'} kind
 * @property {'L'|'R'} side
 * @property {number} index           Position along the tread/ski, 0 = front.
 * @property {import('three').Vector3} point  World position of the ground under this contact.
 * @property {boolean} grounded
 * @property {number} compression     0 = fully extended, 1 = fully compressed.
 * @property {number} load            Newtons pressing into the sand.
 * @property {number} slipSide        m/s the contact is sliding sideways (sign = direction).
 * @property {number} slipLong        m/s of wheel spin (track speed minus ground speed).
 */

/**
 * The vehicle as the rest of the game sees it. Read-only for everyone except the
 * vehicle system. `position` and `quaternion` are smoothed for drawing.
 * @typedef {object} VehicleState
 * @property {string} id                        Which entry of tuning.vehicles this is.
 * @property {import('three').Vector3} position World position of the hull centre.
 * @property {import('three').Quaternion} quaternion  Orientation. Local -Z is forward, +X is right, +Y is up.
 * @property {import('three').Vector3} velocity World velocity, m/s.
 * @property {import('three').Vector3} angularVelocity  How fast the hull is spinning, in radians per second, about the world axes.
 * @property {number} speed                     Forward speed in m/s (negative when reversing).
 * @property {boolean} grounded                 True if any tread contact touches the sand.
 * @property {number} airTime                   Seconds since the vehicle left the ground (0 when grounded).
 * @property {VehicleContact[]} contacts
 * @property {import('three').Object3D} object  The visible model's root.
 */

/**
 * Height queries. Physics and visuals must both use these so they always agree.
 * @typedef {object} Terrain
 * @property {number} seed
 * @property {(x: number, z: number) => number} heightAt       Sand height including ruts.
 * @property {(x: number, z: number) => number} baseHeightAt   Dune height without ruts.
 * @property {(x: number, z: number, out: import('three').Vector3) => import('three').Vector3} normalAt
 *   Unit vector pointing straight out of the sand.
 * @property {(sampler: ((x: number, z: number) => number) | null) => void} setDeformation
 *   Installed by the deformation system (task T4): returns metres to add at (x, z).
 */

/**
 * Events sent through game.events. Add new ones here when you introduce them.
 * @typedef {object} GameEvents
 * @property {void} action:reset        Player pressed "flip reset".
 * @property {void} action:camera       Player pressed "change camera".
 * @property {void} action:pause        Player pressed "pause".
 * @property {void} action:toggleFps
 * @property {void} action:toggleDebug
 * @property {{paused: boolean}} game:paused
 * @property {{path: string, value: unknown}} tuning:changed  A debug-panel slider moved.
 * @property {{impactSpeed: number, position: import('three').Vector3}} vehicle:landing
 *   The vehicle touched down after more than 0.15 s in the air. impactSpeed is the downward speed in m/s at
 *   touchdown. Listeners decide what counts as "hard".
 * @property {{x?: number, z?: number, yawDeg?: number, lift?: number, speed?: number}} vehicle:place
 *   A request TO the vehicle (used by tests and tools): stand it upright and level at (x, z) (default: where it is),
 *   facing yawDeg (0 = -Z, 90 = +X; default: the way it is heading), `lift` metres above its resting height,
 *   moving forward at `speed` m/s with no spin.
 * @property {{name: string}} camera:mode  The player switched camera view. `name` is the new view. (Sent from task C2 on.)
 * @property {{width: number, height: number}} resize
 * @property {{name: string, value: unknown}} settings:changed  The player changed a setting.
 */

/**
 * PLANNED (task T4): ruts, berms and craters pressed into the sand. Published as game.deform.
 * Depths are "floors", not additive: stamping the same spot twice does not dig deeper.
 * @typedef {object} Deform
 * @property {(x: number, z: number) => number} offsetAt  Metres to add to the dune height here (negative in a rut).
 * @property {(s: {ax: number, az: number, bx: number, bz: number, width: number, depth: number, berm: number, rough?: number}) => void} stampGroove
 *   Carve a straight groove from (ax, az) to (bx, bz). `berm` is the height of the ridge pushed up along both edges.
 *   `rough` (0..1) makes a messier gouge, for slipping treads.
 * @property {(s: {x: number, z: number, radius: number, depth: number, rim: number}) => void} stampCrater
 * @property {() => Promise<void>} reset  Wipe every mark, including saved ones ("Reset Desert").
 */

/**
 * PLANNED (task F1): the pool of spray particles. Published as game.particles.
 * Particles are cosmetic only: they fly, fall, fade and vanish. They never land or collide.
 * @typedef {object} Particles
 * @property {(e: {kind: 'grain'|'dust', position: import('three').Vector3, velocity: import('three').Vector3,
 *   count: number, spread?: number, speedJitter?: number, life?: number, size?: number}) => void} emit
 *   Launch `count` particles from `position` with roughly `velocity` (m/s).
 */

/**
 * The camera manager (task C2), published as game.cameraRig. It owns game.camera: exactly
 * one "mode" (chase, and later cinematic and orbit) moves it each frame, then every
 * "effect" (such as landing shake) may nudge it.
 * @typedef {object} CameraRig
 * @property {(name: string, mode: {update: (dt: number) => void}) => void} register
 *   Add a camera view. The first one registered is the one shown at the start.
 * @property {() => void} next  Switch to the next view (wraps round) and emit `camera:mode`.
 * @property {string} mode  Name of the view in use right now.
 * @property {(effect: (dt: number) => void) => (() => void)} addEffect
 *   Run `effect(dt)` after the mode every frame. Returns a function that removes it.
 */

/**
 * The landing shake (task C3), published as game.cameraShake. "Trauma" is how shaken the picture
 * is, from 0 (still) to 1 (the biggest shake); it drains away on its own. Landings add trauma by
 * themselves (they listen for `vehicle:landing`); `add` is for anything else that should thump.
 * @typedef {object} CameraShake
 * @property {number} trauma  Right now, 0..1. Read-only.
 * @property {(amount: number) => void} add  Add trauma (capped at 1). Does nothing while the player has shake switched off.
 */

/**
 * The one object every system receives. Systems add their public part to it
 * (terrain sets game.terrain, the vehicle sets game.vehicle, and so on).
 * @typedef {object} Game
 * @property {typeof import('./tuning.js').tuning} tuning
 * @property {import('./core/quality.js').Quality} quality
 * @property {ReturnType<typeof import('./core/settings.js').createSettings>} settings  The player's saved preferences.
 * @property {import('./core/events.js').Events} events
 * @property {HTMLCanvasElement} canvas
 * @property {HTMLElement} overlay     DOM element for UI drawn over the game.
 * @property {URLSearchParams} params  The page's ?name=value options.
 * @property {import('three/webgpu').WebGPURenderer} renderer
 * @property {'webgpu'|'webgl'} backend
 * @property {import('three').Scene} scene
 * @property {import('three').PerspectiveCamera} camera
 * @property {CameraRig} cameraRig  From task C2.
 * @property {CameraShake} cameraShake  From task C3.
 * @property {{RAPIER: typeof import('@dimforge/rapier3d-compat'), world: import('@dimforge/rapier3d-compat').World}} physics
 * @property {{direction: import('three').Vector3, light: import('three').DirectionalLight}} sun
 *   `direction` points from the ground toward the sun.
 * @property {InputState} input
 * @property {Terrain} terrain
 * @property {VehicleState} vehicle
 * @property {{render: () => void}} post  Draws the frame (with post-processing once task R3 lands).
 * @property {Deform} [deform]        From task T4.
 * @property {Particles} [particles]  From task F1.
 * @property {{fps: number, frameMs: number}} stats
 * @property {{cells: number, vertices: number, maxBuildMs: number, buildMs: number, pending: number}} [terrainStats]
 *   From task T2: how many terrain squares are on screen, their total vertex count, the most
 *   milliseconds any one frame spent building squares, this frame's build time, and how many
 *   wanted squares are not on screen yet. Updated in place by the terrain system.
 * @property {import('three').Vector3 | null} debugView  Test-only camera override (see src/debug/hooks.js).
 * @property {boolean} paused
 * @property {{elapsed: number, frame: number}} time  Game time in seconds (stops while paused).
 */

export {};
