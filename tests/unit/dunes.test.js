import { describe, expect, it } from 'vitest';
import { duneHeight } from '../../src/terrain/dunes.js';
import { tuning } from '../../src/tuning.js';

const t = tuning.terrain;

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
});
