import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createHeightfield } from '../../src/terrain/heightfield.js';
import { tuning } from '../../src/tuning.js';

const t = tuning.terrain;

describe('heightfield', () => {
  it('adds deformation on top of the dunes', () => {
    const field = createHeightfield(1, t);
    const base = field.heightAt(10, 20);
    field.setDeformation(() => -0.25);
    expect(field.heightAt(10, 20)).toBeCloseTo(base - 0.25, 10);
    expect(field.baseHeightAt(10, 20)).toBe(base);
    field.setDeformation(null);
    expect(field.heightAt(10, 20)).toBe(base);
  });

  it('normals are unit length and point up', () => {
    const field = createHeightfield(1, t);
    const n = new Vector3();
    for (let i = 0; i < 100; i++) {
      field.normalAt(i * 13.1, i * -7.3, n);
      expect(n.length()).toBeCloseTo(1, 6);
      expect(n.y).toBeGreaterThan(0);
    }
  });
});
