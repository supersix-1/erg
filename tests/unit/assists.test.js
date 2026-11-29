import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import { createEvents } from '../../src/core/events.js';
import { createHeightfield } from '../../src/terrain/heightfield.js';
import { tuning } from '../../src/tuning.js';
import {
  airAxisTorque,
  airControlTorque,
  antiFlipTorque,
  applyAssists,
  attitudeRates,
  downhillGripFactor,
  groundTravel,
  isOn,
  rollAngle,
  sandDragForce,
} from '../../src/vehicle/assists.js';
import { createVehicle } from '../../src/vehicle/vehicle.js';

const def = tuning.vehicles.skiff;
const p = def.assists;
const DEG = Math.PI / 180;
const out2 = () => ({ roll: 0, pitch: 0 });
const level = { roll: 0, pitch: 0, rollRate: 0, pitchRate: 0 };
const vec = () => ({ x: 0, y: 0, z: 0 });
/** Parameters with some values replaced, without touching the live tuning. */
const withParams = (changes) => ({ ...p, ...changes });

describe('air control', () => {
  it('is zero on the ground, whatever the player asks', () => {
    for (const [steer, throttle, brake] of [
      [1, 1, 0],
      [-1, 0, 1],
      [0.5, 0.5, 0.5],
    ]) {
      const t = airControlTorque(0, steer, throttle, brake, level, p, out2());
      expect(t.roll).toBe(0);
      expect(t.pitch).toBe(0);
    }
  });

  it('is zero when the player asks for nothing', () => {
    const t = airControlTorque(1, 0, 0, 0, level, p, out2());
    expect(t.roll).toBe(0);
    expect(t.pitch).toBe(0);
  });

  it('leans right when steering right and left when steering left, in proportion to the steering', () => {
    const right = airControlTorque(1, 1, 0, 0, level, p, out2()).roll;
    const left = airControlTorque(1, -1, 0, 0, level, p, out2()).roll;
    const half = airControlTorque(1, 0.5, 0, 0, level, p, out2()).roll;
    expect(right).toBeGreaterThan(0);
    expect(left).toBeCloseTo(-right, 9);
    expect(half).toBeCloseTo(right / 2, 9);
    expect(right).toBeCloseTo(p.airRollTorque, 9);
  });

  it('tips the nose down with throttle and up with brake', () => {
    expect(airControlTorque(1, 0, 1, 0, level, p, out2()).pitch).toBeLessThan(0);
    expect(airControlTorque(1, 0, 0, 1, level, p, out2()).pitch).toBeGreaterThan(0);
    expect(airControlTorque(1, 0, 1, 1, level, p, out2()).pitch).toBe(0); // both pedals cancel
  });

  it('eases in over the first moments of a jump and is at full strength after that', () => {
    const early = Math.abs(airControlTorque(1 / 60, 1, 0, 0, level, p, out2()).roll);
    const later = Math.abs(airControlTorque(p.airControlRamp, 1, 0, 0, level, p, out2()).roll);
    expect(early).toBeGreaterThan(0); // "while airTime > 0": it does work from the very first tick
    expect(early).toBeLessThan(later * 0.2);
    expect(later).toBeCloseTo(p.airRollTorque, 9);
    expect(Math.abs(airControlTorque(5, 1, 0, 0, level, p, out2()).roll)).toBeCloseTo(p.airRollTorque, 9);
  });

  it('can be switched off', () => {
    const off = withParams({ airControl: 0 });
    const t = airControlTorque(1, 1, 1, 0, level, off, out2());
    expect(t.roll).toBe(0);
    expect(t.pitch).toBe(0);
  });

  it('does not push past its lean limit, and brakes a skiff that is still turning toward it', () => {
    const limit = p.airRollLimitDeg * DEG;
    // Well inside the limit: full push.
    expect(airAxisTorque(1, 0, 0, 1000, p.airRollLimitDeg, p)).toBeCloseTo(1000, 9);
    // At the limit and not turning: no push at all.
    expect(airAxisTorque(1, limit, 0, 1000, p.airRollLimitDeg, p)).toBeCloseTo(0, 9);
    expect(airAxisTorque(-1, -limit, 0, 1000, p.airRollLimitDeg, p)).toBeCloseTo(0, 9);
    // At the limit and still turning toward it: a brake against the turning.
    expect(airAxisTorque(1, limit, 0.5, 1000, p.airRollLimitDeg, p)).toBeLessThan(0);
    expect(airAxisTorque(-1, -limit, -0.5, 1000, p.airRollLimitDeg, p)).toBeGreaterThan(0);
    // Already past the limit (turning on two axes at once can drag it over): pushed back, even with no turning.
    expect(airAxisTorque(1, limit + 8 * DEG, 0, 1000, p.airRollLimitDeg, p)).toBeLessThan(0);
    expect(airAxisTorque(-1, -(limit + 8 * DEG), 0, 1000, p.airRollLimitDeg, p)).toBeGreaterThan(0);
    // Pushing the other way from the limit is allowed in full.
    expect(airAxisTorque(-1, limit, 0, 1000, p.airRollLimitDeg, p)).toBeCloseTo(-1000, 9);
    // The push shrinks steadily on the way to the limit.
    let previous = Infinity;
    for (let deg = 0; deg <= p.airRollLimitDeg; deg += 5) {
      const t = airAxisTorque(1, deg * DEG, 0, 1000, p.airRollLimitDeg, p);
      expect(t).toBeLessThanOrEqual(previous + 1e-9);
      previous = t;
    }
  });
});

describe('attitude rates', () => {
  const level = () => ({ forward: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 }, right: { x: 1, y: 0, z: 0 } });

  it('is the spin about the hull axes when the hull is level', () => {
    const { forward, up, right } = level();
    // Spin about the right axis (+X) with the right-hand rule lifts the nose.
    expect(attitudeRates({ x: 0.5, y: 0, z: 0 }, forward, up, right, {}).pitchRate).toBeCloseTo(0.5, 9);
    // Spin about the forward axis (-Z) leans it to the right.
    expect(attitudeRates({ x: 0, y: 0, z: -0.4 }, forward, up, right, {}).rollRate).toBeCloseTo(0.4, 9);
    // Turning about the vertical changes neither.
    const turning = attitudeRates({ x: 0, y: 1, z: 0 }, forward, up, right, {});
    expect(turning.pitchRate).toBeCloseTo(0, 9);
    expect(turning.rollRate).toBeCloseTo(0, 9);
  });

  it('is zero when the skiff is not spinning, and matches a real small step when it is tilted', () => {
    const zero = attitudeRates({ x: 0, y: 0, z: 0 }, ...Object.values(level()), {});
    expect(zero.pitchRate).toBe(0);
    expect(zero.rollRate).toBe(0);
    // Tilt the hull some, spin it about a made-up axis for a tiny moment, and compare with the angles' change.
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.4, 0.5));
    const dirs = (quat) => ({
      forward: new THREE.Vector3(0, 0, -1).applyQuaternion(quat),
      up: new THREE.Vector3(0, 1, 0).applyQuaternion(quat),
      right: new THREE.Vector3(1, 0, 0).applyQuaternion(quat),
    });
    const angles = (d) => ({ pitch: Math.asin(d.forward.y), roll: rollAngle(d.up, d.right) });
    const spin = new THREE.Vector3(0.3, -0.2, 0.5);
    const dt = 1e-5;
    const now = dirs(q);
    const stepped = dirs(new THREE.Quaternion().setFromAxisAngle(spin.clone().normalize(), spin.length() * dt).multiply(q));
    const rates = attitudeRates(spin, now.forward, now.up, now.right, {});
    expect(rates.pitchRate).toBeCloseTo((angles(stepped).pitch - angles(now).pitch) / dt, 3);
    expect(rates.rollRate).toBeCloseTo((angles(stepped).roll - angles(now).roll) / dt, 3);
  });
});

describe('anti-flip', () => {
  it('is zero below the threshold, including in a hard turn', () => {
    for (const deg of [0, 5, 25, 45, 59.9, -25, -59.9]) expect(antiFlipTorque(deg * DEG, p)).toBe(0);
  });

  it('points toward upright above the threshold', () => {
    for (const deg of [61, 75, 90, 120, 170]) {
      expect(antiFlipTorque(deg * DEG, p)).toBeLessThan(0); // leaning right: torque to lean left
      expect(antiFlipTorque(-deg * DEG, p)).toBeGreaterThan(0); // leaning left: torque to lean right
    }
  });

  it('grows smoothly to its full strength and never beyond it', () => {
    let previous = 0;
    for (let deg = 60; deg <= 180; deg += 5) {
      const t = Math.abs(antiFlipTorque(deg * DEG, p));
      expect(t).toBeGreaterThanOrEqual(previous - 1e-9);
      expect(t).toBeLessThanOrEqual(p.antiFlipTorque + 1e-9);
      previous = t;
    }
    expect(previous).toBeCloseTo(p.antiFlipTorque, 6);
  });

  it('can be switched off', () => {
    expect(antiFlipTorque(120 * DEG, withParams({ antiFlip: 0 }))).toBe(0);
  });

  it('measures the lean about the hull forward axis, whatever the nose is doing', () => {
    // Build the hull's up and right vectors from a roll then a pitch.
    const lean = (rollDeg, pitchDeg) => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitchDeg * DEG, 0, 0));
      const forward = new THREE.Vector3(0, 0, -1);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(forward, rollDeg * DEG)); // roll first (about the hull's own forward axis)
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      return rollAngle(up, right) / DEG;
    };
    expect(lean(0, 0)).toBeCloseTo(0, 6);
    expect(lean(90, 0)).toBeCloseTo(90, 6); // right side down
    expect(lean(-40, 0)).toBeCloseTo(-40, 6);
    expect(lean(35, 20)).toBeCloseTo(35, 6); // nose up or down does not change the lean
    expect(Math.abs(lean(180, 0))).toBeCloseTo(180, 6);
  });
});

describe('ground travel', () => {
  const flatNormal = { x: 0, y: 1, z: 0 };
  const rise = Math.tan(20 * DEG); // a slope rising toward +X
  const slopeNormal = (() => {
    const n = new THREE.Vector3(-rise, 1, 0).normalize();
    return { x: n.x, y: n.y, z: n.z };
  })();

  it('is flat on level sand, whatever the direction', () => {
    expect(groundTravel({ x: 10, y: 0, z: 0 }, flatNormal, {}).descent).toBeCloseTo(0, 12);
    expect(groundTravel({ x: 0, y: 0, z: -7 }, flatNormal, {}).descent).toBeCloseTo(0, 12);
  });

  it('ignores movement into the sand (a landing)', () => {
    const t = groundTravel({ x: 3, y: -20, z: 0 }, flatNormal, {});
    expect(t.speed).toBeCloseTo(3, 12);
    expect(t.descent).toBeCloseTo(0, 12);
  });

  it('is positive heading downhill and negative heading uphill', () => {
    const along = (dir) => {
      // A velocity along the slope's surface, up the slope when dir = +1.
      const v = { x: Math.cos(20 * DEG) * dir * 10, y: Math.sin(20 * DEG) * dir * 10, z: 0 };
      return groundTravel(v, slopeNormal, {});
    };
    expect(along(1).descent).toBeCloseTo(-Math.sin(20 * DEG), 9);
    expect(along(-1).descent).toBeCloseTo(Math.sin(20 * DEG), 9);
    expect(along(1).speed).toBeCloseTo(10, 9);
  });

  it('gives zero descent when standing still', () => {
    expect(groundTravel({ x: 0, y: 0, z: 0 }, flatNormal, {}).descent).toBe(0);
  });
});

describe('sand drag', () => {
  const normal = { x: 0, y: 1, z: 0 };
  const weight = def.mass * tuning.world.gravity;

  it('always opposes the motion along the sand', () => {
    for (const load of [100, 5000, weight, 5 * weight]) {
      for (const [vx, vy, vz] of [
        [10, 0, 0],
        [0, 0, -25],
        [-3, 1, 4],
        [0.5, 0, 0.5],
        [0.01, 0, 0],
        [12, 6, -9],
      ]) {
        const f = sandDragForce({ x: vx, y: vy, z: vz }, normal, load, weight, p, vec());
        const along = f.x * vx + f.y * vy + f.z * vz;
        expect(along).toBeLessThan(0); // against the motion
        // ...exactly against it: the force is parallel to the motion along the sand.
        const crossLength = Math.hypot(f.y * vz - f.z * 0, f.z * vx - f.x * vz, f.x * 0 - f.y * vx);
        expect(crossLength).toBeLessThan(1e-6 * (1 + Math.hypot(f.x, f.y, f.z) * Math.hypot(vx, vy, vz)));
        expect(f.y).toBeCloseTo(0, 12); // and along the sand: nothing pushes the skiff into or out of it
      }
    }
  });

  it('opposes the motion on a slope too, and stays along the slope', () => {
    const rise = Math.tan(25 * DEG);
    const n = new THREE.Vector3(-rise, 1, 0).normalize();
    const v = { x: Math.cos(25 * DEG) * 8, y: Math.sin(25 * DEG) * 8, z: 0 };
    const f = sandDragForce(v, n, weight, weight, p, vec());
    expect(f.x * v.x + f.y * v.y + f.z * v.z).toBeLessThan(0);
    expect(f.x * n.x + f.y * n.y + f.z * n.z).toBeCloseTo(0, 9);
  });

  it('grows with how hard the treads press in, up to its cap', () => {
    const v = { x: 0, y: 0, z: -20 };
    const small = Math.abs(sandDragForce(v, normal, 5000, weight, p, vec()).z);
    const medium = Math.abs(sandDragForce(v, normal, weight, weight, p, vec()).z);
    const large = Math.abs(sandDragForce(v, normal, 1.5 * weight, weight, p, vec()).z);
    expect(small).toBeGreaterThan(0);
    expect(medium).toBeGreaterThan(small);
    expect(large).toBeGreaterThan(medium);
    expect(medium).toBeCloseTo(p.sandDragStrength * weight, 6);
    // A landing spike does not make the sand extra sticky: the load that counts is capped.
    const spike = Math.abs(sandDragForce(v, normal, 50 * weight, weight, p, vec()).z);
    expect(spike).toBeCloseTo(p.sandDragStrength * p.sandDragMaxLoad * weight, 6);
  });

  it('is zero without load (in the air) and fades out for a parked skiff', () => {
    const f = sandDragForce({ x: 0, y: 0, z: -20 }, normal, 0, weight, p, vec());
    expect(f).toEqual({ x: 0, y: 0, z: 0 });
    const parked = sandDragForce({ x: 0, y: 0, z: 0 }, normal, weight, weight, p, vec());
    expect(parked).toEqual({ x: 0, y: 0, z: 0 });
    const crawling = Math.abs(sandDragForce({ x: 0, y: 0, z: -0.05 }, normal, weight, weight, p, vec()).z);
    const rolling = Math.abs(sandDragForce({ x: 0, y: 0, z: -20 }, normal, weight, weight, p, vec()).z);
    expect(crawling).toBeLessThan(rolling * 0.1);
  });

  it('can be switched off', () => {
    const f = sandDragForce({ x: 0, y: 0, z: -20 }, normal, weight, weight, withParams({ sandDrag: 0 }), vec());
    expect(f).toEqual({ x: 0, y: 0, z: 0 });
  });
});

describe('downhill grip', () => {
  it('is exactly 1 on the flat and uphill', () => {
    for (const speed of [0, 5, 25]) {
      expect(downhillGripFactor(0, speed, p)).toBe(1);
      expect(downhillGripFactor(-0.1, speed, p)).toBe(1);
      expect(downhillGripFactor(-0.5, speed, p)).toBe(1);
      expect(downhillGripFactor(-1, speed, p)).toBe(1);
    }
  });

  it('is more than 1 going downhill, growing with the slope and with speed, up to its limit', () => {
    const at = (deg, speed) => downhillGripFactor(Math.sin(deg * DEG), speed, p);
    expect(at(8, 20)).toBeGreaterThan(1);
    expect(at(15, 20)).toBeGreaterThan(at(8, 20));
    expect(at(p.downhillFullDeg, 20)).toBeCloseTo(1 + p.downhillGrip, 9);
    expect(at(40, 20)).toBeCloseTo(1 + p.downhillGrip, 9); // never more than that
    expect(at(15, 20)).toBeGreaterThan(at(15, 3));
    expect(at(15, 0)).toBe(1); // nothing changes at a standstill
  });

  it('can be switched off', () => {
    expect(downhillGripFactor(0.5, 20, withParams({ downhillBoost: 0 }))).toBe(1);
  });
});

describe('on/off numbers', () => {
  it('treat 1 as on and 0 as off', () => {
    expect(isOn(1)).toBe(true);
    expect(isOn(3)).toBe(true); // a slider dragged to three times its value
    expect(isOn(0)).toBe(false);
  });

  it('are all on in the default tuning, with sensible starting numbers', () => {
    for (const name of ['airControl', 'antiFlip', 'flipReset', 'sandDrag', 'downhillBoost']) expect(p[name]).toBe(1);
    expect(p.antiFlipStartDeg).toBe(60);
    expect(p.flipResetLift).toBe(1);
  });
});

// ---- applyAssists, with a stand-in body that records what it is asked to do ---------

function fakeCtx({ airTime = 0, grounded = true, steer = 0, throttle = 0, brake = 0, velocity = [0, 0, 0], rollDeg = 0 } = {}) {
  const calls = { torques: [], forces: [], pointForces: [] };
  const body = {
    addTorque: (v) => calls.torques.push({ x: v.x, y: v.y, z: v.z }),
    addForce: (v) => calls.forces.push({ x: v.x, y: v.y, z: v.z }),
    addForceAtPoint: (v, at) => calls.pointForces.push({ force: { x: v.x, y: v.y, z: v.z }, at: { x: at.x, y: at.y, z: at.z } }),
    translation: (o) => Object.assign(o, { x: 0, y: 1, z: 0 }),
  };
  // The hull's own directions after leaning by rollDeg about its forward axis.
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), rollDeg * DEG);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const contacts = [];
  for (let i = 0; i < 12; i++) {
    contacts.push({
      kind: 'tread',
      grounded,
      load: grounded ? (def.mass * tuning.world.gravity) / 12 : 0,
      slipSide: 1,
      slipLong: 0,
      point: new THREE.Vector3(i, 0, 0),
    });
  }
  const state = {
    airTime,
    grounded,
    speed: -velocity[2],
    velocity: new THREE.Vector3(...velocity),
    angularVelocity: new THREE.Vector3(),
    contacts,
  };
  const game = {
    tuning,
    events: createEvents(),
    terrain: { normalAt: (x, z, o) => o.set(0, 1, 0) },
  };
  const ctx = { game, body, state, input: { steer, throttle, brake, handbrake: false }, def, forward, up, right, h: 1 / 60 };
  return { ctx, calls };
}

describe('applyAssists', () => {
  it('adds no torque on the ground when upright, however the player steers', () => {
    const { ctx, calls } = fakeCtx({ airTime: 0, steer: 1, throttle: 1 });
    applyAssists(ctx);
    expect(calls.torques).toEqual([]);
  });

  it('adds a roll torque about the hull forward axis in the air when steering right', () => {
    const { ctx, calls } = fakeCtx({ airTime: 0.5, grounded: false, steer: 1 });
    applyAssists(ctx);
    expect(calls.torques.length).toBe(1);
    const t = calls.torques[0];
    expect(t.z).toBeLessThan(0); // forward is -Z, so a lean to the right is a torque along -Z
    expect(Math.abs(t.x) + Math.abs(t.y)).toBeCloseTo(0, 9);
    expect(-t.z).toBeCloseTo(p.airRollTorque, 6);
  });

  it('adds a pitch torque in the air from the pedals, and none on the ground', () => {
    const air = fakeCtx({ airTime: 0.5, grounded: false, throttle: 1 });
    applyAssists(air.ctx);
    expect(air.calls.torques.length).toBe(1);
    expect(air.calls.torques[0].x).toBeLessThan(0); // nose down is a torque about -X (the hull's right axis is +X)
    const ground = fakeCtx({ airTime: 0, throttle: 1 });
    applyAssists(ground.ctx);
    expect(ground.calls.torques).toEqual([]);
  });

  it('adds a righting torque past 60 degrees of lean, and none at 40', () => {
    const tilted = fakeCtx({ airTime: 0, rollDeg: 80 });
    applyAssists(tilted.ctx);
    expect(tilted.calls.torques.length).toBe(1);
    expect(tilted.calls.torques[0].z).toBeGreaterThan(0); // leaning right: a torque along +Z turns it back left
    const hardTurn = fakeCtx({ airTime: 0, rollDeg: 40 });
    applyAssists(hardTurn.ctx);
    expect(hardTurn.calls.torques).toEqual([]);
  });

  it('adds sand drag against the motion while grounded, and none in the air', () => {
    const rolling = fakeCtx({ velocity: [0, 0, -20] });
    applyAssists(rolling.ctx);
    expect(rolling.calls.forces.length).toBe(1);
    expect(rolling.calls.forces[0].z).toBeGreaterThan(0); // moving toward -Z, pushed toward +Z
    const flying = fakeCtx({ airTime: 0.5, grounded: false, velocity: [0, 0, -20] });
    applyAssists(flying.ctx);
    expect(flying.calls.forces).toEqual([]);
  });

  it('adds no downhill grip on the flat', () => {
    const { ctx, calls } = fakeCtx({ velocity: [0, 0, -20] });
    applyAssists(ctx);
    expect(calls.pointForces).toEqual([]);
  });

  it('does nothing at all with every helper switched off', () => {
    const saved = { ...p };
    try {
      Object.assign(p, { airControl: 0, antiFlip: 0, sandDrag: 0, downhillBoost: 0 });
      const { ctx, calls } = fakeCtx({ airTime: 0.5, grounded: false, steer: 1, throttle: 1, rollDeg: 100, velocity: [0, 0, -20] });
      applyAssists(ctx);
      expect(calls).toEqual({ torques: [], forces: [], pointForces: [] });
    } finally {
      Object.assign(p, saved);
    }
  });
});

// ---- The real vehicle on the real physics engine, no browser -------------------------

let physicsReady = false;
beforeAll(async () => {
  await RAPIER.init();
  physicsReady = true;
});

/** A plain tilted plane that rises toward +X by `degrees`. */
function slopeTerrain(degrees) {
  const rise = Math.tan(degrees * DEG);
  return {
    seed: 0,
    heightAt: (x) => rise * x,
    baseHeightAt: (x) => rise * x,
    normalAt: (x, z, out) => out.set(-rise, 1, 0).normalize(),
    setDeformation() {},
  };
}

function makeSim({ flat = true, terrain: customTerrain } = {}) {
  expect(physicsReady).toBe(true);
  const world = new RAPIER.World({ x: 0, y: -tuning.world.gravity, z: 0 });
  const events = createEvents();
  const terrain = customTerrain ?? createHeightfield(1, tuning.terrain, { flat });
  const input = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  const game = { tuning, physics: { RAPIER, world }, terrain, events, input, scene: new THREE.Scene() };
  const vehicle = createVehicle(game);
  const sim = {
    events,
    state: game.vehicle,
    body: world.bodies.getAll()[0],
    set(values) {
      Object.assign(input, { throttle: 0, brake: 0, steer: 0, handbrake: false }, values);
    },
    run(seconds) {
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) {
        world.timestep = 1 / 60;
        world.step();
        vehicle.fixedUpdate(1 / 60);
      }
    },
    pose() {
      const t = sim.body.translation();
      const r = sim.body.rotation();
      const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      return {
        position: new THREE.Vector3(t.x, t.y, t.z),
        up,
        rollDeg: rollAngle(up, right) / DEG,
        pitchDeg: Math.asin(forward.y) / DEG,
        headingDeg: (Math.atan2(forward.x, -forward.z) / DEG + 360) % 360,
      };
    },
  };
  return sim;
}

/** Run `body` with some assist settings changed, then put them back. */
function withSettings(changes, body) {
  const saved = { ...p };
  Object.assign(p, changes);
  try {
    body();
  } finally {
    Object.assign(p, saved);
  }
}

describe('air control on the real skiff', () => {
  /** Drop the skiff from high up, hold some keys for a second, and report how it turned. */
  function jump(keys, seconds = 1) {
    const sim = makeSim();
    sim.run(1);
    sim.events.emit('vehicle:place', { lift: 40 });
    sim.run(0.2);
    const before = sim.pose();
    sim.set(keys);
    sim.run(seconds);
    const after = sim.pose();
    expect(sim.state.grounded).toBe(false);
    return { roll: after.rollDeg - before.rollDeg, pitch: after.pitchDeg - before.pitchDeg };
  }

  it('does nothing if nobody touches the controls', () => {
    const r = jump({});
    expect(Math.abs(r.roll)).toBeLessThan(0.5);
    expect(Math.abs(r.pitch)).toBeLessThan(0.5);
  });

  it('leans right when D is held and left when A is held, without changing the pitch', () => {
    const right = jump({ steer: 1 });
    const left = jump({ steer: -1 });
    expect(right.roll).toBeGreaterThan(5);
    expect(left.roll).toBeLessThan(-5);
    expect(Math.abs(right.pitch)).toBeLessThan(0.5);
  });

  it('tips the nose down when W is held and up when S is held, without changing the lean', () => {
    const w = jump({ throttle: 1 });
    const s = jump({ brake: 1 });
    expect(w.pitch).toBeLessThan(-5);
    expect(s.pitch).toBeGreaterThan(5);
    expect(Math.abs(w.roll)).toBeLessThan(0.5);
  });

  it('does not spin the skiff over however long a key is held in a long fall', () => {
    for (const keys of [{ steer: 1 }, { steer: -1 }, { throttle: 1 }, { brake: 1 }, { steer: 1, throttle: 1 }, { steer: -1, brake: 1 }]) {
      const sim = makeSim();
      sim.run(1);
      sim.events.emit('vehicle:place', { lift: 80 }); // about 4 s of falling
      sim.set(keys);
      let worst = 0;
      for (let i = 0; i < 30 && !sim.state.grounded; i++) {
        sim.run(0.1);
        const pose = sim.pose();
        worst = Math.max(worst, Math.abs(pose.rollDeg), Math.abs(pose.pitchDeg));
        if (sim.state.airTime > 3.5) break;
      }
      // The limit is soft (two axes at once drag each other a little), but it holds well enough to land on its wheels.
      expect(worst).toBeLessThan(Math.max(p.airRollLimitDeg, p.airPitchLimitDeg) + 20);
    }
  });

  it('is off when switched off', () => {
    withSettings({ airControl: 0 }, () => {
      const r = jump({ steer: 1, throttle: 1 });
      expect(Math.abs(r.roll)).toBeLessThan(0.5);
      expect(Math.abs(r.pitch)).toBeLessThan(0.5);
    });
  });
});

describe('anti-flip on the real skiff', () => {
  /** Tip the skiff over by `rollDeg`, drop it from a little height, and report its lean after 6 s. */
  function tipOver(rollDeg) {
    const sim = makeSim();
    sim.run(1);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), rollDeg * DEG);
    sim.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    sim.body.setTranslation({ x: 0, y: 2, z: 0 }, true);
    sim.run(6);
    return sim.pose();
  }

  it('rights a skiff lying on its side', () => {
    expect(tipOver(90).up.y).toBeGreaterThan(0.99);
    expect(tipOver(-90).up.y).toBeGreaterThan(0.99);
    expect(tipOver(120).up.y).toBeGreaterThan(0.99);
  });

  it('leaves a skiff that is leaned over without it (it only runs past the threshold)', () => {
    withSettings({ antiFlip: 0 }, () => {
      expect(tipOver(90).up.y).toBeLessThan(0.5); // it stays on its side
    });
  });

  it('does not fight a normal hard turn at speed', () => {
    const sim = makeSim();
    sim.run(2);
    sim.set({ throttle: 1 });
    sim.run(8);
    sim.set({ throttle: 1, steer: 1 });
    let worst = 0;
    for (let i = 0; i < 12; i++) {
      sim.run(0.5);
      worst = Math.max(worst, Math.abs(sim.pose().rollDeg));
    }
    expect(worst).toBeLessThan(p.antiFlipStartDeg); // the lean never even reaches the threshold
  });
});

describe('flip reset on the real skiff', () => {
  /** Flip the skiff onto its roof while it was driving, wait a moment, and return the simulation. */
  function flipped() {
    const sim = makeSim();
    sim.run(2);
    sim.set({ throttle: 1, steer: 0.3 });
    sim.run(3);
    sim.set({});
    sim.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); // upside down
    sim.run(0.5);
    expect(sim.pose().up.y).toBeLessThan(-0.5);
    return sim;
  }

  it('stands it upright, facing the way it was heading, with no speed or spin, and still within 2 s', () => {
    const sim = flipped();
    const before = sim.pose();
    sim.events.emit('action:reset');
    const justAfter = sim.pose();
    expect(justAfter.up.y).toBeGreaterThan(0.999);
    const headingChange = Math.abs(((justAfter.headingDeg - before.headingDeg + 540) % 360) - 180);
    expect(headingChange).toBeLessThan(1);
    expect(sim.state.velocity.length()).toBe(0);
    expect(sim.state.angularVelocity.length()).toBe(0);
    sim.run(2);
    expect(sim.pose().up.y).toBeGreaterThan(0.99);
    expect(sim.state.velocity.length()).toBeLessThan(0.1);
    expect(sim.state.angularVelocity.length()).toBeLessThan(0.1);
  });

  it('lifts it by flipResetLift metres compared with a plain placement', () => {
    const lifted = flipped();
    lifted.events.emit('action:reset');
    const plain = flipped();
    plain.events.emit('vehicle:place', {}); // what the vehicle's own reset does: no lift
    expect(lifted.pose().position.y - plain.pose().position.y).toBeCloseTo(p.flipResetLift, 6);
    withSettings({ flipResetLift: 2.5 }, () => {
      const higher = flipped();
      higher.events.emit('action:reset');
      expect(higher.pose().position.y - plain.pose().position.y).toBeCloseTo(2.5, 6);
    });
  });

  it('works every time, also when pressed twice in a row or on a skiff that is not flipped', () => {
    const sim = flipped();
    sim.events.emit('action:reset');
    sim.events.emit('action:reset');
    sim.run(2);
    expect(sim.pose().up.y).toBeGreaterThan(0.99);
    sim.set({ throttle: 1 });
    sim.run(3);
    sim.events.emit('action:reset');
    sim.set({}); // (a driver who keeps the throttle down would simply drive away again)
    expect(sim.state.velocity.length()).toBe(0);
    sim.run(2);
    expect(sim.pose().up.y).toBeGreaterThan(0.99);
    expect(sim.state.velocity.length()).toBeLessThan(0.1);
  });

  it('falls back to the plain reset when switched off', () => {
    const lifted = flipped();
    lifted.events.emit('action:reset');
    withSettings({ flipReset: 0 }, () => {
      const plain = flipped();
      plain.events.emit('action:reset');
      expect(lifted.pose().position.y - plain.pose().position.y).toBeCloseTo(p.flipResetLift, 6);
      expect(plain.pose().up.y).toBeGreaterThan(0.999); // still upright: the vehicle's own reset ran
    });
  });
});

describe('sand drag and downhill grip on the real skiff', () => {
  /** Speed after throttling for `seconds` from a standstill, facing +X, on a slope rising toward +X (or flat sand). */
  function climb(degrees, seconds = 8) {
    const sim = degrees === 0 ? makeSim() : makeSim({ terrain: slopeTerrain(degrees) });
    sim.events.emit('vehicle:place', { x: 0, z: 0, yawDeg: 90 });
    sim.run(1);
    sim.set({ throttle: 1 });
    sim.run(seconds);
    return sim.state.speed;
  }

  it('makes the same throttle slower on a 20 degree slope than on the flat', () => {
    const flat = climb(0);
    const slope = climb(20);
    expect(slope).toBeLessThan(flat * 0.6);
    expect(slope).toBeGreaterThan(2); // but it still climbs
  });

  it('takes some speed away from a climb, and a little from the flat top speed (about 1 m/s)', () => {
    const withDrag = climb(20);
    const flatWith = climb(0, 15);
    let withoutDrag = 0;
    let flatWithout = 0;
    withSettings({ sandDrag: 0 }, () => {
      withoutDrag = climb(20);
      flatWithout = climb(0, 15);
    });
    expect(withoutDrag).toBeGreaterThan(withDrag + 0.2);
    expect(flatWithout).toBeGreaterThan(flatWith);
    expect(flatWithout - flatWith).toBeLessThan(2.5);
    expect(flatWith).toBeGreaterThan(21); // the 90 km/h target still holds
  });

  it('does not push a parked skiff around', () => {
    const sim = makeSim();
    sim.run(4);
    expect(sim.state.velocity.length()).toBeLessThan(0.05);
  });

  it('holds the tail down a slope more firmly: less sideways sliding when turning while rolling downhill', () => {
    function slide() {
      const sim = makeSim({ terrain: slopeTerrain(20) });
      sim.events.emit('vehicle:place', { x: 0, z: 0, yawDeg: 270, speed: 12 }); // facing downhill (-X)
      sim.run(0.5);
      sim.set({ steer: 1 });
      let total = 0;
      let count = 0;
      for (let i = 0; i < 180; i++) {
        sim.run(1 / 60);
        const treads = sim.state.contacts.filter((c) => c.kind === 'tread' && c.grounded);
        if (treads.length) {
          total += Math.max(...treads.map((c) => Math.abs(c.slipSide)));
          count++;
        }
      }
      expect(Number.isFinite(sim.pose().position.x)).toBe(true);
      return total / count;
    }
    const boosted = slide();
    let plain = 0;
    withSettings({ downhillBoost: 0 }, () => {
      plain = slide();
    });
    expect(boosted).toBeLessThan(plain);
  });

  it('does not change anything on the flat', () => {
    function drive() {
      const sim = makeSim();
      sim.run(1);
      sim.set({ throttle: 1, steer: 0.4 });
      sim.run(6);
      return sim.pose().position;
    }
    const withBoost = drive();
    let without;
    withSettings({ downhillBoost: 0 }, () => {
      without = drive();
    });
    expect(withBoost.distanceTo(without)).toBeLessThan(1e-9);
  });
});
