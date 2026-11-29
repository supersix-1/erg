import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import { createEvents } from '../../src/core/events.js';
import { createHeightfield } from '../../src/terrain/heightfield.js';
import { tuning } from '../../src/tuning.js';
import { buildContactLayout, buildHullCorners, springLength } from '../../src/vehicle/contacts.js';
import { createVehicle } from '../../src/vehicle/vehicle.js';

const def = tuning.vehicles.skiff;

describe('contact layout', () => {
  const layout = buildContactLayout(def);

  it('has the specified counts: 6 per tread and 2 per ski', () => {
    const count = (kind, side) => layout.filter((c) => c.kind === kind && c.side === side).length;
    expect(count('tread', 'L')).toBe(6);
    expect(count('tread', 'R')).toBe(6);
    expect(count('ski', 'L')).toBe(2);
    expect(count('ski', 'R')).toBe(2);
    expect(layout.length).toBe(16);
    // More hidden contacts than the 4 visible road wheels per side.
    expect(count('tread', 'L')).toBeGreaterThan(4);
  });

  it('is symmetric left to right', () => {
    for (const c of layout.filter((c) => c.side === 'L')) {
      const twin = layout.find((o) => o.side === 'R' && o.kind === c.kind && o.index === c.index);
      expect(twin).toBeDefined();
      expect(twin.x).toBeCloseTo(-c.x, 12);
      expect(twin.y).toBeCloseTo(c.y, 12);
      expect(twin.z).toBeCloseTo(c.z, 12);
    }
  });

  it('puts left contacts on -X and right contacts on +X (+X is the vehicle right)', () => {
    for (const c of layout) expect(Math.sign(c.x)).toBe(c.side === 'L' ? -1 : 1);
  });

  it('numbers contacts from the front (index 0 is the most forward, forward being -Z)', () => {
    for (const kind of ['tread', 'ski']) {
      const row = layout.filter((c) => c.kind === kind && c.side === 'L');
      for (let i = 1; i < row.length; i++) {
        expect(row[i].index).toBe(i);
        expect(row[i].z).toBeGreaterThan(row[i - 1].z);
      }
    }
  });

  it('spaces tread contacts evenly, with the treads behind the skis', () => {
    const row = layout.filter((c) => c.kind === 'tread' && c.side === 'L');
    const gap = row[1].z - row[0].z;
    for (let i = 2; i < row.length; i++) expect(row[i].z - row[i - 1].z).toBeCloseTo(gap, 9);
    expect(Math.min(...row.map((c) => c.z))).toBeGreaterThan(Math.max(...layout.filter((c) => c.kind === 'ski').map((c) => c.z)));
  });

  it('mounts every contact on the hull underside; treads under the hull, skis out front on their arms', () => {
    for (const c of layout) expect(c.y).toBeCloseTo(-def.size.height / 2, 12);
    for (const c of layout.filter((c) => c.kind === 'tread')) expect(Math.abs(c.z)).toBeLessThanOrEqual(def.size.length / 2);
    for (const c of layout.filter((c) => c.kind === 'ski')) expect(c.z).toBeLessThan(0); // toward the front
  });

  it('has 8 hull corners, symmetric about the centre', () => {
    const corners = buildHullCorners(def);
    expect(corners.length).toBe(8);
    for (const c of corners) {
      expect(corners.some((o) => Math.abs(o.x + c.x) < 1e-9 && Math.abs(o.y + c.y) < 1e-9 && Math.abs(o.z + c.z) < 1e-9)).toBe(true);
    }
  });
});

describe('spring geometry', () => {
  it('is just the height above the sand when everything is level', () => {
    expect(springLength(0.6, 1, 1)).toBeCloseTo(0.6, 12);
  });
  it('is longer along a tilted spring over level sand, shorter for a tilted ground under a matching hull', () => {
    expect(springLength(0.6, 1, Math.cos(0.5))).toBeGreaterThan(0.6);
    expect(springLength(0.6, Math.cos(0.5), 1)).toBeLessThan(0.6);
  });
  it('does not blow up when the hull is on its side or upside down', () => {
    expect(Number.isFinite(springLength(0.6, 1, 0))).toBe(true);
    expect(Number.isFinite(springLength(0.6, 1, -1))).toBe(true);
    expect(springLength(0.6, 1, -1)).toBeGreaterThan(def.tread.travel); // far away: no contact
  });
});

// ---- Whole-vehicle tests: the real vehicle code and the real Rapier physics, no browser ----

let sharedWorldReady = false;
beforeAll(async () => {
  await RAPIER.init();
  sharedWorldReady = true;
});

/** Build the real vehicle on level or dune sand, with a keyboard-free input object we steer ourselves. */
function makeSim({ flat, seed = 1, terrain: customTerrain }) {
  expect(sharedWorldReady).toBe(true);
  const world = new RAPIER.World({ x: 0, y: -tuning.world.gravity, z: 0 });
  const events = createEvents();
  const terrain = customTerrain ?? createHeightfield(seed, tuning.terrain, { flat });
  const input = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  const game = { tuning, physics: { RAPIER, world }, terrain, events, input, scene: new THREE.Scene() };
  const vehicle = createVehicle(game);
  const h = 1 / 60;
  const landings = [];
  events.on('vehicle:landing', (e) => landings.push(e));
  const sim = {
    game,
    input,
    events,
    landings,
    state: game.vehicle,
    body: world.bodies.getAll()[0],
    set(values) {
      Object.assign(input, { throttle: 0, brake: 0, steer: 0, handbrake: false }, values);
    },
    step() {
      world.timestep = h;
      world.step(); // Rapier first, then the vehicle, as in src/systems.js
      vehicle.fixedUpdate(h);
    },
    run(seconds) {
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) sim.step();
    },
    /** The hull's real (unsmoothed) pose. */
    pose() {
      const t = sim.body.translation();
      const r = sim.body.rotation();
      const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      return {
        position: new THREE.Vector3(t.x, t.y, t.z),
        up: new THREE.Vector3(0, 1, 0).applyQuaternion(q),
        forward,
        headingDeg: (Math.atan2(forward.x, -forward.z) * 180) / Math.PI,
      };
    },
  };
  return sim;
}

const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

describe('skiff driving on level sand', () => {
  it('has the mass, and is the only thing the physics engine moves', () => {
    const sim = makeSim({ flat: true });
    sim.run(0.1);
    expect(sim.body.mass()).toBeCloseTo(def.mass, 3);
    expect(sim.body.isDynamic()).toBe(true);
  });

  it('sits still and level after settling', () => {
    const sim = makeSim({ flat: true });
    sim.run(3);
    const v = sim.state.velocity.length();
    expect(v).toBeLessThan(0.05);
    expect(sim.pose().up.y).toBeGreaterThan(0.999);
    expect(sim.state.grounded).toBe(true);
    expect(sim.state.contacts.every((c) => c.grounded)).toBe(true);
    // Level: the nose is not noticeably higher than the tail.
    expect(Math.abs(sim.pose().forward.y)).toBeLessThan(0.02);
    // Weight is carried by the springs: loads add up to the vehicle's weight.
    const total = sim.state.contacts.reduce((a, c) => a + c.load, 0);
    expect(total).toBeGreaterThan(def.mass * tuning.world.gravity * 0.97);
    expect(total).toBeLessThan(def.mass * tuning.world.gravity * 1.03);
  });

  it('carries most of the weight on the treads and a little on the skis', () => {
    const sim = makeSim({ flat: true });
    sim.run(3);
    const load = (kind) => sim.state.contacts.filter((c) => c.kind === kind).reduce((a, c) => a + c.load, 0);
    expect(load('tread')).toBeGreaterThan(load('ski') * 2);
    expect(load('ski')).toBeGreaterThan(0);
  });

  it('reaches roughly 90 km/h holding throttle for 15 s', () => {
    const sim = makeSim({ flat: true });
    sim.run(3);
    sim.set({ throttle: 1 });
    sim.run(15);
    expect(sim.state.speed).toBeGreaterThan(21);
    expect(sim.state.speed).toBeLessThan(29);
  });

  it('forward is -Z', () => {
    const sim = makeSim({ flat: true });
    sim.run(3);
    const z0 = sim.pose().position.z;
    sim.set({ throttle: 1 });
    sim.run(3);
    expect(sim.pose().position.z).toBeLessThan(z0 - 5);
    expect(Math.abs(sim.pose().position.x)).toBeLessThan(0.5);
  });

  it('turns right with W + D', () => {
    const sim = makeSim({ flat: true });
    sim.run(3);
    const h0 = sim.pose().headingDeg;
    sim.set({ throttle: 1, steer: 1 });
    sim.run(5);
    expect(wrapDeg(sim.pose().headingDeg - h0)).toBeGreaterThan(45);
    expect(sim.pose().up.y).toBeGreaterThan(0.95);
  });

  it('turns left with W + A', () => {
    const sim = makeSim({ flat: true });
    sim.run(3);
    const h0 = sim.pose().headingDeg;
    sim.set({ throttle: 1, steer: -1 });
    sim.run(5);
    expect(wrapDeg(sim.pose().headingDeg - h0)).toBeLessThan(-45);
  });

  it('brakes to a stop from full speed', () => {
    const sim = makeSim({ flat: true });
    sim.run(3);
    sim.set({ throttle: 1 });
    sim.run(15);
    sim.set({ brake: 1 });
    let t = 0;
    while (sim.state.speed > 0.3 && t < 10) {
      sim.run(0.1);
      t += 0.1;
    }
    expect(t).toBeLessThan(8);
    sim.set({});
    sim.run(2);
    expect(Math.abs(sim.state.speed)).toBeLessThan(0.5);
  });

  it('squats under power, dips under braking and leans in a turn', () => {
    const sim = makeSim({ flat: true });
    sim.run(3);
    sim.set({ throttle: 1 });
    sim.run(1);
    expect(sim.pose().forward.y).toBeGreaterThan(0.01); // nose up
    sim.run(8);
    sim.set({ brake: 1 });
    sim.run(1);
    expect(sim.pose().forward.y).toBeLessThan(-0.01); // nose down
    sim.set({ throttle: 1, steer: 1 });
    sim.run(4);
    const right = new THREE.Vector3(1, 0, 0);
    const r = sim.body.rotation();
    right.applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
    expect(Math.abs(right.y)).toBeGreaterThan(0.01); // leaning
  });

  it('slides the tail when the handbrake locks the treads in a turn', () => {
    const sim = makeSim({ flat: true });
    sim.run(3);
    sim.set({ throttle: 1 });
    sim.run(6);
    sim.set({ steer: 1, handbrake: true });
    sim.run(0.7);
    const treads = sim.state.contacts.filter((c) => c.kind === 'tread');
    expect(Math.max(...treads.map((c) => Math.abs(c.slipSide)))).toBeGreaterThan(2);
  });

  it('reset puts it upright just above the sand, at rest, where it is', () => {
    const sim = makeSim({ flat: true });
    sim.run(2);
    sim.set({ throttle: 1, steer: 1 });
    sim.run(4);
    const before = sim.pose().position.clone();
    sim.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true); // flip it onto its roof
    sim.run(1);
    expect(sim.pose().up.y).toBeLessThan(0);
    sim.set({});
    sim.events.emit('action:reset');
    const p = sim.pose();
    expect(p.up.y).toBeGreaterThan(0.999);
    expect(Math.hypot(p.position.x - before.x, p.position.z - before.z)).toBeLessThan(15); // about where it was
    expect(sim.state.velocity.length()).toBe(0);
    expect(p.position.y).toBeGreaterThan(0.5);
    expect(p.position.y).toBeLessThan(2.5);
    sim.run(3);
    expect(sim.pose().up.y).toBeGreaterThan(0.99);
  });

  it('rests on its roof without sinking into the sand', () => {
    const sim = makeSim({ flat: true });
    sim.run(2);
    sim.body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true);
    sim.body.setTranslation({ x: 0, y: 2, z: 0 }, true);
    sim.run(4);
    expect(sim.pose().position.y).toBeGreaterThan(0.3);
    expect(sim.state.grounded).toBe(false); // treads are not touching: it is lying on the hull
    expect(sim.state.velocity.length()).toBeLessThan(0.1);
  });

  it('announces a landing after airtime, with the downward speed', () => {
    const sim = makeSim({ flat: true });
    sim.run(2);
    expect(sim.landings.length).toBe(0); // starting up is not a landing
    sim.events.emit('vehicle:place', { lift: 3 }); // drop from 3 m
    sim.run(2);
    expect(sim.landings.length).toBe(1);
    expect(sim.landings[0].impactSpeed).toBeGreaterThan(5);
    expect(sim.landings[0].impactSpeed).toBeLessThan(9);
    expect(sim.landings[0].position).toBeDefined();
  });

  it('does not announce a landing for tiny hops', () => {
    const sim = makeSim({ flat: true });
    sim.run(2);
    sim.events.emit('vehicle:place', { lift: 0.1 });
    sim.run(2);
    expect(sim.landings.length).toBe(0);
  });

  it('fills in every field of the vehicle state', () => {
    const sim = makeSim({ flat: true });
    sim.run(2);
    const s = sim.state;
    expect(s.contacts.length).toBe(16);
    for (const c of s.contacts) {
      expect(['tread', 'ski']).toContain(c.kind);
      expect(['L', 'R']).toContain(c.side);
      expect(Number.isInteger(c.index)).toBe(true);
      expect(c.point.toArray().every(Number.isFinite)).toBe(true);
      expect(typeof c.grounded).toBe('boolean');
      expect(c.compression).toBeGreaterThanOrEqual(0);
      expect(c.compression).toBeLessThanOrEqual(1);
      expect(c.load).toBeGreaterThan(0);
      expect(Number.isFinite(c.slipSide)).toBe(true);
      expect(Number.isFinite(c.slipLong)).toBe(true);
      expect(c.point.y).toBeCloseTo(0, 9); // the sand under the contact is level here
    }
    expect(s.velocity).toBeInstanceOf(THREE.Vector3);
    expect(s.angularVelocity).toBeInstanceOf(THREE.Vector3);
    expect(s.airTime).toBe(0);
  });
});

/** A fixed 'drive around like a person would' script, the same one the browser scenario plays. */
const MIXED_SCRIPT = [
  [4, { throttle: 1 }],
  [3, { throttle: 1, steer: 1 }],
  [3, { throttle: 1, steer: -1 }],
  [2, { brake: 1 }],
  [5, { throttle: 1 }],
  [2, { throttle: 1, steer: 0.5, handbrake: true }],
  [6, { throttle: 1, steer: -0.6 }],
  [3, { brake: 1, steer: 1 }],
  [6, { throttle: 1 }],
  [4, { throttle: 1, steer: 1 }],
  [5, { throttle: 1, steer: -1 }],
  [3, {}],
  [8, { throttle: 1 }],
  [6, { throttle: 0.6, steer: 0.3 }],
];

function playScript(sim, repeats) {
  const samples = { clearance: Infinity, upright: 0, count: 0, finite: true };
  for (let rep = 0; rep < repeats; rep++) {
    for (const [seconds, values] of MIXED_SCRIPT) {
      sim.set(values);
      const ticks = Math.round(seconds * 60);
      for (let i = 0; i < ticks; i++) {
        sim.step();
        if (i % 10 === 0) {
          const p = sim.pose();
          const ground = sim.game.terrain.heightAt(p.position.x, p.position.z);
          if (![p.position.x, p.position.y, p.position.z, sim.state.speed, sim.state.angularVelocity.length()].every(Number.isFinite)) samples.finite = false;
          samples.clearance = Math.min(samples.clearance, p.position.y - ground);
          if (p.up.y > 0) samples.upright++;
          samples.count++;
        }
      }
    }
  }
  return samples;
}

describe('skiff driving on dunes', () => {
  it('survives a minute of mixed driving: no bad numbers, never in the sand, right way up', () => {
    const sim = makeSim({ flat: false });
    const s = playScript(sim, 1);
    expect(s.finite).toBe(true);
    expect(s.clearance).toBeGreaterThan(-0.3);
    expect(s.upright / s.count).toBeGreaterThan(0.9);
  });

  it('does the same thing every time (same inputs, same end position)', () => {
    const a = makeSim({ flat: false });
    const b = makeSim({ flat: false });
    playScript(a, 1);
    playScript(b, 1);
    const pa = a.pose().position;
    const pb = b.pose().position;
    expect(pa.distanceTo(pb)).toBeLessThan(0.001);
  });

  it('copes with other deserts too', () => {
    for (const seed of [2, 3]) {
      const sim = makeSim({ flat: false, seed });
      const s = playScript(sim, 1);
      expect(s.finite).toBe(true);
      expect(s.clearance).toBeGreaterThan(-0.3);
      expect(s.upright / s.count).toBeGreaterThan(0.9);
    }
  });

  it('holds still when parked on a gentle dune slope', () => {
    const sim = makeSim({ flat: false });
    sim.run(4);
    expect(sim.state.velocity.length()).toBeLessThan(0.1);
  });
});

/** A plain tilted plane that rises toward +X by `degrees`. Does not depend on the dune shapes. */
function slopeTerrain(degrees) {
  const rise = Math.tan((degrees * Math.PI) / 180);
  return {
    seed: 0,
    heightAt: (x) => rise * x,
    baseHeightAt: (x) => rise * x,
    normalAt: (x, z, out) => out.set(-rise, 1, 0).normalize(),
    setDeformation() {},
  };
}

describe('skiff on a slope', () => {
  it('stays (nearly) put when parked on a 12 degree slope, facing uphill, downhill or across it', () => {
    for (const yawDeg of [90, 270, 0]) {
      const sim = makeSim({ terrain: slopeTerrain(12) });
      sim.events.emit('vehicle:place', { x: 0, z: 0, yawDeg });
      sim.run(2);
      const p0 = sim.pose().position.clone();
      sim.run(6);
      // Sand gives a little: across the slope it may creep a few centimetres per second, but it does not run away.
      expect(sim.pose().position.distanceTo(p0)).toBeLessThan(0.6);
      expect(sim.state.velocity.length()).toBeLessThan(0.15);
    }
  });

  it('holds on a slope with the handbrake', () => {
    const sim = makeSim({ terrain: slopeTerrain(18) });
    sim.events.emit('vehicle:place', { x: 0, z: 0, yawDeg: 270 });
    sim.set({ handbrake: true });
    sim.run(2);
    const p0 = sim.pose().position.clone();
    sim.run(5);
    expect(sim.pose().position.distanceTo(p0)).toBeLessThan(0.7);
  });

  it('drives up a 15 degree slope, and the hull follows the slope', () => {
    const sim = makeSim({ terrain: slopeTerrain(15) });
    sim.events.emit('vehicle:place', { x: -60, z: 0, yawDeg: 90 }); // facing uphill (+X)
    sim.run(2);
    sim.set({ throttle: 1 });
    sim.run(8);
    expect(sim.state.speed).toBeGreaterThan(5);
    expect(sim.pose().position.x).toBeGreaterThan(-30);
    // The nose points up the slope by roughly the slope angle.
    expect(sim.pose().forward.y).toBeGreaterThan(Math.sin((10 * Math.PI) / 180));
    expect(sim.state.grounded).toBe(true);
  });

  it('is slower up a slope than on the flat with the same throttle', () => {
    const flat = makeSim({ flat: true });
    flat.events.emit('vehicle:place', { x: 0, z: 0, yawDeg: 90 });
    flat.set({ throttle: 1 });
    flat.run(8);
    const hill = makeSim({ terrain: slopeTerrain(15) });
    hill.events.emit('vehicle:place', { x: 0, z: 0, yawDeg: 90 });
    hill.set({ throttle: 1 });
    hill.run(8);
    expect(hill.state.speed).toBeLessThan(flat.state.speed);
  });
});

describe('debug-panel sliders', () => {
  // The panel can drag any number to zero (or to three times its value). The vehicle may drive
  // oddly then, but it must never produce a value that is not a number.
  function leaves(object, path = []) {
    return Object.entries(object).flatMap(([key, value]) => (typeof value === 'object' ? leaves(value, [...path, key]) : [[...path, key]]));
  }

  const setPath = (path, value) => {
    let o = def;
    for (const key of path.slice(0, -1)) o = o[key];
    o[path[path.length - 1]] = value;
  };
  const getPath = (path) => path.reduce((o, key) => o[key], def);

  for (const factor of [0, 3]) {
    it(`never makes a bad number when any single setting is ${factor === 0 ? 'zero' : 'tripled'}`, () => {
      const problems = [];
      for (const path of leaves(def)) {
        const original = getPath(path);
        try {
          setPath(path, original * factor);
          const sim = makeSim({ flat: false });
          sim.set({ throttle: 1, steer: 0.5 });
          sim.run(1.5);
          sim.set({ brake: 1, handbrake: true });
          sim.run(1);
          const t = sim.body.translation();
          const bad = ![t.x, t.y, t.z, sim.state.speed, ...sim.state.contacts.map((c) => c.load + c.slipSide + c.slipLong)].every(Number.isFinite);
          if (bad) problems.push(path.join('.'));
        } finally {
          setPath(path, original);
        }
      }
      expect(problems).toEqual([]);
    });
  }
});
