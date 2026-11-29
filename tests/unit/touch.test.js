import { describe, expect, it } from 'vitest';
import { steerFromDrag } from '../../src/input/touchLayout.js';

describe('touch steering', () => {
  it('ignores tiny movements', () => {
    expect(steerFromDrag(5, 90, 8)).toBe(0);
    expect(steerFromDrag(-8, 90, 8)).toBe(0);
  });

  it('is negative to the left and positive to the right', () => {
    expect(steerFromDrag(-40, 90, 8)).toBeLessThan(0);
    expect(steerFromDrag(40, 90, 8)).toBeGreaterThan(0);
  });

  it('reaches full steering at the full drag distance and never goes past it', () => {
    expect(steerFromDrag(90, 90, 8)).toBe(1);
    expect(steerFromDrag(500, 90, 8)).toBe(1);
    expect(steerFromDrag(-500, 90, 8)).toBe(-1);
  });

  it('grows smoothly from zero just past the dead zone', () => {
    expect(steerFromDrag(9, 90, 8)).toBeCloseTo(1 / 82, 5);
    expect(steerFromDrag(49, 90, 8)).toBeCloseTo(0.5, 5);
  });
});
