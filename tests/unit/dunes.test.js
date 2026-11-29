import { describe, expect, it } from 'vitest';
import { duneHeight } from '../../src/terrain/dunes.js';
import { createRng } from '../../src/core/rng.js';
import { tuning } from '../../src/tuning.js';

const t = tuning.terrain;
const RAD2DEG = 180 / Math.PI;

// Measures the slope at (x, z) by looking half a metre to each side ("central
// differences"). Returns the sideways rate of change along X (negative = the sand
// falls away toward +X, the steep side of a dune) and the overall slope angle.
function slopeAt(x, z, seed, tune = t) {
  const e = 0.5;
  const dx = (duneHeight(x + e, z, seed, tune) - duneHeight(x - e, z, seed, tune)) / (2 * e);
  const dz = (duneHeight(x, z + e, seed, tune) - duneHeight(x, z - e, seed, tune)) / (2 * e);
  return { dx, degrees: Math.atan(Math.hypot(dx, dz)) * RAD2DEG };
}

/** Slope angles (degrees) and X-slopes at `count` repeatable scattered points. */
function scatter(count, seed, tune = t) {
  const rng = createRng(seed * 31 + 7);
  const degrees = new Float64Array(count);
  const dxs = new Float64Array(count);
  const heights = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const x = (rng() - 0.5) * 20000;
    const z = (rng() - 0.5) * 20000;
    const s = slopeAt(x, z, seed, tune);
    degrees[i] = s.degrees;
    dxs[i] = s.dx;
    heights[i] = duneHeight(x, z, seed, tune);
  }
  return { degrees, dxs, heights };
}

describe('dunes', () => {
  it('same seed and position always give the same height', () => {
    expect(duneHeight(123.4, -56.7, 1, t)).toBe(duneHeight(123.4, -56.7, 1, t));
  });

  it('different seeds give different deserts', () => {
    expect(duneHeight(123.4, -56.7, 1, t)).not.toBe(duneHeight(123.4, -56.7, 2, t));
  });

  it('is continuous: no cliffs between neighbouring points', () => {
    let worst = 0;
    for (let i = 0; i < 20000; i++) {
      const x = i * 0.37 - 3000;
      const z = Math.sin(i) * 2000;
      worst = Math.max(worst, Math.abs(duneHeight(x + 0.05, z, 1, t) - duneHeight(x, z, 1, t)));
    }
    expect(worst).toBeLessThan(0.1); // under 0.1 m of height change per 5 cm step
  });

  it('stays finite far from the origin', () => {
    expect(Number.isFinite(duneHeight(1e6, -1e6, 1, t))).toBe(true);
  });

  it('is never steeper than dry sand can hold, on several seeds', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { degrees } = scatter(50000, seed);
      let steepest = 0;
      for (const d of degrees) steepest = Math.max(steepest, d);
      expect(steepest).toBeLessThanOrEqual(35);
      // ... but the steep faces really are steep (not flattened to nothing).
      expect(steepest).toBeGreaterThan(28);
    }
  });

  it('has steep faces, and plenty of gentle ground to cruise on', () => {
    const { degrees } = scatter(50000, 1);
    const steeperThan25 = degrees.filter((d) => d > 25).length / degrees.length;
    const gentlerThan12 = degrees.filter((d) => d < 12).length / degrees.length;
    expect(steeperThan25).toBeGreaterThanOrEqual(0.03);
    expect(gentlerThan12).toBeGreaterThanOrEqual(0.4);
  });

  it('is lopsided: slopes falling toward +X are much steeper than slopes rising toward +X', () => {
    for (const seed of [1, 2]) {
      const { dxs } = scatter(50000, seed);
      let fallSum = 0;
      let fallCount = 0;
      let riseSum = 0;
      let riseCount = 0;
      for (const dx of dxs) {
        if (dx < 0) {
          fallSum -= dx;
          fallCount++;
        } else {
          riseSum += dx;
          riseCount++;
        }
      }
      const fall = fallSum / fallCount;
      const rise = riseSum / riseCount;
      expect(fall / rise).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('has knife-edge crests: gentle just upwind, steep just downwind', () => {
    for (const seed of [1, 2, 3]) {
      let crests = 0;
      let sharp = 0;
      for (let line = 0; line < 12; line++) {
        const z = line * 311 - 1700;
        const n = 8000; // 4 km along X in half-metre steps
        const h = new Float64Array(n);
        for (let i = 0; i < n; i++) h[i] = duneHeight(-2000 + i * 0.5, z, seed, t);
        for (let i = 20; i < n - 20; i++) {
          if (h[i] > h[i - 1] && h[i] >= h[i + 1] && h[i] > 9) {
            // A tall crest. Look 4 m downwind and 4 m upwind of it.
            const lee = Math.atan((h[i] - h[i + 8]) / 4) * RAD2DEG;
            const windward = Math.atan((h[i] - h[i - 8]) / 4) * RAD2DEG;
            crests++;
            if (lee > 24 && windward < 20 && lee > windward + 8) sharp++;
          }
        }
      }
      expect(crests).toBeGreaterThan(100);
      expect(sharp / crests).toBeGreaterThan(0.75);
    }
  });

  it('keeps heights between -10 m and 50 m, with dunes of a sensible size', () => {
    for (const seed of [1, 2, 3]) {
      const { heights } = scatter(50000, seed);
      let lowest = Infinity;
      let highest = -Infinity;
      for (const h of heights) {
        lowest = Math.min(lowest, h);
        highest = Math.max(highest, h);
      }
      expect(lowest).toBeGreaterThanOrEqual(-10);
      expect(highest).toBeLessThanOrEqual(50);
      expect(highest).toBeGreaterThan(15); // tall dunes exist
    }
  });

  it('has flat stretches between the dune fields, and dune fields', () => {
    // Look at 480 m wide windows. In a flat stretch the sand rises less than 3 m
    // across the whole window; in a dune field it rises more than 10 m.
    const rng = createRng(99);
    let flat = 0;
    let dunes = 0;
    const windows = 300;
    for (let w = 0; w < windows; w++) {
      const cx = (rng() - 0.5) * 30000;
      const cz = (rng() - 0.5) * 30000;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 12; j++) {
          const h = duneHeight(cx + (i - 6) * 40, cz + (j - 6) * 40, 1, t);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      }
      if (hi - lo < 3) flat++;
      if (hi - lo > 10) dunes++;
    }
    expect(flat / windows).toBeGreaterThan(0.08);
    expect(dunes / windows).toBeGreaterThan(0.4);
  });

  it('keeps the area around the start in a dune field, with a drivable slope', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      let relief = 0;
      for (let i = -5; i <= 5; i++) relief = Math.max(relief, Math.abs(duneHeight(i * 60, 0, seed, t) - duneHeight(0, 0, seed, t)));
      expect(relief).toBeGreaterThan(3); // dunes, not a table top
      expect(slopeAt(0, 0, seed).degrees).toBeLessThan(25); // not parked on a steep face
    }
  });

  it('cannot be pushed past the sand limit by the tuning slider', () => {
    const extreme = { ...t, leeSlopeDeg: 80 };
    const { degrees } = scatter(20000, 1, extreme);
    let steepest = 0;
    for (const d of degrees) steepest = Math.max(steepest, d);
    expect(steepest).toBeLessThanOrEqual(36);
  });

  it('survives sliders dragged to zero without turning into NaN', () => {
    const zeroed = {};
    for (const key of Object.keys(t)) zeroed[key] = 0;
    expect(Number.isFinite(duneHeight(100, 200, 1, zeroed))).toBe(true);
  });

  it('stays finite with any one slider at zero, at many spots', () => {
    // The first single-point check above only shows that the all-zero case works at one
    // spot. Here every slider is zeroed on its own (so the others stay at their normal
    // values and the desert is fully built) and many spots are tried.
    for (const key of Object.keys(t)) {
      const tune = { ...t, [key]: 0 };
      let notFinite = 0;
      for (let i = 0; i < 3000; i++) {
        const x = Math.sin(i * 12.9898) * 6000;
        const z = Math.cos(i * 78.233) * 6000;
        if (!Number.isFinite(duneHeight(x, z, 1, tune))) notFinite++;
      }
      expect({ key, notFinite }).toEqual({ key, notFinite: 0 });
    }
  });

  it('reads every shape slider live: changing any one of them changes the desert', () => {
    // Guards against a look number being hidden in dunes.js where the debug panel
    // cannot reach it: if a slider does nothing, this fails and names it.
    // The terrain section also holds the numbers for building the mesh (task T2). Those are
    // read by terrain.js and chunks.js, never by duneHeight, so they are skipped here by
    // name: a new dune slider that does nothing must still fail this test.
    const meshKeys = new Set(['splitFactor', 'minCell', 'cellVerts', 'viewDistance', 'skirtDepth', 'buildBudgetMs', 'calmBuildMs']);
    for (const key of Object.keys(t)) {
      if (meshKeys.has(key)) continue;
      const tune = { ...t, [key]: t[key] * 0.5 };
      let changed = 0;
      for (let i = 0; i < 3000; i++) {
        const x = Math.sin(i * 12.9898) * 6000;
        const z = Math.cos(i * 78.233) * 6000;
        if (Math.abs(duneHeight(x, z, 1, tune) - duneHeight(x, z, 1, t)) > 1e-9) changed++;
      }
      expect({ key, changedSomething: changed > 0 }).toEqual({ key, changedSomething: true });
    }
  });

  it('is fast: 200,000 calls in under 400 ms', () => {
    let sum = 0;
    for (let i = 0; i < 20000; i++) sum += duneHeight(i * 1.3, i * -0.7, 1, t); // warm-up
    const start = performance.now();
    for (let i = 0; i < 200000; i++) sum += duneHeight(i * 1.7 - 5000, Math.sin(i) * 3000, 1, t);
    const elapsed = performance.now() - start;
    expect(Number.isFinite(sum)).toBe(true);
    expect(elapsed).toBeLessThan(400);
  });
});
