import { describe, expect, it } from 'vitest';
import { bumpDepth, springForce, springPush } from '../../src/vehicle/suspension.js';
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
    // Each has the speed-squared part on top (see 'damping that grows with speed' below).
    const quad = p.dampingQuad ?? 0;
    expect(springForce(0.2, 1, p)).toBeCloseTo(still + (p.compressionDamping + quad * 1) * 1, 6);
    expect(springForce(0.2, -0.5, p)).toBeCloseTo(still - (p.reboundDamping + quad * 0.5) * 0.5, 6);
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

// ---- Long travel, progressive bump stop and rebound damping (task V3) -----------------------------------

describe('travel', () => {
  it('is long: 0.8 m on the treads and 0.9 m on the skis', () => {
    expect(tuning.vehicles.skiff.tread.travel).toBeCloseTo(0.8, 6);
    expect(tuning.vehicles.skiff.ski.travel).toBeCloseTo(0.9, 6);
  });
});

describe.each([
  ['tread', tuning.vehicles.skiff.tread],
  ['ski', tuning.vehicles.skiff.ski],
])('progressive bump stop on the %s', (_name, spring) => {
  const start = spring.bumpStart * spring.travel; // compression where the stop begins

  it('begins in the last 20% of the travel', () => {
    expect(spring.bumpStart).toBeCloseTo(0.8, 6);
    expect(bumpDepth(start - 0.001, spring)).toBe(0);
    expect(bumpDepth(spring.travel, spring)).toBeCloseTo(1, 9);
  });

  it('makes the force rise faster in the last 20% of travel than before it', () => {
    // Average rise in force per metre of squeeze, over equal-sized steps (no damping: speed 0).
    const slope = (from, to) => (springForce(to * spring.travel, 0, spring) - springForce(from * spring.travel, 0, spring)) / ((to - from) * spring.travel);
    const early = slope(0.5, 0.6);
    const late = slope(0.9, 1.0);
    expect(early).toBeCloseTo(spring.stiffness, 3); // a plain spring before the stop
    expect(late).toBeGreaterThan(early * 1.5); // sharply stiffer inside it
    // ...and it keeps getting stiffer the deeper it goes.
    expect(slope(0.95, 1.0)).toBeGreaterThan(slope(0.8, 0.85));
    expect(slope(0.9, 1.0)).toBeGreaterThan(slope(0.8, 0.9));
  });

  it('has no step: the force is continuous across the start of the bump stop', () => {
    // Just either side of the threshold, with the damper at work too (the whole force, not only the spring).
    for (const speed of [0, 1, -1]) {
      const below = springForce(start - 1e-9, speed, spring);
      const above = springForce(start + 1e-9, speed, spring);
      expect(Math.abs(above - below)).toBeLessThan(1e-3); // newtons
    }
    // Walk through the whole stop (and a little past full travel, to 120%) in tiny steps: no single step
    // may jump by more than the steepest the curve ever gets. (A step in the curve would show up as one
    // huge jump.) The curve is steepest at the far end, where u = 2.
    const dx = 1e-4;
    const length = (1 - spring.bumpStart) * spring.travel;
    const steepest = (spring.stiffness + (2 * spring.bumpForce * 2) / length) * dx * 1.01;
    for (let x = dx; x < spring.travel * 1.2; x += dx) {
      expect(springPush(x, spring) - springPush(x - dx, spring)).toBeLessThan(steepest);
    }
  });

  it('is smooth too: the slope carries on through the start as well (no kink)', () => {
    const slopeAt = (x) => (springPush(x + 1e-7, spring) - springPush(x - 1e-7, spring)) / 2e-7;
    // A hair either side of the start, the spring is as stiff as the plain spring (the stop eases in from nothing).
    expect(slopeAt(start - 1e-5)).toBeCloseTo(spring.stiffness, 0);
    expect(Math.abs(slopeAt(start + 1e-5) - spring.stiffness)).toBeLessThan(spring.stiffness * 0.005);
  });

  it('adds exactly bumpForce at full travel and keeps rising beyond it', () => {
    expect(springPush(spring.travel, spring)).toBeCloseTo(spring.stiffness * spring.travel + spring.bumpForce, 6);
    expect(springPush(spring.travel * 1.1, spring)).toBeGreaterThan(springPush(spring.travel, spring));
  });

  it('never pushes harder than the force cap', () => {
    for (const x of [0.5, 0.7, 0.8, 0.9, 1, 1.5]) {
      for (const speed of [-5, 0, 3, 12]) expect(springForce(x * spring.travel, speed, spring)).toBeLessThanOrEqual(spring.maxForce);
    }
  });

  it('stays out of the way of ordinary driving: the skiff resting on its springs is well short of it', () => {
    const def = tuning.vehicles.skiff;
    const restingSqueeze = (def.mass * tuning.world.gravity) / (def.tread.count * 2 * def.tread.stiffness + def.ski.count * 2 * def.ski.stiffness);
    expect(restingSqueeze).toBeLessThan(start * 0.6);
    expect(springPush(restingSqueeze, spring)).toBeCloseTo(spring.stiffness * restingSqueeze, 9);
  });
});

describe.each([
  ['tread', tuning.vehicles.skiff.tread],
  ['ski', tuning.vehicles.skiff.ski],
])('rebound damping on the %s', (_name, spring) => {
  it('is larger than compression damping in the tuning', () => {
    expect(spring.reboundDamping).toBeGreaterThan(spring.compressionDamping);
  });

  it('takes more force away while springing back than it adds while being squeezed, at the same speed', () => {
    // Away from the force cap and from zero, the change from the resting force is the damping alone.
    for (const fraction of [0.2, 0.35, 0.5, 0.9]) {
      const compression = fraction * spring.travel;
      const still = springForce(compression, 0, spring);
      for (const speed of [0.05, 0.1, 0.25, 0.5, 1, 3]) {
        const squeezed = springForce(compression, speed, spring);
        const extending = springForce(compression, -speed, spring);
        if (squeezed >= spring.maxForce || extending <= 0) continue; // a cap hides the comparison
        expect(still - extending).toBeGreaterThan(squeezed - still);
      }
    }
  });

  it('stays larger at high speed too, so a big landing is not followed by a bounce', () => {
    const compression = 0.5 * spring.travel;
    const still = springPush(compression, spring);
    // Compare the damping alone, ignoring caps: rebound minus the spring versus compression minus the spring.
    const asked = (speed) => {
      const damping = (speed >= 0 ? spring.compressionDamping : spring.reboundDamping) + (spring.dampingQuad ?? 0) * Math.abs(speed);
      return damping * Math.abs(speed);
    };
    for (const speed of [0.5, 2, 6, 12]) expect(asked(-speed)).toBeGreaterThan(asked(speed));
    expect(still).toBeGreaterThan(0);
  });
});

describe.each([
  ['tread', tuning.vehicles.skiff.tread],
  ['ski', tuning.vehicles.skiff.ski],
])('damping that grows with speed on the %s', (_name, spring) => {
  const compression = 0.3 * spring.travel;

  it('is gentle at everyday speeds and strong in a heavy landing', () => {
    const extra = (speed) => springForce(compression, speed, { ...spring, maxForce: 1e9 }) - springPush(compression, spring);
    const linear = (speed) => spring.compressionDamping * speed;
    // At half a metre per second the speed-squared part is a small addition...
    expect(extra(0.5)).toBeLessThan(linear(0.5) * 1.3);
    // ...at 10 m/s it is more than the plain damper alone would give.
    expect(extra(10)).toBeGreaterThan(linear(10) * 1.8);
  });

  it('grows faster than speed: doubling the squeeze speed more than doubles the damping force', () => {
    const big = { ...spring, maxForce: 1e9 };
    const extra = (speed) => springForce(compression, speed, big) - springPush(compression, spring);
    expect(extra(8)).toBeGreaterThan(extra(4) * 2);
  });
});

describe('damping inside the bump stop', () => {
  const spring = tuning.vehicles.skiff.tread;
  const uncapped = { ...spring, maxForce: 1e9 };

  it('is stronger than damping outside it, both squeezing and springing back, so the stop soaks up energy', () => {
    const force = (fraction, speed) => springForce(fraction * spring.travel, speed, uncapped) - springPush(fraction * spring.travel, spring);
    expect(force(0.95, 1)).toBeGreaterThan(force(0.5, 1));
    expect(-force(0.95, -1)).toBeGreaterThan(-force(0.5, -1));
  });

  it('starts from nothing, so there is no step in the damping either', () => {
    const start = spring.bumpStart * spring.travel;
    for (const speed of [2, -2]) {
      expect(Math.abs(springForce(start + 1e-9, speed, uncapped) - springForce(start - 1e-9, speed, uncapped))).toBeLessThan(1e-3);
    }
  });
});

describe('a spring with no bump stop and no extras (the hull corners)', () => {
  const plain = { stiffness: 1000, compressionDamping: 10, reboundDamping: 20, maxForce: 1e9 };
  it('stays a plain spring and damper all the way down', () => {
    expect(springPush(0.9, plain)).toBeCloseTo(900, 9);
    expect(springForce(5, 0, plain)).toBeCloseTo(5000, 6);
    expect(springForce(0.5, 2, plain)).toBeCloseTo(500 + 20, 9);
    expect(springForce(0.5, -2, plain)).toBeCloseTo(500 - 40, 9);
    expect(bumpDepth(0.9, plain)).toBe(0);
  });
});
