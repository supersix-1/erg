// Grip, engine, brakes and steering maths for the skiff. Pure functions: numbers in,
// numbers out, no game state, so they can be unit tested without a browser.
//
// Vocabulary used here:
// - "Slip" is how fast a contact is sliding against the sand (metres per second).
//   Grip is the sand pushing back against that slide.
// - "Load" is how hard the contact presses down into the sand, in newtons. Sand can
//   only grip as hard as (load x friction), the same rule as for tyres on a road.
// - "Long" means along the way the contact rolls (forward), "side" means across it.
import { clamp, smoothstep, DEG2RAD } from '../core/math.js';

/** Settings are live-edited by sliders that can reach zero, so anything we divide by is kept above this. */
const TINY = 1e-3;

/**
 * Grip settings of one contact (an entry of tuning.vehicles.skiff: tread, ski or hull).
 * @typedef {object} GripParams
 * @property {number} muLong          Friction coefficient lengthwise (1 = can push with its full load).
 * @property {number} muSide          Friction coefficient sideways.
 * @property {number} gripStiffness   How quickly grip builds up as slip grows (N s/m before the friction limit).
 *   Lengthwise grip builds up at gripStiffness x muLong^2 and sideways grip at gripStiffness x muSide^2.
 *   Tying the two to the friction coefficients makes a sliding contact push in the physically right
 *   direction: a ski slipping forward and sideways at once still holds fully sideways.
 * @property {number} speedSoftening  Grip builds up more gently the faster the contact moves: stiffness is divided
 *   by (1 + speed / speedSoftening). Without this, any tiny steering angle at 25 m/s would already use up all the
 *   grip, and steering at speed would feel like a switch. 0 turns it off.
 */

/**
 * How firmly a contact holds in one direction, in N s/m per m/s of slip, before the friction limit.
 * @param {number} mu
 * @param {number} groundSpeed  How fast the contact moves over the sand, m/s.
 * @param {GripParams} p
 */
export function gripGain(mu, groundSpeed, p) {
  const soft = p.speedSoftening > 0 ? 1 / (1 + Math.abs(groundSpeed) / p.speedSoftening) : 1;
  return p.gripStiffness * mu * mu * soft;
}

/**
 * The grip force of one contact.
 *
 * The force first grows in proportion to the slip (like a very stiff shock absorber),
 * then is held to the friction limit. Lengthwise and sideways share one budget (the
 * "friction ellipse"): the more a contact uses for pushing forward, the less it has
 * left to hold sideways. That is what lets a locked tread slide.
 *
 * @param {number} load         Newtons pressing into the sand. Zero or less gives no grip.
 * @param {number} slipLong     Lengthwise slip in m/s: how much faster the belt moves than the ground does
 *                              (positive = belt faster, so the sand pushes the vehicle forward).
 * @param {number} slipSide     Sideways slip in m/s: how fast the contact slides toward its right.
 *                              The sideways force always pushes the other way.
 * @param {number} groundSpeed  How fast the contact moves over the sand (see GripParams.speedSoftening).
 * @param {GripParams} p
 * @param {{long: number, side: number}} out  Filled in: `long` is force along the rolling direction
 *                              (+ = forward), `side` is force toward the right. Returned too.
 */
export function gripForce(load, slipLong, slipSide, groundSpeed, p, out) {
  out.long = 0;
  out.side = 0;
  if (!(load > 0)) return out;
  const maxLong = p.muLong * load;
  const maxSide = p.muSide * load;
  const wantLong = gripGain(p.muLong, groundSpeed, p) * slipLong;
  const wantSide = -gripGain(p.muSide, groundSpeed, p) * slipSide;
  // How much of each budget the wish uses up; past 1 the contact is sliding.
  const a = maxLong > 0 ? wantLong / maxLong : 0;
  const b = maxSide > 0 ? wantSide / maxSide : 0;
  const use = Math.hypot(a, b);
  const scale = use > 1 ? 1 / use : 1;
  out.long = maxLong > 0 ? a * scale * maxLong : 0;
  out.side = maxSide > 0 ? b * scale * maxSide : 0;
  return out;
}

/**
 * Split a contact's velocity into "along the rolling direction" and "across it".
 * The velocity may point a little into or out of the sand; that part is thrown away
 * first, because only sliding along the surface counts as slip.
 *
 * @param {{x: number, y: number, z: number}} velocity  World velocity of the contact point, m/s.
 * @param {{x: number, y: number, z: number}} rolling   Unit rolling direction (flat along the sand).
 * @param {{x: number, y: number, z: number}} normal    Unit vector pointing straight out of the sand.
 * @param {{long: number, side: number}} out  `long` = speed along `rolling`, `side` = speed toward the
 *                           contact's right (rolling x normal, so that forward x up = right).
 */
export function groundSlip(velocity, rolling, normal, out) {
  const into = velocity.x * normal.x + velocity.y * normal.y + velocity.z * normal.z;
  const tx = velocity.x - normal.x * into;
  const ty = velocity.y - normal.y * into;
  const tz = velocity.z - normal.z * into;
  out.long = tx * rolling.x + ty * rolling.y + tz * rolling.z;
  // right = rolling x normal
  const rx = rolling.y * normal.z - rolling.z * normal.y;
  const ry = rolling.z * normal.x - rolling.x * normal.z;
  const rz = rolling.x * normal.y - rolling.y * normal.x;
  out.side = tx * rx + ty * ry + tz * rz;
  return out;
}

// ---- Driver, engine and brakes -------------------------------------------------

/** Below this forward speed (m/s) the brake pedal means "reverse" instead of "brake". */
export const REVERSE_ENGAGE_SPEED = 0.5;

/**
 * Turn the pedals into one engine request and one brake request.
 * While rolling forward the brake pedal brakes; once nearly stopped (or rolling
 * backward) the same pedal drives in reverse. Brake wins if both pedals are down.
 *
 * @param {{throttle: number, brake: number}} input
 * @param {number} forwardSpeed  m/s along the hull's forward direction (negative when reversing).
 * @param {{drive: number, brake: number}} out  `drive` is -1 (full reverse) .. 1 (full forward); `brake` is 0..1.
 */
export function pedals(input, forwardSpeed, out) {
  const braking = input.brake > 0 && forwardSpeed > REVERSE_ENGAGE_SPEED;
  out.brake = braking ? input.brake : 0;
  out.drive = braking ? 0 : input.throttle - (input.brake > 0 ? input.brake : 0);
  return out;
}

/**
 * A light brake that holds the skiff when nobody is pressing a pedal, so it does not
 * creep downhill when parked. It fades out as the skiff picks up speed, so it never
 * slows a coasting skiff much.
 *
 * @param {number} drive   Engine request from `pedals` (0 when the driver is not on the throttle).
 * @param {number} brake   Brake request from `pedals`.
 * @param {number} speed   Forward speed in m/s.
 * @param {{idleBrakeForce: number, idleBrakeSpeed: number}} p
 * @returns {number} Newtons of braking on each tread.
 */
export function idleBrake(drive, brake, speed, p) {
  if (drive !== 0 || brake !== 0) return 0;
  return p.idleBrakeForce * (1 - smoothstep(0, Math.max(p.idleBrakeSpeed, TINY), Math.abs(speed)));
}

/**
 * Engine request for one tread, with the tank-style steering added on.
 * At low speed the outer tread of a turn pushes harder and the inner one less, which
 * helps the skiff turn tightly. The effect fades out as speed rises.
 *
 * @param {number} drive     -1..1 from `pedals`.
 * @param {number} steer     -1 (full left) .. 1 (full right).
 * @param {number} sideSign  +1 for the left tread, -1 for the right tread.
 * @param {number} speed     Forward speed in m/s.
 * @param {{turnDifferential: number, differentialFadeSpeed: number}} p
 * @returns {number} -1..1
 */
export function treadCommand(drive, steer, sideSign, speed, p) {
  const fade = 1 - smoothstep(0, Math.max(p.differentialFadeSpeed, TINY), Math.abs(speed));
  return clamp(drive + sideSign * steer * p.turnDifferential * fade, -1, 1);
}

/**
 * Push of one tread's engine, in newtons (negative = backward). The push shrinks as the
 * track nears its top speed and is zero at it, which is what sets the top speed.
 *
 * @param {number} command     -1..1 from `treadCommand`.
 * @param {number} trackSpeed  m/s the belt surface is moving (negative = backward).
 * @param {{driveForce: number, topSpeed: number, reverseTopSpeed: number, reverseFactor: number}} p
 */
export function engineForce(command, trackSpeed, p) {
  if (command >= 0) return command * p.driveForce * clamp(1 - trackSpeed / Math.max(p.topSpeed, TINY), 0, 1);
  return command * p.driveForce * p.reverseFactor * clamp(1 + trackSpeed / Math.max(p.reverseTopSpeed, TINY), 0, 1);
}

/**
 * Move one track's belt speed forward by one tick.
 *
 * @param {number} speed      Current belt speed, m/s.
 * @param {number} engineN    Engine push on the belt, newtons.
 * @param {number} groundN    Total lengthwise force the sand puts on the VEHICLE through this tread
 *                            (forward = positive). The belt feels the opposite.
 * @param {number} dragN      Rolling resistance in newtons, always against the belt's motion.
 * @param {number} brakeN     Brake squeeze in newtons. Can stop the belt but never reverse it.
 * @param {boolean} locked    Handbrake: the belt does not turn at all.
 * @param {number} inertia    Effective mass of the belt and drivetrain, kg.
 * @param {number} h          Tick length, seconds.
 * @returns {number} New belt speed, m/s.
 */
export function stepTrack(speed, engineN, groundN, dragN, brakeN, locked, inertia, h) {
  if (locked) return 0;
  const mass = Math.max(inertia, 1); // a slider dragged to zero must not divide by zero
  let v = speed + ((engineN - groundN - dragN) / mass) * h;
  if (brakeN > 0) {
    const dv = (brakeN / mass) * h;
    v = Math.abs(v) <= dv ? 0 : v - Math.sign(v) * dv;
  }
  return v;
}

/**
 * Rolling resistance of a tread: a small drag on the belt, proportional to how hard the
 * tread presses into the sand. Smooth around zero so a stopped belt does not jitter.
 * @param {number} load        Newtons on this tread.
 * @param {number} trackSpeed  m/s.
 * @param {number} coefficient Fraction of the load (tuning: rollingResistance).
 */
export function rollingDrag(load, trackSpeed, coefficient) {
  return coefficient * load * clamp(trackSpeed, -1, 1);
}

/**
 * How far the skis turn, in radians (positive = to the right).
 *
 * Full lock at low speed. At speed the lock is limited so that a full-lock turn asks for
 * no more sideways acceleration than the sand can give (a car steering harder than its
 * grip allows just slides, or spins). Geometry: a vehicle with its front wheels turned by
 * `angle` drives a circle of radius wheelbase / tan(angle), and going round a circle of
 * radius R at speed v needs sideways acceleration v^2 / R.
 *
 * @param {number} steer      -1..1
 * @param {number} speed      Forward speed in m/s (sign ignored).
 * @param {number} wheelbase  Metres between the skis and the middle of the treads.
 * @param {{maxSteerDeg: number, maxLateralAccel: number}} p
 */
export function skiAngle(steer, speed, wheelbase, p) {
  const limit = Math.atan((wheelbase * p.maxLateralAccel) / Math.max(speed * speed, 1));
  return steer * Math.min(p.maxSteerDeg * DEG2RAD, limit);
}
