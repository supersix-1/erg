import { describe, expect, it } from 'vitest';
import { stepStandIn } from '../../src/vehicle/vehicle.js';
import { tuning } from '../../src/tuning.js';

const t = tuning.vehicles.skiff.standIn;
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false };

function drive(input, seconds, s = { x: 0, z: 0, yaw: 0, speed: 0 }) {
  for (let i = 0; i < seconds * 60; i++) stepStandIn(s, input, t, 1 / 60);
  return s;
}

describe('stand-in vehicle', () => {
  it('throttle drives forward, which is -Z', () => {
    const s = drive({ ...idle, throttle: 1 }, 3);
    expect(s.z).toBeLessThan(-10);
    expect(Math.abs(s.x)).toBeLessThan(1e-6);
  });

  it('never exceeds top speed', () => {
    const s = drive({ ...idle, throttle: 1 }, 60);
    expect(s.speed).toBeLessThanOrEqual(t.topSpeed);
  });

  it('steering right while moving turns toward +X', () => {
    const s = drive({ ...idle, throttle: 1, steer: 1 }, 2);
    expect(s.x).toBeGreaterThan(1);
  });

  it('does not turn while standing still', () => {
    const s = drive({ ...idle, steer: 1 }, 2);
    expect(s.yaw).toBeCloseTo(0, 10);
  });

  it('coasts to a stop with no input', () => {
    const s = drive(idle, 30, { x: 0, z: 0, yaw: 0, speed: 20 });
    expect(Math.abs(s.speed)).toBeLessThan(0.1);
  });
});
