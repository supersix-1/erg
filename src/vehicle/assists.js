// Driving helpers: small invisible nudges that keep the skiff fun to drive (the spec calls
// them "cheats nobody notices"). The vehicle calls applyAssists once per physics tick, after
// the spring and grip forces for that tick have been added to the body, so anything added to
// the body here is kept for this tick.
//
// There are five helpers. Each one has an on/off number (1 = on, 0 = off) and its strengths in
// tuning.vehicles.skiff.assists, read live so the debug-panel sliders work:
//   - Air control:   in the air, steering leans the skiff and throttle/brake tip its nose.
//   - Anti-flip:     past about 60 degrees of lean, a gentle torque back toward upright.
//   - Flip reset:    the R key stands the skiff upright, one metre up, at rest.
//   - Sand drag:     extra resistance that grows with how hard the treads press into the sand.
//   - Downhill grip: a little more sideways grip when heading down a slope.
//
// The maths is in small pure functions (numbers in, numbers out) so it can be tested without a
// browser. "Torque" is a twisting push, in newton metres. A positive roll is a lean to the
// right (the right side goes down); a positive pitch is nose up.
import { Vector3 } from 'three/webgpu';
import { clamp, smoothstep, DEG2RAD } from '../core/math.js';
import { gripForce } from './traction.js';

/** Settings are live-edited by sliders that can reach zero, so anything we divide by is kept above this. */
const TINY = 1e-3;

/**
 * The settings of all five helpers (tuning.vehicles.skiff.assists).
 * @typedef {object} AssistParams
 * @property {number} airControl         1 = on, 0 = off.
 * @property {number} airRollTorque      N m of roll at full steering.
 * @property {number} airPitchTorque     N m of pitch at full throttle or brake.
 * @property {number} airControlRamp     Seconds in the air before air control reaches full strength.
 * @property {number} airRollLimitDeg    Air control never pushes the lean past this angle.
 * @property {number} airPitchLimitDeg   Air control never pushes the nose up or down past this angle.
 * @property {number} airLimitSoftDeg    Degrees before a limit where the push starts to fade (and a brake starts to build).
 * @property {number} airLimitBrake      Strength of that brake, as a multiple of the push (it stops a skiff that is still rotating toward a limit).
 * @property {number} antiFlip           1 = on, 0 = off.
 * @property {number} antiFlipStartDeg   Lean angle where the righting torque starts.
 * @property {number} antiFlipRampDeg    Degrees past the start where it reaches full strength.
 * @property {number} antiFlipTorque     N m at full strength.
 * @property {number} flipReset          1 = on, 0 = off.
 * @property {number} flipResetLift      Metres the skiff is lifted when it is reset.
 * @property {number} sandDrag           1 = on, 0 = off.
 * @property {number} sandDragStrength   Extra resistance as a fraction of the load on the treads.
 * @property {number} sandDragFadeSpeed  m/s: below this the drag fades out so a parked skiff is not pushed around.
 * @property {number} sandDragMaxLoad    The load counted is capped at this many times the skiff's weight (a hard landing is not a sand trap).
 * @property {number} downhillBoost      1 = on, 0 = off.
 * @property {number} downhillGrip       Extra sideways grip at full effect (0.3 = 30% more).
 * @property {number} downhillFullDeg    Slope angle where the effect is at full strength.
 * @property {number} downhillSpeed      m/s at which the effect is fully available (it fades in from a standstill).
 */

/**
 * Everything a helper may need. The vehicle builds this object once and reuses it
 * every tick (so no new objects are made while driving).
 * @typedef {object} AssistContext
 * @property {import('../types.js').Game} game
 * @property {import('@dimforge/rapier3d-compat').RigidBody} body  Add forces or torques to this. The vehicle has already reset them for this tick.
 * @property {import('../types.js').VehicleState} state  Fresh this tick (speed, grounded, airTime, contacts).
 * @property {import('../types.js').InputState} input
 * @property {object} def  The vehicle's entry in tuning.vehicles (read live).
 * @property {import('three').Vector3} forward  Hull forward direction in the world (unit length).
 * @property {import('three').Vector3} up       Hull up direction in the world.
 * @property {import('three').Vector3} right    Hull right direction in the world.
 * @property {number} h  Length of this tick in seconds.
 */

// ---- Pure helpers ------------------------------------------------------------------

/**
 * An on/off number: 1 is on, 0 is off. A slider left half way counts as on from 0.5 up.
 * @param {number} value
 */
export function isOn(value) {
  return value >= 0.5;
}

/**
 * Air control on one axis (roll or pitch): the push the player asks for, held inside a limit.
 *
 * Without a limit, holding a key through a long jump would spin the skiff all the way over, and
 * players hold the throttle through most jumps. So the push fades away as the skiff nears the
 * limit angle in the direction being asked for, a brake stops it turning any further, and if it
 * still ends up past the limit (turning on two axes at once drags each other a little) a push
 * back brings it to the limit. Pushing the other way is always allowed in full.
 *
 * @param {number} command   -1..1, the player's request (+ = toward positive angles).
 * @param {number} angle     How far the skiff is turned on this axis now, radians (+ = in the + direction).
 * @param {number} rate      How fast that angle is changing, radians per second.
 * @param {number} strength  N m of push at full request.
 * @param {number} limitDeg  Largest angle air control pushes toward.
 * @param {AssistParams} p
 * @returns {number} Torque on this axis, in the same sign convention as `command`.
 */
export function airAxisTorque(command, angle, rate, strength, limitDeg, p) {
  if (command === 0) return 0;
  const sign = command > 0 ? 1 : -1;
  const limit = Math.max(limitDeg, 0) * DEG2RAD;
  const soft = Math.max(p.airLimitSoftDeg * DEG2RAD, TINY);
  const lean = angle * sign; // how far over, in the direction being asked for
  // 0 well inside the limit, 1 at it. Leaning the other way counts as inside.
  const nearLimit = smoothstep(limit - soft, limit, lean);
  const push = command * strength * (1 - nearLimit);
  const wall = sign * Math.max(p.airLimitBrake, 0) * strength;
  // Brake any turning that is still carrying the skiff toward the limit...
  const brake = wall * nearLimit * Math.min(Math.max(rate * sign, 0), 1);
  // ...and push back if it is already past it.
  const back = wall * clamp((lean - limit) / soft, 0, 1);
  return push - brake - back;
}

/**
 * Air control: the torque the player's steering and pedals ask for while the skiff is airborne.
 * Zero on the ground. It eases in over the first moments of a jump, so a tiny hop over a bump
 * does not make the skiff wobble when you steer.
 *
 * Steering right leans the skiff right. Throttle tips the nose down (like pushing a joystick
 * forward, which lines up a landing on the far side of a crest) and brake tips it up.
 *
 * @param {number} airTime   Seconds since the treads left the sand (0 when they are on it).
 * @param {number} steer     -1..1 (+1 = full right).
 * @param {number} throttle  0..1
 * @param {number} brake     0..1
 * @param {{roll: number, pitch: number, rollRate: number, pitchRate: number}} body  How the skiff is turned now:
 *   `roll` and `pitch` in radians (+ = leaning right, + = nose up) and how fast each is changing, in radians per second.
 * @param {AssistParams} p
 * @param {{roll: number, pitch: number}} out  Filled in: `roll` is a torque about the hull's forward axis
 *   (+ = lean right); `pitch` is a torque about its right axis (+ = nose up). Returned too.
 */
export function airControlTorque(airTime, steer, throttle, brake, body, p, out) {
  out.roll = 0;
  out.pitch = 0;
  if (!isOn(p.airControl) || !(airTime > 0)) return out;
  const ramp = smoothstep(0, Math.max(p.airControlRamp, TINY), airTime);
  out.roll = airAxisTorque(clamp(steer, -1, 1), body.roll, body.rollRate, p.airRollTorque * ramp, p.airRollLimitDeg, p);
  out.pitch = airAxisTorque(clamp(brake - throttle, -1, 1), body.pitch, body.pitchRate, p.airPitchTorque * ramp, p.airPitchLimitDeg, p);
  return out;
}

/**
 * How far the hull is leaned over, in radians: 0 upright, +90 degrees lying on its right side,
 * 180 degrees upside down. (How steeply the nose points up or down does not change it.)
 * @param {{y: number}} up     The hull's up direction in the world.
 * @param {{y: number}} right  The hull's right direction in the world.
 */
export function rollAngle(up, right) {
  return Math.atan2(-right.y, up.y);
}

/**
 * How fast the lean and the nose angle are changing, from the hull's spin. (Spinning about one
 * of the hull's own axes can change both angles when the skiff is already tilted, so the spin
 * alone does not say how fast an angle moves.) The two rates are written into `out` as
 * `rollRate` and `pitchRate`, in radians per second, and `out` is returned.
 *
 * Each angle is a function of the hull's directions, and each direction turns with the cross
 * product of the spin and itself, so the rate follows from the chain rule.
 *
 * @param {{x: number, y: number, z: number}} spin  Angular velocity about the world axes, rad/s.
 * @param {{x: number, y: number, z: number}} forward  Hull directions in the world.
 * @param {{x: number, y: number, z: number}} up
 * @param {{x: number, y: number, z: number}} right
 * @param {{rollRate: number, pitchRate: number}} out
 */
export function attitudeRates(spin, forward, up, right, out) {
  // Vertical part of (spin x direction): how fast that direction rises or falls.
  const forwardRise = spin.z * forward.x - spin.x * forward.z;
  const upRise = spin.z * up.x - spin.x * up.z;
  const rightRise = spin.z * right.x - spin.x * right.z;
  // pitch = asin(forward.y); roll = atan2(-right.y, up.y)
  out.pitchRate = forwardRise / Math.max(Math.sqrt(Math.max(1 - forward.y * forward.y, 0)), 0.2);
  out.rollRate = (-rightRise * up.y + right.y * upRise) / Math.max(right.y * right.y + up.y * up.y, 0.04);
  return out;
}

/**
 * Anti-flip: a righting torque that only starts once the skiff is leaned well past anything a
 * hard turn produces (about 25 degrees), so it never fights the driver. It grows smoothly from
 * nothing at the start angle to full strength a little further over.
 *
 * @param {number} roll  Lean angle in radians (see `rollAngle`).
 * @param {AssistParams} p
 * @returns {number} Torque about the hull's forward axis (+ = toward leaning right). Always points back toward upright.
 */
export function antiFlipTorque(roll, p) {
  if (!isOn(p.antiFlip)) return 0;
  const over = Math.abs(roll) - p.antiFlipStartDeg * DEG2RAD;
  if (!(over > 0)) return 0;
  const ramp = smoothstep(0, Math.max(p.antiFlipRampDeg * DEG2RAD, TINY), over);
  return -Math.sign(roll) * p.antiFlipTorque * ramp;
}

/**
 * How the skiff is travelling over the sand: its speed along the surface and how steeply
 * that direction points downhill. Movement into or out of the sand (a landing, a bounce) is
 * thrown away first, like `groundSlip` does in traction.js.
 *
 * @param {{x: number, y: number, z: number}} velocity  World velocity, m/s.
 * @param {{x: number, y: number, z: number}} normal    Unit vector pointing straight out of the sand.
 * @param {{speed: number, descent: number, x: number, y: number, z: number}} out  Filled in: `speed` is the speed
 *   along the surface; `descent` is the sine of the slope angle in the travel direction (+ = downhill, 0 on the flat,
 *   - = uphill, +1 = straight down); x, y, z is the velocity along the surface. Returned too.
 */
export function groundTravel(velocity, normal, out) {
  const into = velocity.x * normal.x + velocity.y * normal.y + velocity.z * normal.z;
  out.x = velocity.x - normal.x * into;
  out.y = velocity.y - normal.y * into;
  out.z = velocity.z - normal.z * into;
  out.speed = Math.hypot(out.x, out.y, out.z);
  out.descent = out.speed > TINY ? clamp(-out.y / out.speed, -1, 1) : 0;
  return out;
}

/**
 * Sand drag: extra resistance from the sand, pushing against the way the skiff slides over it.
 * It grows with how hard the treads press into the sand (the load), so a heavily loaded skiff, such
 * as one pushing up a soft face, loses more speed. It fades out below `sandDragFadeSpeed` so
 * a parked skiff is not nudged about.
 *
 * @param {{x: number, y: number, z: number}} velocity  World velocity, m/s.
 * @param {{x: number, y: number, z: number}} normal    Unit vector pointing straight out of the sand.
 * @param {number} load    Newtons pressing the treads into the sand.
 * @param {number} weight  The skiff's weight in newtons (caps the load that counts).
 * @param {AssistParams} p
 * @param {{x: number, y: number, z: number}} out  Filled in with the force in newtons. Always along the
 *   sand's surface and exactly against the motion along it. Returned too.
 */
export function sandDragForce(velocity, normal, load, weight, p, out) {
  out.x = 0;
  out.y = 0;
  out.z = 0;
  if (!isOn(p.sandDrag) || !(load > 0)) return out;
  const into = velocity.x * normal.x + velocity.y * normal.y + velocity.z * normal.z;
  const tx = velocity.x - normal.x * into;
  const ty = velocity.y - normal.y * into;
  const tz = velocity.z - normal.z * into;
  const speed = Math.hypot(tx, ty, tz);
  if (!(speed > 1e-6)) return out;
  const pressed = Math.min(load, Math.max(p.sandDragMaxLoad, 0) * weight);
  const magnitude = Math.max(p.sandDragStrength, 0) * pressed * Math.min(1, speed / Math.max(p.sandDragFadeSpeed, TINY));
  const scale = -magnitude / speed;
  out.x = tx * scale;
  out.y = ty * scale;
  out.z = tz * scale;
  return out;
}

/**
 * Downhill grip: a multiplier of 1 or more for the treads' sideways grip. Exactly 1 on the flat
 * and when heading uphill; it grows with the steepness of the descent (up to `downhillFullDeg`)
 * and fades in with speed, so descents feel fast but controllable.
 *
 * @param {number} descent  Sine of the downhill slope along the direction of travel (see `groundTravel`).
 * @param {number} speed    Speed along the sand, m/s.
 * @param {AssistParams} p
 * @returns {number} 1 or more.
 */
export function downhillGripFactor(descent, speed, p) {
  if (!isOn(p.downhillBoost)) return 1;
  const full = Math.sin(Math.max(p.downhillFullDeg, 0.1) * DEG2RAD);
  const slope = smoothstep(0, full, descent);
  const fast = smoothstep(0, Math.max(p.downhillSpeed, TINY), Math.abs(speed));
  return 1 + Math.max(p.downhillGrip, 0) * slope * fast;
}

// ---- The tick: scratch values are reused, so nothing is allocated while driving -------

const air = { roll: 0, pitch: 0 };
const attitude = { roll: 0, pitch: 0, rollRate: 0, pitchRate: 0 };
const torque = new Vector3();
const rawPosition = { x: 0, y: 0, z: 0 };
const normal = new Vector3();
const travel = { speed: 0, descent: 0, x: 0, y: 0, z: 0 };
const dragForce = new Vector3();
const rolling = new Vector3();
const across = new Vector3();
const extraForce = new Vector3();
const grip = { long: 0, side: 0 };

/** The flip-reset listener is installed once per game, the first time the helpers run. */
const resetListeners = new WeakMap();

/**
 * Flip reset: when the player presses R, put the skiff upright, `flipResetLift` metres up, facing
 * the way it was heading, with no speed and no spin. The vehicle already knows how to do that (it
 * answers `vehicle:place`), so this just asks it, after the vehicle's own plain reset has run.
 * @param {AssistContext} ctx
 */
function installFlipReset(ctx) {
  const events = ctx.game.events;
  if (resetListeners.has(events)) return;
  resetListeners.set(
    events,
    events.on('action:reset', () => {
      const p = ctx.def.assists;
      if (!p || !isOn(p.flipReset)) return;
      events.emit('vehicle:place', { lift: Math.max(p.flipResetLift, 0), speed: 0 });
    }),
  );
}

/** @param {AssistContext} ctx */
export function applyAssists(ctx) {
  const p = ctx.def.assists;
  if (!p) return;
  installFlipReset(ctx);
  const { body, state, input, forward, up, right } = ctx;

  // ---- Torques: air control and anti-flip -------------------------------------------
  const lean = rollAngle(up, right);
  attitude.roll = lean;
  attitude.pitch = Math.asin(clamp(forward.y, -1, 1));
  attitudeRates(state.angularVelocity, forward, up, right, attitude);
  airControlTorque(state.airTime, input.steer, input.throttle, input.brake, attitude, p, air);
  const roll = air.roll + antiFlipTorque(lean, p);
  if (roll !== 0 || air.pitch !== 0) {
    torque.set(0, 0, 0).addScaledVector(forward, roll).addScaledVector(right, air.pitch);
    body.addTorque(torque, true);
  }

  // ---- Sand: drag and downhill grip (only while the treads touch it) -----------------
  if (!state.grounded) return;
  const dragOn = isOn(p.sandDrag);
  const downhillOn = isOn(p.downhillBoost);
  if (!dragOn && !downhillOn) return;

  body.translation(rawPosition);
  ctx.game.terrain.normalAt(rawPosition.x, rawPosition.z, normal);
  groundTravel(state.velocity, normal, travel);

  const contacts = state.contacts;
  if (dragOn) {
    let load = 0;
    for (let i = 0; i < contacts.length; i++) {
      if (contacts[i].kind === 'tread' && contacts[i].grounded) load += contacts[i].load;
    }
    const weight = ctx.def.mass * ctx.game.tuning.world.gravity;
    sandDragForce(state.velocity, normal, load, weight, p, dragForce);
    body.addForce(dragForce, true);
  }

  if (downhillOn) {
    const extra = downhillGripFactor(travel.descent, travel.speed, p) - 1;
    // Rolling and sideways directions along the sand, the same way the vehicle works them out for a tread.
    rolling.copy(forward).addScaledVector(normal, -forward.dot(normal));
    const flatness = rolling.length();
    if (extra > 0 && flatness > 1e-3) {
      rolling.divideScalar(flatness);
      across.crossVectors(rolling, normal);
      const tread = ctx.def.tread;
      for (let i = 0; i < contacts.length; i++) {
        const c = contacts[i];
        if (c.kind !== 'tread' || !c.grounded) continue;
        // The sideways grip this contact already gives, and the extra share of it.
        gripForce(c.load, 0, c.slipSide, state.speed, tread, grip);
        extraForce.copy(across).multiplyScalar(grip.side * extra);
        body.addForceAtPoint(extraForce, c.point, true);
      }
    }
  }
}
