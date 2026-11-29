// The single source of truth for "how high is the sand here?".
// height = dune shape (dunes.js) + deformation (ruts, berms and craters, from task T4).
// Physics and visuals must BOTH ask this module, so the vehicle really sits in its ruts.
import { duneHeight } from './dunes.js';

/**
 * @param {number} seed
 * @param {{duneHeight: number, duneSpacing: number}} terrainTuning  tuning.terrain (read live)
 * @param {{flat?: boolean}} [opts]  flat: perfectly level sand, for physics tests (?flat=1 in the URL).
 * @returns {import('../types.js').Terrain}
 */
export function createHeightfield(seed, terrainTuning, { flat = false } = {}) {
  /** @type {((x: number, z: number) => number) | null} */
  let deformation = null;

  const baseHeightAt = flat ? () => 0 : (x, z) => duneHeight(x, z, seed, terrainTuning);
  const heightAt = (x, z) => (deformation ? baseHeightAt(x, z) + deformation(x, z) : baseHeightAt(x, z));

  return {
    seed,
    baseHeightAt,
    heightAt,
    normalAt(x, z, out) {
      // Measure the slope by sampling a little to each side ("finite differences").
      const e = 0.25;
      const dx = heightAt(x + e, z) - heightAt(x - e, z);
      const dz = heightAt(x, z + e) - heightAt(x, z - e);
      return out.set(-dx, 2 * e, -dz).normalize();
    },
    setDeformation(sampler) {
      deformation = sampler;
    },
  };
}
