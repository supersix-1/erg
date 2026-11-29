import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/tuning.js';
import {
  engineForce,
  gripForce,
  gripGain,
  groundSlip,
  idleBrake,
  pedals,
  rollingDrag,
  skiAngle,
  stepTrack,
  treadCommand,
} from '../../src/vehicle/traction.js';

const tread = tuning.vehicles.skiff.tread;
const ski = tuning.vehicles.skiff.ski;
const out = () => ({ long: 0, side: 0 });

describe('gripForce', () => {
  it('never exceeds load x friction, whatever the slip', () => {
    for (const p of [tread, ski]) {
      for (const load of [10, 500, 2000, 30000]) {
        for (const slipLong of [-40, -3, -0.2, 0, 0.1, 2, 25]) {
          for (const slipSide of [-30, -2, -0.05, 0, 0.3, 8]) {
            for (const speed of [0, 2, 25]) {
              const f = gripForce(load, slipLong, slipSide, speed, p, out());
              // Each direction stays inside its own friction limit...
              expect(Math.abs(f.long)).toBeLessThanOrEqual(p.muLong * load * (1 + 1e-9));
              expect(Math.abs(f.side)).toBeLessThanOrEqual(p.muSide * load * (1 + 1e-9));
              // ...and so does the total.
              expect(Math.hypot(f.long, f.side)).toBeLessThanOrEqual(Math.max(p.muLong, p.muSide) * load * (1 + 1e-9));
            }
          }
        }
      }
    }
  });

  it('opposes sliding', () => {
    for (const slipSide of [-5, -0.1, 0.1, 5]) {
      const f = gripForce(2000, 0, slipSide, 0, tread, out());
      expect(f.side * slipSide).toBeLessThan(0); // pushes the other way
    }
    // Belt faster than the ground: the sand pushes the vehicle forward. Slower: it pushes it back.
    expect(gripForce(2000, 1, 0, 0, tread, out()).long).toBeGreaterThan(0);
    expect(gripForce(2000, -1, 0, 0, tread, out()).long).toBeLessThan(0);
  });

  it('is zero with zero load (or when pulled up off the sand)', () => {
    const f = gripForce(0, 5, 5, 3, tread, out());
    expect(f.long).toBe(0);
    expect(f.side).toBe(0);
    const g = gripForce(-100, 5, 5, 3, tread, out());
    expect(g.long).toBe(0);
    expect(g.side).toBe(0);
  });

  it('is zero when nothing slips, and grows with a little slip', () => {
    const none = gripForce(2000, 0, 0, 0, tread, out());
    expect(none.long).toBe(0);
    expect(Math.abs(none.side)).toBe(0);
    const a = gripForce(2000, 0, 0.02, 0, tread, out());
    const b = gripForce(2000, 0, 0.04, 0, tread, out());
    expect(Math.abs(b.side)).toBeGreaterThan(Math.abs(a.side));
  });

  it('treads grip harder lengthwise than sideways (so the rear can slide)', () => {
    expect(tread.muLong).toBeGreaterThan(tread.muSide);
    const big = 100; // m/s of slip: far past the friction limit
    expect(gripForce(2000, big, 0, 0, tread, out()).long).toBeGreaterThan(Math.abs(gripForce(2000, 0, big, 0, tread, out()).side));
  });

  it('skis barely grip lengthwise but bite sideways (that is what steers)', () => {
    const big = 100;
    const along = Math.abs(gripForce(1000, big, 0, 0, ski, out()).long);
    const across = Math.abs(gripForce(1000, 0, big, 0, ski, out()).side);
    expect(along).toBeLessThan(across / 10);
  });

  it('a ski sliding forward and sideways at once still holds sideways', () => {
    const f = gripForce(1000, -25, 2, 25, ski, out());
    expect(Math.abs(f.side)).toBeGreaterThan(0.5 * ski.muSide * 1000 * 0.5);
    expect(Math.abs(f.long)).toBeLessThan(Math.abs(f.side));
  });

  it('shares one friction budget: pushing hard lengthwise leaves less for sideways', () => {
    const free = Math.abs(gripForce(2000, 0, 3, 0, tread, out()).side);
    const busy = Math.abs(gripForce(2000, 50, 3, 0, tread, out()).side);
    expect(busy).toBeLessThan(free);
  });

  it('grip builds up more gently at speed', () => {
    expect(gripGain(1, 25, tread)).toBeLessThan(gripGain(1, 0, tread));
    expect(gripGain(1, 0, tread)).toBeCloseTo(tread.gripStiffness, 9);
    expect(gripGain(1, 100, { ...tread, speedSoftening: 0 })).toBeCloseTo(tread.gripStiffness, 9);
  });
});

describe('groundSlip', () => {
  const up = { x: 0, y: 1, z: 0 };
  const forward = { x: 0, y: 0, z: -1 };

  it('splits velocity into along and across the rolling direction', () => {
    // Moving forward at 5 and sliding to the right (+X) at 2.
    const s = groundSlip({ x: 2, y: 0, z: -5 }, forward, up, { long: 0, side: 0 });
    expect(s.long).toBeCloseTo(5, 9);
    expect(s.side).toBeCloseTo(2, 9); // +X is the right of a vehicle facing -Z
    const left = groundSlip({ x: -3, y: 0, z: 0 }, forward, up, { long: 0, side: 0 });
    expect(left.side).toBeCloseTo(-3, 9);
  });

  it('ignores velocity going into or out of the sand', () => {
    const s = groundSlip({ x: 0, y: -4, z: -1 }, forward, up, { long: 0, side: 0 });
    expect(s.long).toBeCloseTo(1, 9);
    expect(s.side).toBeCloseTo(0, 9);
  });

  it('works on a slope', () => {
    // Sand tilted 45 degrees about the X axis: normal leans toward +Z.
    const r = Math.SQRT1_2;
    const normal = { x: 0, y: r, z: r };
    const rolling = { x: 0, y: -r, z: r }; // flat along that sand, pointing downhill-ish
    // A velocity straight along the sand slope has no slip across.
    const s = groundSlip({ x: 0, y: -2 * r, z: 2 * r }, rolling, normal, { long: 0, side: 0 });
    expect(s.long).toBeCloseTo(2, 9);
    expect(s.side).toBeCloseTo(0, 9);
  });
});

describe('pedals', () => {
  const o = () => ({ drive: 0, brake: 0 });
  it('throttle drives forward', () => {
    const r = pedals({ throttle: 0.7, brake: 0 }, 5, o());
    expect(r.drive).toBeCloseTo(0.7, 9);
    expect(r.brake).toBe(0);
  });
  it('the brake pedal brakes while rolling forward', () => {
    const r = pedals({ throttle: 0, brake: 1 }, 10, o());
    expect(r.brake).toBe(1);
    expect(r.drive).toBe(0);
  });
  it('the brake pedal reverses once stopped', () => {
    const r = pedals({ throttle: 0, brake: 1 }, 0.1, o());
    expect(r.brake).toBe(0);
    expect(r.drive).toBe(-1);
    expect(pedals({ throttle: 0, brake: 0.5 }, -3, o()).drive).toBe(-0.5);
  });
  it('brake wins when both pedals are down while moving', () => {
    const r = pedals({ throttle: 1, brake: 1 }, 10, o());
    expect(r.drive).toBe(0);
    expect(r.brake).toBe(1);
  });
});

describe('engine, brakes and steering', () => {
  it('the engine pushes forward with throttle and fades out at top speed', () => {
    expect(engineForce(1, 0, tread)).toBeCloseTo(tread.driveForce, 6);
    expect(engineForce(1, tread.topSpeed / 2, tread)).toBeCloseTo(tread.driveForce / 2, 6);
    expect(engineForce(1, tread.topSpeed, tread)).toBe(0);
    expect(engineForce(1, tread.topSpeed * 2, tread)).toBe(0);
    expect(engineForce(0, 5, tread)).toBe(0);
  });

  it('reverse pushes backward, more gently, and fades at reverse top speed', () => {
    const f = engineForce(-1, 0, tread);
    expect(f).toBeLessThan(0);
    expect(Math.abs(f)).toBeLessThan(tread.driveForce);
    expect(engineForce(-1, -tread.reverseTopSpeed, tread)).toBeCloseTo(0, 9);
  });

  it('steering makes the outer tread push harder at low speed, and fades with speed', () => {
    const left = treadCommand(0.5, 1, 1, 0, tread); // steering right: left tread is the outer one
    const right = treadCommand(0.5, 1, -1, 0, tread);
    expect(left).toBeGreaterThan(right);
    const fast = treadCommand(0.5, 1, 1, 30, tread);
    expect(fast).toBeCloseTo(0.5, 9);
    expect(treadCommand(1, 1, 1, 0, tread)).toBeLessThanOrEqual(1);
    expect(treadCommand(-1, -1, 1, 0, tread)).toBeGreaterThanOrEqual(-1);
  });

  it('a track speeds up under engine push and slows under braking, never reversing', () => {
    const h = 1 / 60;
    expect(stepTrack(0, 5000, 0, 0, 0, false, 400, h)).toBeGreaterThan(0);
    expect(stepTrack(5, 0, 0, 0, 5000, false, 400, h)).toBeLessThan(5);
    expect(stepTrack(0.01, 0, 0, 0, 100000, false, 400, h)).toBe(0); // brake stops it, does not flip it
    expect(stepTrack(-0.01, 0, 0, 0, 100000, false, 400, h)).toBe(0);
    expect(stepTrack(20, 9000, 0, 0, 0, true, 400, h)).toBe(0); // handbrake locks it
    // The sand dragging on the vehicle slows the belt (equal and opposite).
    expect(stepTrack(5, 0, 1000, 0, 0, false, 400, h)).toBeLessThan(5);
  });

  it('rolling resistance always opposes the belt and is smooth through zero', () => {
    expect(rollingDrag(10000, 5, 0.06)).toBeGreaterThan(0);
    expect(rollingDrag(10000, -5, 0.06)).toBeLessThan(0);
    expect(rollingDrag(10000, 0, 0.06)).toBe(0);
    expect(Math.abs(rollingDrag(10000, 0.1, 0.06))).toBeLessThan(Math.abs(rollingDrag(10000, 1, 0.06)));
  });

  it('the idle brake holds a parked skiff and fades out with speed', () => {
    expect(idleBrake(0, 0, 0, tread)).toBe(tread.idleBrakeForce);
    expect(idleBrake(0, 0, tread.idleBrakeSpeed, tread)).toBe(0);
    expect(idleBrake(0, 0, -tread.idleBrakeSpeed, tread)).toBe(0);
    expect(idleBrake(1, 0, 0, tread)).toBe(0); // not while driving
    expect(idleBrake(0, 1, 0, tread)).toBe(0); // not while braking
  });

  it('ski steering: right is positive, full lock when slow, less at speed', () => {
    const wheelbase = 3.5;
    const slow = skiAngle(1, 1, wheelbase, ski);
    expect(slow).toBeCloseTo((ski.maxSteerDeg * Math.PI) / 180, 9);
    expect(skiAngle(-1, 1, wheelbase, ski)).toBeCloseTo(-slow, 9);
    expect(skiAngle(0, 10, wheelbase, ski)).toBe(0);
    expect(skiAngle(1, 25, wheelbase, ski)).toBeLessThan(skiAngle(1, 10, wheelbase, ski));
    expect(skiAngle(1, 25, wheelbase, ski)).toBeGreaterThan(0);
    expect(skiAngle(0.5, 1, wheelbase, ski)).toBeCloseTo(slow / 2, 9);
  });
});
