// The spring-and-damper maths for one suspension contact. Pure functions: numbers in,
// a number out, no game state, so they are easy to unit test.
//
// A "spring" pushes back harder the more it is squeezed. A "damper" (shock absorber)
// pushes against the speed of the squeezing, which stops the springs bouncing forever.
import { clamp } from '../core/math.js';

/**
 * Settings for one spring-and-damper (one entry of tuning.vehicles.skiff: tread, ski or hull).
 * @typedef {object} SpringParams
 * @property {number} stiffness           N per metre of compression.
 * @property {number} compressionDamping  N s/m of resistance while the spring is being squeezed.
 * @property {number} reboundDamping      N s/m of resistance while it springs back out.
 * @property {number} maxForce            Cap in newtons. One spike must never launch the vehicle.
 */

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
  const damping = speed >= 0 ? p.compressionDamping : p.reboundDamping;
  return clamp(p.stiffness * compression + damping * speed, 0, p.maxForce);
}
