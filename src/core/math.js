// Small maths helpers used all over the game. Pure functions: no state, easy to test.

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

/** Keep x between lo and hi. */
export function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

/** Blend from a to b. t = 0 gives a, t = 1 gives b. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** 0 below edge0, 1 above edge1, smooth S-curve in between. */
export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Move current toward target by at most maxDelta. */
export function approach(current, target, maxDelta) {
  const d = target - current;
  if (Math.abs(d) <= maxDelta) return target;
  return current + Math.sign(d) * maxDelta;
}

/**
 * Frame-rate independent smoothing: move current toward target, closing the gap
 * faster with a bigger `rate` (per second). Same result at 30 fps and 144 fps.
 */
export function damp(current, target, rate, dt) {
  return lerp(current, target, 1 - Math.exp(-rate * dt));
}
