import { describe, expect, it } from 'vitest';
import { createCameraRig } from '../../src/camera/cameraRig.js';
import { createChaseCamState, stepChaseCam, wrapAngle, yawOf } from '../../src/camera/chaseCam.js';
import { createEvents } from '../../src/core/events.js';
import { tuning } from '../../src/tuning.js';

const T = tuning.camera;
const RIDE = 0.9; // hull centre height above the sand, like the skiff
const flat = () => 0;

/** A vehicle standing at (x, z) on the ground given by heightAt, facing `heading`. */
function parked(heightAt, { x = 0, z = 0, heading = 0 } = {}) {
  return {
    position: { x, y: heightAt(x, z) + RIDE, z },
    heading,
    velocity: { x: 0, y: 0, z: 0 },
    speed: 0,
    airTime: 0,
  };
}

/** Where a vehicle driving at `speed` along `heading` is, and how it is moving. Heading 0 faces -Z. */
function moving(base, heading, speed) {
  return {
    ...base,
    heading,
    velocity: { x: -Math.sin(heading) * speed, y: 0, z: -Math.cos(heading) * speed },
    speed,
  };
}

/** Run the camera for `seconds` at `fps` against a target that does not move. */
function settle(cam, target, seconds, heightAt = flat, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) stepChaseCam(cam, target, T, 1 / fps, heightAt);
  return cam;
}

const dist3 = (cam, target) =>
  Math.hypot(cam.position.x - target.position.x, cam.position.y - target.position.y, cam.position.z - target.position.z);

describe('angle helpers', () => {
  it('wrapAngle keeps angles in -PI..PI the short way round', () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(0.5)).toBeCloseTo(0.5);
    expect(wrapAngle(Math.PI * 2 + 0.25)).toBeCloseTo(0.25);
    expect(wrapAngle(-Math.PI * 2 - 0.25)).toBeCloseTo(-0.25);
    expect(Math.abs(wrapAngle(Math.PI * 3))).toBeCloseTo(Math.PI);
  });

  it('yawOf: -Z is heading 0 and turning right (+X) makes the heading negative', () => {
    expect(yawOf(0, -1)).toBeCloseTo(0);
    expect(yawOf(1, 0)).toBeCloseTo(-Math.PI / 2);
    expect(yawOf(-1, 0)).toBeCloseTo(Math.PI / 2);
  });
});

describe('chase camera: frame rate', () => {
  // A vehicle driving straight, turning for a second, then driving straight again. The path is
  // worked out exactly for any time, so the 30 fps and 120 fps runs see the same vehicle.
  const speed = 20;
  const turnStart = 2.5;
  const turnTime = 1;
  const turnRate = 0.9; // radians per second
  const slope = 0.02; // the sand rises gently toward +Z
  const heightAt = (x, z) => slope * z;

  function vehicleAt(time) {
    let x = 0;
    let z = 0;
    let heading = 0;
    const straight = Math.min(time, turnStart);
    z -= speed * straight;
    if (time > turnStart) {
      const turned = Math.min(time - turnStart, turnTime);
      heading = turnRate * turned;
      // Integral of the forward direction (-sin, -cos) while the heading grows steadily.
      x += (speed / turnRate) * (Math.cos(heading) - 1);
      z -= (speed / turnRate) * Math.sin(heading);
      const after = time - turnStart - turned;
      x -= speed * Math.sin(heading) * after;
      z -= speed * Math.cos(heading) * after;
    }
    return {
      position: { x, y: heightAt(x, z) + RIDE, z },
      heading,
      velocity: { x: -Math.sin(heading) * speed, y: -slope * speed * Math.cos(heading), z: -Math.cos(heading) * speed },
      speed,
      airTime: 0,
    };
  }

  function run(fps, seconds) {
    const cam = createChaseCamState();
    const steps = Math.round(seconds * fps);
    for (let i = 1; i <= steps; i++) stepChaseCam(cam, vehicleAt(i / fps), T, 1 / fps, heightAt);
    return cam;
  }

  it('ends up in the same place at 30 and 120 fps (within 2 cm after 5 s)', () => {
    const slow = run(30, 5);
    const fast = run(120, 5);
    const gap = Math.hypot(
      slow.position.x - fast.position.x,
      slow.position.y - fast.position.y,
      slow.position.z - fast.position.z,
    );
    expect(gap).toBeLessThan(0.02);
    expect(Math.abs(slow.fov - fast.fov)).toBeLessThan(0.02);
    expect(Math.abs(slow.heading - fast.heading)).toBeLessThan(0.002);
  });

  it('also matches at 60 and 144 fps', () => {
    const a = run(60, 5);
    const b = run(144, 5);
    expect(Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y, a.position.z - b.position.z)).toBeLessThan(
      0.02,
    );
  });

  it('a stopped vehicle settles identically at any frame rate', () => {
    const target = parked(flat, { heading: 0.4 });
    const a = createChaseCamState();
    const b = createChaseCamState();
    stepChaseCam(a, target, T, 1 / 30, flat);
    stepChaseCam(b, target, T, 1 / 120, flat);
    target.heading = 1.4; // swing round, then compare mid-way through the swing
    for (let i = 0; i < 15; i++) stepChaseCam(a, target, T, 1 / 30, flat);
    for (let i = 0; i < 60; i++) stepChaseCam(b, target, T, 1 / 120, flat);
    expect(a.heading).toBeCloseTo(b.heading, 6);
    expect(a.position.x).toBeCloseTo(b.position.x, 6);
  });

  it('does nothing and makes no NaN when no time passes (paused)', () => {
    const cam = createChaseCamState();
    const target = moving(parked(flat), 0, 10);
    stepChaseCam(cam, target, T, 1 / 60, flat);
    const before = JSON.stringify(cam);
    stepChaseCam(cam, target, T, 0, flat);
    expect(JSON.stringify(cam)).toBe(before);
  });
});

describe('chase camera: never inside the sand', () => {
  // Rolling hills a lot like dunes: 7 m high, a crest roughly every 60 m.
  const hills = (x, z) => 8 + 7 * Math.sin(x / 9.5) * Math.cos(z / 9.5);

  it('stays at least minClearance above the sand over a long drive across hills', () => {
    const cam = createChaseCamState();
    let worst = Infinity;
    for (let i = 0; i < 60 * 40; i++) {
      const time = i / 60;
      // Zig-zag across the hills at 25 m/s, so the camera sees crests from every angle.
      const heading = 0.9 * Math.sin(time * 0.7);
      const x = 25 * time * -Math.sin(heading) * 0.3 + 30 * Math.sin(time * 0.5);
      const z = -25 * time;
      const target = moving(parked(hills, { x, z, heading }), heading, 25);
      stepChaseCam(cam, target, T, 1 / 60, hills);
      worst = Math.min(worst, cam.position.y - hills(cam.position.x, cam.position.z));
    }
    expect(worst).toBeGreaterThanOrEqual(T.minClearance - 1e-9);
  });

  it('stays above sand that is much higher under the camera than under the vehicle', () => {
    // A plateau 6 m up behind the vehicle (the camera's side), with the vehicle down on the low sand.
    const plateau = (x, z) => (z > 4 ? 6 : 0);
    const cam = createChaseCamState();
    const target = parked(plateau, { z: 0 });
    for (let i = 0; i < 120; i++) {
      stepChaseCam(cam, target, T, 1 / 60, plateau);
      expect(cam.position.y).toBeGreaterThanOrEqual(plateau(cam.position.x, cam.position.z) + T.minClearance - 1e-9);
    }
  });

  it('raises itself so a dune crest does not hide the vehicle', () => {
    // A 5 m high ridge between the camera (behind, at +Z) and the vehicle parked just past it.
    const ridge = (x, z) => 5 * Math.exp(-(((z - 4.7) / 2.5) ** 2));
    const target = parked(ridge, { z: 0 });
    const flatCam = settle(createChaseCamState(), target, 3, flat);
    const cam = settle(createChaseCamState(), target, 3, ridge);
    expect(cam.position.y).toBeGreaterThan(flatCam.position.y + 1); // it really did have to climb
    // Walk along the line from the camera to the top of the vehicle: it must stay above the sand.
    const topY = target.position.y + T.sightHeight;
    for (let i = 0; i <= 100; i++) {
      const s = i / 100;
      const x = cam.position.x + (target.position.x - cam.position.x) * s;
      const z = cam.position.z + (target.position.z - cam.position.z) * s;
      const y = cam.position.y + (topY - cam.position.y) * s;
      if (s < 0.97) expect(y).toBeGreaterThan(ridge(x, z));
    }
  });

  it('sinks back down gently once the crest is behind it', () => {
    const ridge = (x, z) => 5 * Math.exp(-(((z - 4.7) / 2.5) ** 2));
    const target = parked(ridge, { z: 0 });
    const cam = settle(createChaseCamState(), target, 3, ridge);
    const raised = cam.position.y;
    stepChaseCam(cam, target, T, 1 / 60, flat); // the ridge vanishes
    expect(cam.position.y).toBeLessThan(raised); // it starts to come down...
    expect(cam.position.y).toBeGreaterThan(raised - 0.5); // ...but does not drop in one frame
    settle(cam, target, 6, flat);
    expect(cam.position.y).toBeCloseTo(target.position.y + T.height, 1);
  });
});

describe('chase camera: speed', () => {
  it('sits further back and sees a wider picture at top speed than at rest', () => {
    const rest = settle(createChaseCamState(), parked(flat), 6);
    const fast = settle(createChaseCamState(), moving(parked(flat), 0, T.speedFull), 6);
    expect(dist3(fast, moving(parked(flat), 0, 0))).toBeGreaterThan(dist3(rest, parked(flat)) + 3);
    expect(fast.fov).toBeGreaterThan(rest.fov + 5);
    expect(rest.fov).toBeCloseTo(T.fov, 6);
    expect(fast.fov).toBeCloseTo(T.farFov, 3);
  });

  it('changes smoothly: no jump when speed suddenly changes', () => {
    const cam = createChaseCamState();
    const target = parked(flat);
    settle(cam, target, 3);
    const before = dist3(cam, target);
    stepChaseCam(cam, moving(target, 0, T.speedFull), T, 1 / 60, flat);
    expect(Math.abs(dist3(cam, target) - before)).toBeLessThan(0.3);
  });

  it('in between speeds gives in-between distances', () => {
    const half = settle(createChaseCamState(), moving(parked(flat), 0, T.speedFull / 2), 6);
    const rest = settle(createChaseCamState(), parked(flat), 6);
    const fast = settle(createChaseCamState(), moving(parked(flat), 0, T.speedFull), 6);
    const at = parked(flat);
    expect(dist3(half, at)).toBeGreaterThan(dist3(rest, at));
    expect(dist3(half, at)).toBeLessThan(dist3(fast, at));
  });
});

describe('chase camera: heading', () => {
  it('settles directly behind a vehicle that keeps its heading', () => {
    const heading = 0.7;
    const target = moving(parked(flat, { x: 12, z: -30, heading }), heading, 15);
    const cam = settle(createChaseCamState(), target, 6);
    expect(Math.abs(wrapAngle(cam.heading - heading))).toBeLessThan(1e-3);
    // The camera is on the line through the vehicle, on the tail side of it.
    const dirX = -Math.sin(heading);
    const dirZ = -Math.cos(heading);
    const offX = cam.position.x - target.position.x;
    const offZ = cam.position.z - target.position.z;
    expect(Math.abs(offX * dirZ - offZ * dirX)).toBeLessThan(1e-2); // no sideways offset
    expect(offX * dirX + offZ * dirZ).toBeLessThan(-T.distance * 0.9); // behind, not in front
    // ...and it looks along the heading, so the vehicle is in the middle of the picture.
    const lookX = cam.lookAt.x - cam.position.x;
    const lookZ = cam.lookAt.z - cam.position.z;
    expect(Math.abs(lookX * dirZ - lookZ * dirX)).toBeLessThan(1e-2);
  });

  it('lags behind a turn: its heading is between the old and the new heading', () => {
    const cam = settle(createChaseCamState(), moving(parked(flat), 0, 15), 3);
    expect(cam.heading).toBeCloseTo(0, 3);
    const turned = moving(parked(flat), 1.2, 15); // now facing and travelling 69 degrees to the left
    let last = 0;
    for (let i = 0; i < 12; i++) {
      stepChaseCam(cam, turned, T, 1 / 60, flat);
      expect(cam.heading).toBeGreaterThan(last); // keeps swinging the right way, never backwards
      expect(cam.heading).toBeLessThan(1.2); // and has not caught up yet
      last = cam.heading;
    }
    settle(cam, turned, 4);
    expect(cam.heading).toBeCloseTo(1.2, 2); // it does get there in the end
  });

  it('takes the short way round (through 180 degrees, not the long way)', () => {
    const cam = settle(createChaseCamState(), parked(flat, { heading: 3.0 }), 3);
    stepChaseCam(cam, parked(flat, { heading: -3.0 }), T, 1 / 60, flat);
    // 3.0 and -3.0 are only 0.28 rad apart across the +-PI seam: one frame must not swing through 6 rad.
    expect(Math.abs(wrapAngle(cam.heading - 3.0))).toBeLessThan(0.3);
  });

  it('shows the side of the vehicle in a slide: it sits between where the nose points and where it travels', () => {
    // Nose points straight ahead (heading 0) but the vehicle is sliding off at 45 degrees to the left.
    const slide = {
      ...parked(flat),
      heading: 0,
      velocity: { x: -Math.sin(0.8) * 20, y: 0, z: -Math.cos(0.8) * 20 },
      speed: Math.cos(0.8) * 20,
    };
    const cam = settle(createChaseCamState(), slide, 4);
    expect(cam.heading).toBeGreaterThan(0.2); // the camera has swung toward the travel direction
    expect(cam.heading).toBeLessThan(0.8); // but is not fully behind the travel direction
  });

  it('with movementBlend 0 it just follows the nose', () => {
    const tune = { ...T, movementBlend: 0 };
    const slide = { ...parked(flat), velocity: { x: -15, y: 0, z: 0 }, speed: 0 };
    const cam = createChaseCamState();
    for (let i = 0; i < 240; i++) stepChaseCam(cam, slide, tune, 1 / 60, flat);
    expect(cam.heading).toBeCloseTo(0, 6);
  });

  it('does not spin round when reversing', () => {
    const cam = settle(createChaseCamState(), moving(parked(flat), 0, 20), 3);
    let widest = 0;
    // Brake hard from 20 m/s to a stop in 1.5 s, then back up, reaching 5 m/s a second later.
    // The velocity arrow swings from -Z through nothing to +Z; the nose never moves.
    for (let i = 0; i < 60 * 6; i++) {
      const time = i / 60;
      const speed = time < 1.5 ? 20 * (1 - time / 1.5) : Math.max(-5, -5 * (time - 1.5));
      stepChaseCam(cam, moving(parked(flat), 0, speed), T, 1 / 60, flat);
      widest = Math.max(widest, Math.abs(wrapAngle(cam.heading)));
    }
    expect(widest).toBeLessThan(0.05);
  });

  it('stays behind the nose when backing up at speed', () => {
    const cam = settle(createChaseCamState(), moving(parked(flat), 0, -8), 4);
    expect(Math.abs(wrapAngle(cam.heading))).toBeLessThan(0.05);
  });

  it('jumps into place on the first frame and after a teleport (flip reset)', () => {
    const cam = createChaseCamState();
    stepChaseCam(cam, parked(flat, { x: 100, z: 100, heading: 2 }), T, 1 / 60, flat);
    expect(cam.heading).toBeCloseTo(2, 6);
    expect(Math.hypot(cam.position.x - 100, cam.position.z - 100)).toBeCloseTo(T.distance, 5);
    stepChaseCam(cam, parked(flat, { x: -500, z: 0, heading: -1 }), T, 1 / 60, flat);
    expect(cam.heading).toBeCloseTo(-1, 6);
    expect(Math.hypot(cam.position.x + 500, cam.position.z)).toBeCloseTo(T.distance, 5);
  });
});

describe('chase camera: jumps', () => {
  /** Settle on flat ground, then lift the vehicle at `rise` m/s for `seconds`; returns how far it is above the camera's aim. */
  function riseAbove(airborne, rise, seconds) {
    const cam = settle(createChaseCamState(), moving(parked(flat), 0, 20), 3);
    const target = moving(parked(flat), 0, 20);
    const steps = Math.round(seconds * 60);
    for (let i = 1; i <= steps; i++) {
      target.position.y = RIDE + (rise * i) / 60;
      target.airTime = airborne ? i / 60 : 0;
      stepChaseCam(cam, target, T, 1 / 60, flat);
    }
    return { gap: target.position.y - cam.focusY, cam, target };
  }

  it('holds its height longer in the air than on the ground, so the vehicle rises in the frame', () => {
    const ground = riseAbove(false, 8, 0.5);
    const air = riseAbove(true, 8, 0.5);
    expect(air.gap).toBeGreaterThan(ground.gap + 0.5);
    expect(air.cam.position.y).toBeLessThan(ground.cam.position.y);
  });

  it('never lets the vehicle get further than airMaxLag from the aim point, so it stays in the picture', () => {
    const { gap } = riseAbove(true, 25, 2);
    expect(gap).toBeLessThanOrEqual(T.airMaxLag + 1e-9);
    // And falling away below it, too.
    const cam = settle(createChaseCamState(), parked(flat), 2);
    const target = parked(flat);
    for (let i = 1; i <= 120; i++) {
      target.position.y = RIDE - (30 * i) / 60;
      target.airTime = i / 60;
      stepChaseCam(cam, target, T, 1 / 60, () => -100);
    }
    expect(cam.focusY - target.position.y).toBeLessThanOrEqual(T.airMaxLag + 1e-9);
  });

  it('catches up with the vehicle again after landing', () => {
    const { cam, target } = riseAbove(true, 8, 0.5);
    target.airTime = 0; // landed
    settle(cam, target, 3, flat);
    expect(Math.abs(cam.focusY - target.position.y)).toBeLessThan(0.05);
  });

  it('ignores a tiny bump that lifts the wheels for a blink', () => {
    const blink = riseAbove(true, 8, 0.03); // 0.03 s in the air is under airDelay
    const ground = riseAbove(false, 8, 0.03);
    expect(blink.gap).toBeCloseTo(ground.gap, 3);
  });
});

describe('camera rig', () => {
  function fakeGame() {
    const events = createEvents();
    const camera = {
      position: {
        x: 0,
        y: 0,
        z: 0,
        set(x, y, z) {
          this.x = x;
          this.y = y;
          this.z = z;
        },
      },
      fov: 60,
      projections: 0,
      lookAt() {},
      updateProjectionMatrix() {
        this.projections++;
      },
    };
    const vehicle = {
      position: { x: 0, y: RIDE, z: 0 },
      quaternion: { x: 0, y: 0, z: 0, w: 1 },
      velocity: { x: 0, y: 0, z: 0 },
      speed: 0,
      airTime: 0,
    };
    return { tuning, events, camera, vehicle, terrain: { heightAt: flat } };
  }

  it('starts on the chase camera', () => {
    const game = fakeGame();
    createCameraRig(game);
    expect(game.cameraRig.mode).toBe('chase');
  });

  it('next() cycles through the registered modes, wraps round and announces each one', () => {
    const game = fakeGame();
    createCameraRig(game);
    game.cameraRig.register('cinematic', { update() {} });
    game.cameraRig.register('orbit', { update() {} });
    const seen = [];
    game.events.on('camera:mode', (e) => seen.push(e.name));
    game.cameraRig.next();
    game.cameraRig.next();
    expect(game.cameraRig.mode).toBe('orbit');
    game.cameraRig.next();
    expect(game.cameraRig.mode).toBe('chase');
    expect(seen).toEqual(['cinematic', 'orbit', 'chase']);
  });

  it('the camera button (action:camera) switches to the next mode', () => {
    const game = fakeGame();
    createCameraRig(game);
    game.cameraRig.register('orbit', { update() {} });
    game.events.emit('action:camera');
    expect(game.cameraRig.mode).toBe('orbit');
  });

  it('refuses two modes with the same name', () => {
    const game = fakeGame();
    createCameraRig(game);
    expect(() => game.cameraRig.register('chase', { update() {} })).toThrow(/already registered/);
  });

  it('runs only the current mode, then every effect, in order', () => {
    const game = fakeGame();
    const system = createCameraRig(game);
    const log = [];
    game.cameraRig.register('orbit', { update: (dt) => log.push(`orbit ${dt}`) });
    game.cameraRig.addEffect((dt) => log.push(`effect1 ${dt}`));
    game.cameraRig.addEffect((dt) => log.push(`effect2 ${dt}`));
    system.update(0.5);
    expect(log).toEqual(['effect1 0.5', 'effect2 0.5']); // chase is current, it logs nothing
    game.cameraRig.next();
    system.update(0.25);
    expect(log.slice(2)).toEqual(['orbit 0.25', 'effect1 0.25', 'effect2 0.25']);
  });

  it('an effect can be removed again', () => {
    const game = fakeGame();
    const system = createCameraRig(game);
    let calls = 0;
    const remove = game.cameraRig.addEffect(() => calls++);
    system.update(0.1);
    remove();
    system.update(0.1);
    expect(calls).toBe(1);
  });

  it('an effect sees the camera after the mode has placed it', () => {
    const game = fakeGame();
    const system = createCameraRig(game);
    let seenY = 0;
    game.cameraRig.addEffect(() => (seenY = game.camera.position.y));
    system.update(1 / 60);
    expect(seenY).toBeGreaterThan(RIDE); // the chase camera had already moved it
  });

  it('the chase mode puts the camera behind the vehicle and above the sand', () => {
    const game = fakeGame();
    const system = createCameraRig(game);
    system.update(1 / 60);
    expect(game.camera.position.z).toBeGreaterThan(T.distance - 0.5); // vehicle faces -Z, so behind it is +Z
    expect(Math.abs(game.camera.position.x)).toBeLessThan(1e-9);
    expect(game.camera.position.y).toBeGreaterThanOrEqual(T.minClearance);
  });

  it('follows the nose direction taken from the vehicle rotation', () => {
    const game = fakeGame();
    const system = createCameraRig(game);
    // Turned 90 degrees to the left about the Y axis: now facing -X, so the camera belongs at +X.
    game.vehicle.quaternion = { x: 0, y: Math.sin(Math.PI / 4), z: 0, w: Math.cos(Math.PI / 4) };
    system.update(1 / 60);
    expect(game.camera.position.x).toBeGreaterThan(T.distance - 0.5);
    expect(Math.abs(game.camera.position.z)).toBeLessThan(1e-6);
  });

  it('keeps its direction when the vehicle points straight up and has no flat heading', () => {
    const game = fakeGame();
    const system = createCameraRig(game);
    game.vehicle.quaternion = { x: 0, y: Math.sin(Math.PI / 4), z: 0, w: Math.cos(Math.PI / 4) };
    system.update(1 / 60);
    // Nose straight up: rotate 90 degrees about X.
    game.vehicle.quaternion = { x: Math.sin(Math.PI / 4), y: 0, z: 0, w: Math.cos(Math.PI / 4) };
    for (let i = 0; i < 60; i++) system.update(1 / 60);
    expect(game.camera.position.x).toBeGreaterThan(T.distance - 0.5);
    expect(Number.isFinite(game.camera.position.z)).toBe(true);
  });
});
