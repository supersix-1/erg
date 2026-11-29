import { describe, expect, it } from 'vitest';
import { approach, clamp, damp, lerp, smoothstep } from '../../src/core/math.js';
import { createRng, hash2 } from '../../src/core/rng.js';

describe('math helpers', () => {
  it('clamp, lerp, smoothstep', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
  });

  it('approach never overshoots', () => {
    expect(approach(0, 1, 0.3)).toBeCloseTo(0.3);
    expect(approach(0.9, 1, 0.3)).toBe(1);
    expect(approach(0, -1, 0.3)).toBeCloseTo(-0.3);
  });

  it('damp gives the same result at different frame rates', () => {
    let a = 0;
    for (let i = 0; i < 30; i++) a = damp(a, 1, 5, 1 / 30);
    let b = 0;
    for (let i = 0; i < 120; i++) b = damp(b, 1, 5, 1 / 120);
    expect(a).toBeCloseTo(b, 6);
  });
});

describe('repeatable randomness', () => {
  it('same seed gives the same numbers', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 5; i++) expect(a()).toBe(b());
  });

  it('hash2 is stable and within 0..1', () => {
    expect(hash2(3, -7, 1)).toBe(hash2(3, -7, 1));
    expect(hash2(3, -7, 1)).not.toBe(hash2(3, -7, 2));
    for (let i = -50; i < 50; i++) {
      const h = hash2(i, i * 3, 9);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
    }
  });
});
