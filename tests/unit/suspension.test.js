import { describe, expect, it } from 'vitest';
import { springForce } from '../../src/vehicle/suspension.js';
import { tuning } from '../../src/tuning.js';

const p = tuning.vehicles.skiff.tread;

describe('springForce', () => {
  it('is zero when the spring is fully extended, whatever the speed', () => {
    expect(springForce(0, 0, p)).toBe(0);
    expect(springForce(0, 5, p)).toBe(0);
    expect(springForce(0, -5, p)).toBe(0);
    expect(springForce(-0.1, 3, p)).toBe(0);
  });

  it('grows with compression', () => {
    const a = springForce(0.1, 0, p);
    const b = springForce(0.2, 0, p);
    const c = springForce(0.4, 0, p);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    // A plain spring: force = stiffness x compression.
    expect(a).toBeCloseTo(p.stiffness * 0.1, 6);
  });

  it('damping opposes motion: squeezing fast pushes harder, springing back pushes softer', () => {
    const still = springForce(0.2, 0, p);
    expect(springForce(0.2, 1, p)).toBeGreaterThan(still);
    expect(springForce(0.2, -0.5, p)).toBeLessThan(still);
    // The numbers are as tuned: compression damping on the way in, rebound damping on the way out.
    expect(springForce(0.2, 1, p)).toBeCloseTo(still + p.compressionDamping * 1, 6);
    expect(springForce(0.2, -0.5, p)).toBeCloseTo(still - p.reboundDamping * 0.5, 6);
  });

  it('never pulls down, even when rebound damping beats the spring', () => {
    for (const compression of [0.001, 0.01, 0.1, 0.5]) {
      for (const speed of [-100, -10, -1, 0, 1, 10]) {
        expect(springForce(compression, speed, p)).toBeGreaterThanOrEqual(0);
      }
    }
    expect(springForce(0.01, -10, p)).toBe(0);
  });

  it('is capped, so one spike cannot launch the vehicle', () => {
    expect(springForce(10, 0, p)).toBe(p.maxForce);
    expect(springForce(0.3, 100, p)).toBe(p.maxForce);
    for (const compression of [0.1, 0.5, 1, 5, 50]) {
      for (const speed of [-5, 0, 5, 50]) {
        expect(springForce(compression, speed, p)).toBeLessThanOrEqual(p.maxForce);
      }
    }
  });

  it('works for the skis and the hull corners too', () => {
    const ski = tuning.vehicles.skiff.ski;
    expect(springForce(0.1, 0, ski)).toBeCloseTo(ski.stiffness * 0.1, 6);
    const hull = tuning.vehicles.skiff.hull;
    const spring = { stiffness: hull.stiffness, compressionDamping: hull.damping, reboundDamping: hull.damping, maxForce: hull.maxForce };
    expect(springForce(0.01, 0, spring)).toBeCloseTo(hull.stiffness * 0.01, 6);
  });

  it('skis are softer than treads', () => {
    expect(tuning.vehicles.skiff.ski.stiffness).toBeLessThan(tuning.vehicles.skiff.tread.stiffness);
  });
});
