// The shape of the dunes: give it a spot on the map (x, z) and it returns how high
// the sand is there. Pure maths with no randomness at run time, so the same seed
// always rebuilds exactly the same desert.
//
// PLACEHOLDER: simple rolling ridges so the rest of the game has something to drive
// on. Task T1 replaces the inside of duneHeight() with proper dunes (sharp crests,
// gentle windward slopes, steep lee faces). Keep the function signature.
import { smoothstep } from '../core/math.js';

/**
 * @param {number} x  World metres. The wind blows toward +X, so crests run roughly along Z.
 * @param {number} z  World metres.
 * @param {number} seed
 * @param {{duneHeight: number, duneSpacing: number}} t  tuning.terrain
 * @returns {number} Height in metres.
 */
export function duneHeight(x, z, seed, t) {
  const s = seed * 12.9898;
  // Bend the ridge lines so they wander instead of running dead straight.
  const warp = Math.sin(z * 0.006 + s) * 38 + Math.sin(z * 0.017 + s * 1.7) * 11;
  const u = (x + warp) / t.duneSpacing;
  const ridge = Math.floor(u);
  const phase = u - ridge; // 0..1 across one dune
  // Lopsided profile: a long gentle climb facing the wind, then a short steep drop.
  const crestAt = 0.7;
  const profile = phase < crestAt ? smoothstep(0, 1, phase / crestAt) : smoothstep(0, 1, (1 - phase) / (1 - crestAt));
  // Each ridge gets its own height, which also changes slowly along its length.
  const amp = 0.65 + 0.35 * Math.sin(ridge * 1.93 + s + z * 0.004);
  // Broad swells so the whole desert is not one flat sheet of ripples.
  const swell = Math.sin(x * 0.0031 + s) * Math.cos(z * 0.0027 - s) * t.duneHeight * 0.6;
  return profile * amp * t.duneHeight + swell;
}
