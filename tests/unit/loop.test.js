import { describe, expect, it } from 'vitest';
import { createFixedClock, FIXED_STEP } from '../../src/core/loop.js';

describe('fixed clock', () => {
  it('runs one tick per 1/60 s frame', () => {
    const clock = createFixedClock();
    for (let i = 0; i < 10; i++) expect(clock.advance(FIXED_STEP).steps).toBe(1);
  });

  it('runs two ticks for a 30 fps frame and none for a very short one', () => {
    const clock = createFixedClock();
    expect(clock.advance(1 / 30).steps).toBe(2);
    expect(clock.advance(0.001).steps).toBe(0);
  });

  it('keeps total simulated time equal to real time', () => {
    const clock = createFixedClock();
    let ticks = 0;
    for (let i = 0; i < 144; i++) ticks += clock.advance(1 / 144).steps; // one second at 144 fps
    expect(ticks).toBeGreaterThanOrEqual(59);
    expect(ticks).toBeLessThanOrEqual(60);
  });

  it('caps the ticks per frame and drops the backlog', () => {
    const clock = createFixedClock({ maxSteps: 5 });
    expect(clock.advance(2).steps).toBe(5);
    expect(clock.advance(FIXED_STEP).steps).toBe(1);
  });

  it('reports alpha between 0 and 1', () => {
    const clock = createFixedClock();
    const { alpha } = clock.advance(FIXED_STEP * 1.5);
    expect(alpha).toBeCloseTo(0.5, 5);
  });
});
