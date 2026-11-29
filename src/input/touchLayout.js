// Pure maths for the touch controls (no browser needed, so it can be unit tested).
import { clamp } from '../core/math.js';

/**
 * Turn a sideways thumb drag into a steering amount.
 * @param {number} dx        Pixels the thumb has moved from where it first landed (+ is right).
 * @param {number} fullDrag  Pixels of drag that mean full steering.
 * @param {number} deadZone  Pixels of drag that are ignored, so a resting thumb does not steer.
 * @returns {number} -1 (full left) .. +1 (full right)
 */
export function steerFromDrag(dx, fullDrag, deadZone) {
  const distance = Math.abs(dx);
  if (distance <= deadZone) return 0;
  return clamp((distance - deadZone) / Math.max(1, fullDrag - deadZone), 0, 1) * Math.sign(dx);
}
