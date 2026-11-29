// Landing shake and speed rumble: a small camera "effect" that nudges the picture after the
// active camera view (chase, cinematic or orbit) has placed the camera for the frame.
//
// How it works, in plain words:
//   - "Trauma" is a number from 0 to 1 that says how shaken the picture is. A hard landing adds
//     trauma (the harder, the more), and it drains away by itself over about a second.
//   - The picture is moved sideways and up/down, and tilted a little, by an amount that grows with
//     trauma SQUARED. Squaring makes small bumps barely visible and big ones really thump.
//   - The movement follows smooth noise, a wobbling curve that never jumps, so it feels like
//     a shudder and not like random jitter.
//   - On top of that there is a tiny constant tremble that grows with speed.
//   - If the player switched shake off in settings, nothing moves at all.
//
// The maths is in pure functions (no Three.js, no browser) so it can be unit tested.
// `createCameraShake` is the thin wrapper that hooks the shake up to the real game.
//
// This file also holds `createCameraExtras`, the ONE system of task C3: it registers the two extra
// views (cinematic and orbit, from their own files) with the camera rig and then adds the shake.
// Having a single system keeps `src/systems.js` to one added line, as its rules ask. The two view
// files are plain camera-rig views (like `chaseCam.js` is for the chase view), not systems, so no
// system imports another system's file.
import { clamp, DEG2RAD, smoothstep } from '../core/math.js';
import { createCinematicCamMode } from './cinematicCam.js';
import { createOrbitCamMode } from './orbitCam.js';

/** A fixed pseudo-random number between 0 and 1 for a whole number `i` on a given `channel`. */
function hash01(i, channel) {
  // A standard integer scrambler: the same input always gives the same output, so the shake
  // is repeatable. (Not Math.random, which would differ on every run.)
  let h = Math.imul(i | 0, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * Smooth noise: a gently wandering value between -1 and 1 that never jumps. It is made by picking
 * a fixed random value at every whole number and blending smoothly between neighbours. Two
 * wiggle sizes are added so it is not too regular.
 * @param {number} t  Position along the curve (time times how fast you want it to wobble).
 * @param {number} [channel]  Different channels give different, unrelated curves.
 */
export function smoothNoise(t, channel = 0) {
  return 0.7 * valueNoise(t, channel) + 0.3 * valueNoise(t * 2 + 17.1, channel + 101);
}

function valueNoise(t, channel) {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10); // an S-curve with no kinks at the joins
  const a = hash01(i, channel) * 2 - 1;
  const b = hash01(i + 1, channel) * 2 - 1;
  return a + (b - a) * u;
}

/** What the shake remembers from one frame to the next. */
export function createShakeState() {
  return {
    trauma: 0, // 0..1: how shaken the picture is right now
    time: 0, // seconds of game time, so the noise keeps wandering
  };
}

/**
 * How much trauma a landing adds: nothing for a soft touchdown, the full amount for a hard one,
 * in proportion in between.
 * @param {number} impactSpeed  Downward speed at touchdown, m/s.
 * @param {typeof import('../tuning.js').tuning.camera} t  The camera section of the tuning file.
 */
export function traumaFromLanding(impactSpeed, t) {
  const range = Math.max(1e-6, t.shakeLandingFullSpeed - t.shakeLandingMinSpeed);
  return clamp((impactSpeed - t.shakeLandingMinSpeed) / range, 0, 1) * clamp(t.shakeLandingTrauma, 0, 1);
}

/**
 * Add trauma, never going over 1.
 * @param {ReturnType<typeof createShakeState>} state  Changed in place.
 * @param {number} amount
 */
export function addTrauma(state, amount) {
  if (!(amount > 0)) return; // also ignores NaN
  state.trauma = Math.min(1, state.trauma + amount);
}

/**
 * Let time pass: trauma drains away at a steady rate and the noise moves on. A steady drain (not a
 * percentage) means the shake really ends, instead of fading forever.
 * @param {ReturnType<typeof createShakeState>} state  Changed in place.
 * @param {number} dt  Seconds.
 * @param {typeof import('../tuning.js').tuning.camera} t
 */
export function stepShake(state, dt, t) {
  state.trauma = Math.max(0, state.trauma - t.shakeDecay * dt);
  state.time += dt;
}

/**
 * Scale a flat or 3D vector down, if it is longer than `max`, so its length is exactly `max`.
 * Returns the factor to multiply by (1 when it is already short enough).
 */
function shrinkFactor(lengthSquared, max) {
  return lengthSquared > max * max ? max / Math.sqrt(lengthSquared) : 1;
}

/**
 * Work out how far to nudge the picture right now.
 *
 * @param {{x: number, y: number, roll: number, pitch: number, yaw: number}} out  Filled in:
 *   `x` is metres to the right, `y` metres up (both as seen from the camera), and `roll`, `pitch`,
 *   `yaw` are tilts in radians. Changed in place; also returned.
 * @param {ReturnType<typeof createShakeState>} state
 * @param {typeof import('../tuning.js').tuning.camera} t
 * @param {number} speed  How fast the vehicle is moving, m/s (sign does not matter). Drives the rumble.
 * @param {boolean} [enabled]  False when the player has switched shake off: everything is zero.
 */
export function shakeOffset(out, state, t, speed, enabled = true) {
  out.x = 0;
  out.y = 0;
  out.roll = 0;
  out.pitch = 0;
  out.yaw = 0;
  if (!enabled) return out;

  const trauma = clamp(state.trauma, 0, 1);
  const shake = trauma * trauma;
  const rumble = smoothstep(0, Math.max(1e-6, t.rumbleSpeed), Math.abs(speed));
  if (shake === 0 && rumble === 0) return out;

  const maxOffset = Math.max(0, t.shakeMaxOffset);
  const maxTilt = Math.max(0, t.shakeMaxTiltDeg) * DEG2RAD;
  const sTime = state.time * t.shakeFrequency;
  const rTime = state.time * t.rumbleFrequency;

  // Each noise value is between -1 and 1. The pairs and triples are shrunk to length 1 at most, so
  // "the size of the move" is exactly the amount asked for and never more.
  let nx = smoothNoise(sTime, 0);
  let ny = smoothNoise(sTime, 1);
  let k = shrinkFactor(nx * nx + ny * ny, 1);
  nx *= k;
  ny *= k;
  let nr = smoothNoise(sTime, 2);
  let np = smoothNoise(sTime, 3);
  let nw = smoothNoise(sTime, 4);
  k = shrinkFactor(nr * nr + np * np + nw * nw, 1);
  nr *= k;
  np *= k;
  nw *= k;

  let rx = smoothNoise(rTime, 5);
  let ry = smoothNoise(rTime, 6);
  k = shrinkFactor(rx * rx + ry * ry, 1);
  rx *= k;
  ry *= k;
  let rr = smoothNoise(rTime, 7);
  let rp = smoothNoise(rTime, 8);
  let rw = smoothNoise(rTime, 9);
  k = shrinkFactor(rr * rr + rp * rp + rw * rw, 1);
  rr *= k;
  rp *= k;
  rw *= k;

  const shakeMove = shake * maxOffset;
  const rumbleMove = rumble * t.rumbleOffset;
  const shakeTilt = shake * maxTilt;
  const rumbleTilt = rumble * t.rumbleTiltDeg * DEG2RAD;

  const x = nx * shakeMove + rx * rumbleMove;
  const y = ny * shakeMove + ry * rumbleMove;
  const roll = nr * shakeTilt + rr * rumbleTilt;
  const pitch = np * shakeTilt + rp * rumbleTilt;
  const yaw = nw * shakeTilt + rw * rumbleTilt;

  // The two parts can add up to a little more than the maximum: cap the total.
  k = shrinkFactor(x * x + y * y, maxOffset);
  out.x = x * k;
  out.y = y * k;
  k = shrinkFactor(roll * roll + pitch * pitch + yaw * yaw, maxTilt);
  out.roll = roll * k;
  out.pitch = pitch * k;
  out.yaw = yaw * k;
  return out;
}

/**
 * The shake, hooked up to the real game: listens for landings, publishes `game.cameraShake`, and
 * registers an effect on the camera rig that nudges the camera every frame. (This is a part of the
 * `createCameraExtras` system, not a system by itself; it is exported so it can be tested alone.)
 * @param {import('../types.js').Game} game
 * @returns {{dispose: () => void}}
 */
export function createCameraShake(game) {
  const state = createShakeState();
  const offset = { x: 0, y: 0, roll: 0, pitch: 0, yaw: 0 };
  const isOn = () => game.settings.get('cameraShake') !== false;

  /** @type {import('../types.js').CameraShake} */
  game.cameraShake = {
    get trauma() {
      return state.trauma;
    },
    add(amount) {
      if (isOn()) addTrauma(state, amount);
    },
  };

  const stopListening = game.events.on('vehicle:landing', (e) => {
    game.cameraShake.add(traumaFromLanding(e.impactSpeed, game.tuning.camera));
  });

  const removeEffect = game.cameraRig.addEffect((dt) => {
    const t = game.tuning.camera;
    if (!isOn()) {
      state.trauma = 0; // no shake now, and none left over if it is switched on again
      return;
    }
    stepShake(state, dt, t);
    shakeOffset(offset, state, t, game.vehicle ? game.vehicle.speed : 0, true);
    if (offset.x === 0 && offset.y === 0 && offset.roll === 0 && offset.pitch === 0 && offset.yaw === 0) return;

    const camera = game.camera;
    const terrain = game.terrain; // asked each frame, so a replaced terrain is used
    // How far above the sand the view was before we touched it. The shake must never leave it lower
    // than that (or lower than the usual minimum), or a shake near a dune could dip into the sand.
    const clearance = camera.position.y - terrain.heightAt(camera.position.x, camera.position.z);

    // Moves and turns are in the camera's own directions (right, up) so they look the same in every view.
    camera.translateX(offset.x);
    camera.translateY(offset.y);
    camera.rotateZ(offset.roll);
    camera.rotateX(offset.pitch);
    camera.rotateY(offset.yaw);

    const floor = terrain.heightAt(camera.position.x, camera.position.z) + Math.min(clearance, t.minClearance);
    if (camera.position.y < floor) camera.position.y = floor;
  });

  return {
    dispose() {
      stopListening();
      removeEffect();
    },
  };
}

/**
 * Task C3 as a game system: adds the "cinematic" and "orbit" views to the camera rig (in that order,
 * straight after "chase", which is the order C cycles through them) and then the landing shake and
 * speed rumble, which is applied after whichever view is in use.
 * Must come after `createCameraRig` in `src/systems.js`.
 * @param {import('../types.js').Game} game
 * @returns {import('../types.js').System}
 */
export function createCameraExtras(game) {
  const cinematic = createCinematicCamMode(game);
  game.cameraRig.register('cinematic', cinematic);
  const orbit = createOrbitCamMode(game);
  game.cameraRig.register('orbit', orbit);
  const shake = createCameraShake(game);

  return {
    name: 'cameraExtras',
    dispose() {
      shake.dispose();
      orbit.dispose();
      cinematic.dispose();
    },
  };
}
