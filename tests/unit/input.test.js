import { describe, expect, it } from 'vitest';
import { mergeInputs } from '../../src/input/input.js';
import { rampKeys } from '../../src/input/keyboard.js';

describe('keyboard ramp', () => {
  it('reaches full throttle after the ramp time, not before', () => {
    const state = { throttle: 0, brake: 0, steer: 0 };
    const held = { throttle: true, brake: false, left: false, right: false };
    for (let i = 0; i < 6; i++) rampKeys(state, held, 1 / 60, 0.2); // 0.1 s
    expect(state.throttle).toBeCloseTo(0.5, 5);
    for (let i = 0; i < 6; i++) rampKeys(state, held, 1 / 60, 0.2); // 0.2 s
    expect(state.throttle).toBe(1);
  });

  it('left and right together cancel out', () => {
    const state = { throttle: 0, brake: 0, steer: 0.5 };
    rampKeys(state, { throttle: false, brake: false, left: true, right: true }, 1, 0.2);
    expect(state.steer).toBe(0);
  });

  it('steer is negative for left, positive for right', () => {
    const state = { throttle: 0, brake: 0, steer: 0 };
    rampKeys(state, { throttle: false, brake: false, left: true, right: false }, 1, 0.2);
    expect(state.steer).toBe(-1);
  });
});

describe('merging input devices', () => {
  it('the device pushing hardest wins, and unused devices are ignored', () => {
    const out = { throttle: 0, brake: 0, steer: 0, handbrake: false };
    mergeInputs(out, [
      { throttle: 0.2, brake: 0, steer: -0.3, handbrake: false },
      null,
      { throttle: 0.9, brake: 0.1, steer: 0.1, handbrake: true },
    ]);
    expect(out).toEqual({ throttle: 0.9, brake: 0.1, steer: -0.3, handbrake: true });
  });

  it('clamps out-of-range values', () => {
    const out = { throttle: 0, brake: 0, steer: 0, handbrake: false };
    mergeInputs(out, [{ throttle: 3, brake: -1, steer: -4, handbrake: false }]);
    expect(out).toEqual({ throttle: 1, brake: 0, steer: -1, handbrake: false });
  });
});
