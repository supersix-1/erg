// The spring-and-damper maths for one suspension contact. Pure functions: numbers in,
// a number out, no game state, so they are easy to unit test.
//
// A "spring" pushes back harder the more it is squeezed. A "damper" (shock absorber)
// pushes against the speed of the squeezing, which stops the springs bouncing forever.
//
// Two extras make big landings feel good (task V3):
//  - A progressive "bump stop": in the last part of the travel the spring stiffens sharply, so a
//    big landing is caught softly at first and firmly at the end, instead of slamming into the
//    end of its travel (which would throw the vehicle back up).
//  - Rebound damping is stronger than compression damping, so after the squash the vehicle
//    settles in one motion instead of bouncing like a pogo stick.
import { clamp } from '../core/math.js';

/**
 * Settings for one spring-and-damper (one entry of tuning.vehicles.skiff: tread, ski or hull).
 * @typedef {object} SpringParams
 * @property {number} stiffness           N per metre of compression.
 * @property {number} compressionDamping  N s/m of resistance while the spring is being squeezed.
 * @property {number} reboundDamping      N s/m of resistance while it springs back out.
 * @property {number} maxForce            Cap in newtons. One spike must never launch the vehicle.
 * @property {number} [travel]            Metres from fully extended to fully squeezed. Needed for the bump stop.
 * @property {number} [bumpStart]         Fraction of the travel (0..1) where the bump stop starts to stiffen the spring (0.8 = the last 20%).
 * @property {number} [bumpForce]         Extra newtons the bump stop adds at full travel. 0 or missing = a plain spring (the hull corners).
 */

/**
 * The spring's own push (no damper) for a given squeeze, in newtons. Not capped.
 *
 * Up to `bumpStart` of the travel it is a plain spring: `stiffness x compression`. After that the
 * bump stop adds `bumpForce x u^2`, where `u` runs from 0 (at `bumpStart`) to 1 (at full travel).
 * Because `u^2` starts flat, the force and its slope both continue smoothly through the start of
 * the bump stop (no step, no kink), then the force climbs faster and faster. If the spring is
 * squeezed past its travel the stop keeps stiffening.
 *
 * @param {number} compression  Metres the spring is squeezed. 0 = fully extended.
 * @param {SpringParams} p
 * @returns {number} Newtons, 0 or more.
 */
export function springPush(compression, p) {
  if (!(compression > 0)) return 0;
  return p.stiffness * compression + bumpPush(compression, p);
}

/**
 * How far into its bump stop a spring is: 0 before the stop starts, 1 at full travel, more if squeezed past it.
 * @param {number} compression
 * @param {SpringParams} p
 * @returns {number}
 */
export function bumpDepth(compression, p) {
  if (!(p.travel > 0)) return 0;
  const start = clamp(p.bumpStart ?? 0.8, 0, 0.99) * p.travel;
  return compression > start ? (compression - start) / (p.travel - start) : 0;
}

function bumpPush(compression, p) {
  if (!(p.bumpForce > 0)) return 0;
  const u = bumpDepth(compression, p);
  return p.bumpForce * u * u;
}

/**
 * How hard one contact pushes up on the hull.
 *
 * It only ever pushes (sand cannot pull the vehicle down), and it is zero when the
 * spring is fully extended, because then the contact is not touching anything.
 *
 * @param {number} compression  Metres the spring is squeezed. 0 = fully extended (not touching).
 * @param {number} speed        Metres per second the spring is being squeezed (negative = extending).
 * @param {SpringParams} p
 * @returns {number} Newtons, between 0 and p.maxForce.
 */
export function springForce(compression, speed, p) {
  if (!(compression > 0)) return 0;
  let damping = speed >= 0 ? p.compressionDamping : p.reboundDamping;
  // The speed-squared part (the same both ways): negligible at everyday speeds, big in a heavy landing.
  if (p.dampingQuad > 0) damping += p.dampingQuad * Math.abs(speed);
  if (p.bumpDamping > 0) {
    const u = bumpDepth(compression, p);
    damping *= 1 + p.bumpDamping * u * u;
  }
  return clamp(springPush(compression, p) + damping * speed, 0, p.maxForce);
}
