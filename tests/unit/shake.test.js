// Tests for task C3: the landing shake (the first four groups) and, because this is the one test
// file the task owns, the pure maths of the two extra camera views (cinematic and orbit).
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameraRig } from '../../src/camera/cameraRig.js';
import { createCinematicCamState, stepCinematicCam } from '../../src/camera/cinematicCam.js';
import {
  createOrbitCamMode,
  createOrbitCamState,
  orbitDrag,
  orbitStart,
  orbitZoom,
  stepOrbitCam,
} from '../../src/camera/orbitCam.js';
import {
  addTrauma,
  createCameraExtras,
  createCameraShake,
  createShakeState,
  shakeOffset,
  smoothNoise,
  stepShake,
  traumaFromLanding,
} from '../../src/camera/shake.js';
import { createEvents } from '../../src/core/events.js';
import { createSettings } from '../../src/core/settings.js';
import { DEG2RAD } from '../../src/core/math.js';
import { tuning } from '../../src/tuning.js';

const T = tuning.camera;
const RIDE = 0.9; // hull centre height above the sand, like the skiff
const flat = () => 0;
const fakeStorage = () => ({ getItem: () => null, setItem() {} });

/** A shake state at a given trauma, at a given moment of the noise. */
const shaken = (trauma, time = 0) => ({ trauma, time });
const length2 = (o) => Math.hypot(o.x, o.y);
const tilt = (o) => Math.hypot(o.roll, o.pitch, o.yaw);
const blank = () => ({ x: 0, y: 0, roll: 0, pitch: 0, yaw: 0 });

describe('smooth noise', () => {
  it('stays between -1 and 1 and gives the same answer for the same input', () => {
    for (let i = 0; i < 2000; i++) {
      const v = smoothNoise(i * 0.137 - 50, i % 10);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
      expect(smoothNoise(i * 0.137 - 50, i % 10)).toBe(v);
    }
  });

  it('never jumps: neighbouring samples are close, even across the joins between whole numbers', () => {
    let biggestStep = 0;
    let last = smoothNoise(-3, 2);
    for (let i = 1; i <= 6000; i++) {
      const v = smoothNoise(-3 + i * 0.002, 2);
      biggestStep = Math.max(biggestStep, Math.abs(v - last));
      last = v;
    }
    expect(biggestStep).toBeLessThan(0.02); // a jump to a new random value would be up to 2
  });

  it('different channels are different curves, and the curve really wanders', () => {
    let differ = 0;
    let min = 1;
    let max = -1;
    for (let i = 0; i < 400; i++) {
      const a = smoothNoise(i * 0.25, 0);
      if (Math.abs(a - smoothNoise(i * 0.25, 1)) > 0.05) differ++;
      min = Math.min(min, a);
      max = Math.max(max, a);
    }
    expect(differ).toBeGreaterThan(300);
    expect(min).toBeLessThan(-0.5);
    expect(max).toBeGreaterThan(0.5);
  });
});

describe('trauma', () => {
  it('decays to exactly zero and stays there', () => {
    const state = createShakeState();
    addTrauma(state, 1);
    let seconds = 0;
    while (state.trauma > 0 && seconds < 20) {
      stepShake(state, 1 / 60, T);
      seconds += 1 / 60;
    }
    expect(state.trauma).toBe(0);
    expect(seconds).toBeCloseTo(1 / T.shakeDecay, 1); // a full shake lasts about 1 / decay seconds
    stepShake(state, 1, T);
    expect(state.trauma).toBe(0);
  });

  it('drains at the same speed at any frame rate', () => {
    const a = createShakeState();
    const b = createShakeState();
    addTrauma(a, 0.9);
    addTrauma(b, 0.9);
    for (let i = 0; i < 15; i++) stepShake(a, 1 / 30, T); // half a second at 30 fps
    for (let i = 0; i < 60; i++) stepShake(b, 1 / 120, T); // half a second at 120 fps
    expect(a.trauma).toBeCloseTo(b.trauma, 9);
    expect(a.time).toBeCloseTo(0.5, 9);
  });

  it('does not drain or move on while no time passes (paused)', () => {
    const state = shaken(0.6, 3);
    stepShake(state, 0, T);
    expect(state).toEqual(shaken(0.6, 3));
  });

  it('adding is capped at 1 and ignores nonsense', () => {
    const state = createShakeState();
    addTrauma(state, 0.7);
    addTrauma(state, 0.7);
    expect(state.trauma).toBe(1);
    addTrauma(state, -5);
    addTrauma(state, NaN);
    expect(state.trauma).toBe(1);
  });

  it('a landing adds nothing when soft, more the harder it is, and no more than the full amount', () => {
    expect(traumaFromLanding(0, T)).toBe(0);
    expect(traumaFromLanding(T.shakeLandingMinSpeed, T)).toBe(0);
    const medium = traumaFromLanding((T.shakeLandingMinSpeed + T.shakeLandingFullSpeed) / 2, T);
    const full = traumaFromLanding(T.shakeLandingFullSpeed, T);
    expect(medium).toBeGreaterThan(0);
    expect(full).toBeGreaterThan(medium);
    expect(medium).toBeCloseTo(full / 2, 6); // in proportion
    expect(traumaFromLanding(100, T)).toBe(full);
    expect(full).toBeLessThanOrEqual(1);
  });
});

describe('shake offset', () => {
  it('is exactly zero when there is no trauma and the vehicle is standing still', () => {
    for (let i = 0; i < 200; i++) {
      const o = shakeOffset(blank(), shaken(0, i * 0.173), T, 0);
      expect(o).toEqual({ x: 0, y: 0, roll: 0, pitch: 0, yaw: 0 });
    }
  });

  it('is always zero when shake is switched off, whatever the trauma or speed', () => {
    for (let i = 0; i < 200; i++) {
      const o = shakeOffset(blank(), shaken(1, i * 0.173), T, 30, false);
      expect(o).toEqual({ x: 0, y: 0, roll: 0, pitch: 0, yaw: 0 });
    }
  });

  it('never moves the picture further than the configured maximum', () => {
    const settings = [
      T,
      { ...T, shakeMaxOffset: 0.1, shakeMaxTiltDeg: 0.5 },
      // A rumble bigger than the shake limit still cannot break the limit.
      { ...T, shakeMaxOffset: 0.01, shakeMaxTiltDeg: 0.01, rumbleOffset: 0.5, rumbleTiltDeg: 5 },
    ];
    for (const t of settings) {
      const maxTilt = t.shakeMaxTiltDeg * DEG2RAD;
      for (let trauma = 0; trauma <= 1.0001; trauma += 0.125) {
        for (const speed of [0, 5, 15, 28, 60, -20]) {
          for (let i = 0; i < 60; i++) {
            const o = shakeOffset(blank(), shaken(trauma, i * 0.093), t, speed);
            expect(length2(o)).toBeLessThanOrEqual(t.shakeMaxOffset + 1e-12);
            expect(tilt(o)).toBeLessThanOrEqual(maxTilt + 1e-12);
          }
        }
      }
    }
  });

  it('really does reach a good part of the maximum at full trauma', () => {
    let biggest = 0;
    for (let i = 0; i < 2000; i++) biggest = Math.max(biggest, length2(shakeOffset(blank(), shaken(1, i * 0.05), T, 0)));
    expect(biggest).toBeGreaterThan(0.6 * T.shakeMaxOffset);
  });

  it('grows with trauma squared: half the trauma is a quarter of the shake', () => {
    const full = shakeOffset(blank(), shaken(1, 1.37), T, 0);
    const half = shakeOffset(blank(), shaken(0.5, 1.37), T, 0);
    expect(full.x).not.toBe(0);
    expect(half.x / full.x).toBeCloseTo(0.25, 9);
    expect(half.y / full.y).toBeCloseTo(0.25, 9);
    expect(half.roll / full.roll).toBeCloseTo(0.25, 9);
  });

  it('moves smoothly from one frame to the next, with no jumps', () => {
    let last = shakeOffset(blank(), shaken(1, 0), T, 0);
    let biggestStep = 0;
    let total = 0;
    for (let i = 1; i <= 600; i++) {
      const o = shakeOffset(blank(), shaken(1, i / 60), T, 0);
      const step = Math.hypot(o.x - last.x, o.y - last.y);
      biggestStep = Math.max(biggestStep, step);
      total += step;
      last = { ...o };
    }
    // Picking a new random spot every frame would move about 0.9 of the maximum each time on average.
    expect(total / 600).toBeLessThan(0.2 * T.shakeMaxOffset);
    expect(biggestStep).toBeLessThan(0.6 * T.shakeMaxOffset);
  });

  it('has a tiny rumble that grows with speed and is nothing at a standstill', () => {
    const biggestAt = (speed) => {
      let biggest = 0;
      for (let i = 0; i < 1000; i++) biggest = Math.max(biggest, length2(shakeOffset(blank(), shaken(0, i * 0.04), T, speed)));
      return biggest;
    };
    const slow = biggestAt(4);
    const medium = biggestAt(14);
    const fast = biggestAt(T.rumbleSpeed);
    expect(biggestAt(0)).toBe(0);
    expect(slow).toBeGreaterThan(0);
    expect(medium).toBeGreaterThan(slow);
    expect(fast).toBeGreaterThan(medium);
    expect(fast).toBeLessThanOrEqual(T.rumbleOffset + 1e-12);
    expect(fast).toBeLessThan(0.2 * T.shakeMaxOffset); // "tiny": far less than a landing
    expect(biggestAt(-T.rumbleSpeed)).toBeCloseTo(fast, 12); // reversing rumbles too
  });
});

describe('the shake system', () => {
  /** A fake game with a real Three.js camera, a flat sand and a rig that just keeps the effects. */
  function shakeGame({ cameraShake = true, height = 5 } = {}) {
    const events = createEvents();
    const settings = createSettings(events, fakeStorage());
    settings.set('cameraShake', cameraShake);
    const effects = [];
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500);
    const placeCamera = () => {
      camera.position.set(2, height, 10);
      camera.lookAt(0, 1, 0);
    };
    placeCamera();
    const game = {
      tuning,
      events,
      settings,
      camera,
      vehicle: { speed: 0 },
      terrain: { heightAt: flat },
      cameraRig: {
        addEffect(fn) {
          effects.push(fn);
          return () => effects.splice(effects.indexOf(fn), 1);
        },
      },
    };
    const system = createCameraShake(game);
    /** One frame: the camera view puts the camera in its place, then the effects nudge it. */
    const frame = (dt = 1 / 60) => {
      placeCamera();
      for (const fx of effects) fx(dt);
    };
    return { game, system, camera, frame, effects, placeCamera };
  }

  it('a landing adds trauma by impact speed, and a hard one moves the camera, then it settles', () => {
    const { game, camera, frame } = shakeGame();
    expect(game.cameraShake.trauma).toBe(0);
    game.events.emit('vehicle:landing', { impactSpeed: 1, position: null });
    expect(game.cameraShake.trauma).toBe(0); // a soft touchdown

    game.events.emit('vehicle:landing', { impactSpeed: 8, position: null });
    const medium = game.cameraShake.trauma;
    expect(medium).toBeGreaterThan(0);
    game.events.emit('vehicle:landing', { impactSpeed: 30, position: null });
    expect(game.cameraShake.trauma).toBeGreaterThan(medium);

    let biggestMove = 0;
    for (let i = 0; i < 20; i++) {
      frame();
      biggestMove = Math.max(biggestMove, camera.position.distanceTo(new PerspectiveCamera().position.set(2, 5, 10)));
    }
    expect(biggestMove).toBeGreaterThan(0.02);
    expect(biggestMove).toBeLessThanOrEqual(T.shakeMaxOffset + 1e-9);

    for (let i = 0; i < 120; i++) frame(); // two more seconds
    expect(game.cameraShake.trauma).toBe(0);
    expect(camera.position.x).toBe(2);
    expect(camera.position.y).toBe(5);
    expect(camera.position.z).toBe(10);
  });

  it('leaves the camera exactly where the view put it when nothing is happening', () => {
    const { camera, frame } = shakeGame();
    for (let i = 0; i < 30; i++) frame();
    expect(camera.position.toArray()).toEqual([2, 5, 10]);
  });

  it('tilts the picture as well as moving it', () => {
    const { game, camera, frame } = shakeGame();
    game.cameraShake.add(1);
    const reference = new PerspectiveCamera();
    reference.position.set(2, 5, 10);
    reference.lookAt(0, 1, 0);
    let biggestTurn = 0;
    for (let i = 0; i < 30; i++) {
      frame();
      biggestTurn = Math.max(biggestTurn, camera.quaternion.angleTo(reference.quaternion));
    }
    expect(biggestTurn).toBeGreaterThan(0.2 * T.shakeMaxTiltDeg * DEG2RAD);
    expect(biggestTurn).toBeLessThanOrEqual(T.shakeMaxTiltDeg * DEG2RAD + 1e-9);
  });

  it('with shake switched off the camera never moves, not even at speed, and landings add nothing', () => {
    const { game, camera, frame } = shakeGame({ cameraShake: false });
    game.vehicle.speed = 30;
    game.events.emit('vehicle:landing', { impactSpeed: 30, position: null });
    game.cameraShake.add(1);
    expect(game.cameraShake.trauma).toBe(0);
    for (let i = 0; i < 60; i++) {
      frame();
      expect(camera.position.toArray()).toEqual([2, 5, 10]);
    }
  });

  it('switching shake off in the middle of a shake stops it, and switching on does not bring it back', () => {
    const { game, camera, frame } = shakeGame();
    game.cameraShake.add(1);
    frame();
    game.settings.set('cameraShake', false);
    frame();
    expect(camera.position.toArray()).toEqual([2, 5, 10]);
    expect(game.cameraShake.trauma).toBe(0);
    game.settings.set('cameraShake', true);
    frame();
    expect(camera.position.toArray()).toEqual([2, 5, 10]);
  });

  it('rumbles a little at speed', () => {
    const { game, camera, frame } = shakeGame();
    game.vehicle.speed = 28;
    let biggestMove = 0;
    for (let i = 0; i < 120; i++) {
      frame();
      biggestMove = Math.max(biggestMove, Math.hypot(camera.position.x - 2, camera.position.y - 5, camera.position.z - 10));
    }
    expect(biggestMove).toBeGreaterThan(0.002);
    expect(biggestMove).toBeLessThanOrEqual(T.rumbleOffset + 1e-9);
  });

  it('never pushes the camera down toward the sand, even close to it', () => {
    // The view is only 0.2 m above the sand, lower than the usual minimum: shake must not make it lower.
    const low = shakeGame({ height: 0.2 });
    low.game.cameraShake.add(1);
    for (let i = 0; i < 120; i++) {
      low.frame();
      expect(low.camera.position.y).toBeGreaterThanOrEqual(0.2 - 1e-9);
    }
    // A view at the usual minimum stays at least that high.
    const usual = shakeGame({ height: T.minClearance });
    usual.game.cameraShake.add(1);
    for (let i = 0; i < 120; i++) {
      usual.frame();
      expect(usual.camera.position.y).toBeGreaterThanOrEqual(T.minClearance - 1e-9);
    }
  });

  it('on sloping sand the shaken camera is as far above the sand as the view had it', () => {
    const slope = (x) => 0.4 * x; // rises steeply toward +X
    const { game, camera, effects } = shakeGame();
    game.terrain.heightAt = slope;
    const place = () => camera.position.set(2, slope(2) + T.minClearance, 10);
    game.cameraShake.add(1);
    for (let i = 0; i < 120; i++) {
      place();
      for (const fx of effects) fx(1 / 60);
      expect(camera.position.y - slope(camera.position.x)).toBeGreaterThanOrEqual(T.minClearance - 1e-9);
    }
  });

  it('stops listening and removes its effect when the game shuts down', () => {
    const { game, system, effects } = shakeGame();
    system.dispose();
    expect(effects.length).toBe(0);
    game.events.emit('vehicle:landing', { impactSpeed: 30, position: null });
    expect(game.cameraShake.trauma).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------
describe('cinematic camera', () => {
  /** A vehicle standing at (x, z) on the sand, nose pointing along `heading` (0 faces -Z). */
  function parked(heightAt, { x = 0, z = 0, heading = 0, speed = 0 } = {}) {
    return {
      position: { x, y: heightAt(x, z) + RIDE, z },
      heading,
      velocity: { x: -Math.sin(heading) * speed, y: 0, z: -Math.cos(heading) * speed },
      speed,
    };
  }
  const settle = (cam, target, seconds, heightAt = flat, fps = 60) => {
    for (let i = 0; i < seconds * fps; i++) stepCinematicCam(cam, target, T, 1 / fps, heightAt);
    return cam;
  };

  it('sits low beside the right tread, behind the vehicle centre, looking forward', () => {
    const cam = settle(createCinematicCamState(), parked(flat), 2);
    expect(cam.position.x).toBeCloseTo(T.cineSide, 6); // to the right (+X when facing -Z)
    expect(cam.position.z).toBeCloseTo(T.cineBack, 6); // behind (+Z)
    expect(cam.position.y).toBeLessThan(RIDE); // below the hull's centre: a low view
    expect(cam.position.y).toBeGreaterThanOrEqual(T.cineMinClearance);
    expect(cam.lookAt.z).toBeLessThan(-5); // aims well ahead of the vehicle
    expect(cam.lookAt.x).toBeCloseTo(T.cineSide - T.cineLookIn, 6); // and a little across, toward the vehicle
  });

  it('is on the vehicle right side whichever way the vehicle faces', () => {
    // Facing +X (a quarter turn right, heading -90 degrees): the right-hand side is +Z.
    const cam = settle(createCinematicCamState(), parked(flat, { heading: -Math.PI / 2 }), 2);
    expect(cam.position.z).toBeCloseTo(T.cineSide, 6);
    expect(cam.position.x).toBeCloseTo(-T.cineBack, 6);
    expect(cam.lookAt.x).toBeGreaterThan(5);
  });

  it('never goes into the sand, over dunes and while driving across them', () => {
    const hills = (x, z) => 3 * Math.sin(x * 0.2) + 2.5 * Math.cos(z * 0.13) + 0.02 * z;
    const cam = createCinematicCamState();
    for (let i = 0; i < 1500; i++) {
      const z = -i * 0.4;
      const x = 6 * Math.sin(i * 0.03);
      const target = parked(hills, { x, z, heading: 0.4 * Math.sin(i * 0.03), speed: 24 });
      stepCinematicCam(cam, target, T, 1 / 60, hills);
      expect(cam.position.y).toBeGreaterThanOrEqual(hills(cam.position.x, cam.position.z) + T.cineMinClearance - 1e-9);
    }
  });

  it('turns with the vehicle but a little late', () => {
    const cam = settle(createCinematicCamState(), parked(flat, { heading: 0 }), 1);
    const turned = parked(flat, { heading: 1.2 });
    for (let i = 0; i < 6; i++) stepCinematicCam(cam, turned, T, 1 / 60, flat);
    expect(cam.heading).toBeGreaterThan(0.05);
    expect(cam.heading).toBeLessThan(1.1); // has not caught up yet
    settle(cam, turned, 3);
    expect(cam.heading).toBeCloseTo(1.2, 3); // but gets there
  });

  it('behaves the same at 30 and 120 frames per second', () => {
    const run = (fps) => {
      const cam = createCinematicCamState();
      stepCinematicCam(cam, parked(flat, { heading: 0.3 }), T, 1 / fps, flat);
      const turned = parked(flat, { heading: 1.3, speed: 12 });
      for (let i = 0; i < 0.6 * fps - 1; i++) stepCinematicCam(cam, turned, T, 1 / fps, flat);
      return cam;
    };
    const slow = run(30);
    const fast = run(120);
    expect(Math.abs(slow.heading - fast.heading)).toBeLessThan(0.02);
    expect(Math.hypot(slow.position.x - fast.position.x, slow.position.z - fast.position.z)).toBeLessThan(0.05);
    expect(Math.abs(slow.fov - fast.fov)).toBeLessThan(0.3);
  });

  it('widens the picture at speed', () => {
    const rest = settle(createCinematicCamState(), parked(flat), 3);
    const fast = settle(createCinematicCamState(), parked(flat, { speed: T.speedFull }), 6);
    expect(rest.fov).toBeCloseTo(T.cineFov, 3);
    expect(fast.fov).toBeCloseTo(T.cineFarFov, 1);
  });

  it('follows the vehicle up in a jump, but not all the way at once, and never loses it', () => {
    const cam = settle(createCinematicCamState(), parked(flat), 1);
    const up = parked(flat);
    up.position.y += 12;
    stepCinematicCam(cam, up, T, 1 / 60, flat);
    expect(cam.position.y).toBeGreaterThan(RIDE - T.cineDrop); // started rising
    expect(up.position.y - cam.lookAt.y).toBeLessThanOrEqual(T.airMaxLag + 1e-9); // never further behind than airMaxLag
    settle(cam, up, 3);
    expect(cam.position.y).toBeCloseTo(up.position.y - T.cineDrop, 2); // and catches up
  });

  it('snaps into place when the vehicle is teleported (flip reset)', () => {
    const cam = settle(createCinematicCamState(), parked(flat), 1);
    stepCinematicCam(cam, parked(flat, { x: 500, z: 500, heading: 2 }), T, 1 / 60, flat);
    expect(cam.heading).toBeCloseTo(2, 9);
    expect(Math.hypot(cam.position.x - 500, cam.position.z - 500)).toBeLessThan(5);
  });

  it('does nothing and makes no NaN when no time passes (paused)', () => {
    const cam = createCinematicCamState();
    const target = parked(flat, { speed: 10 });
    stepCinematicCam(cam, target, T, 1 / 60, flat);
    const before = JSON.stringify(cam);
    stepCinematicCam(cam, target, T, 0, flat);
    expect(JSON.stringify(cam)).toBe(before);
  });
});

// ---------------------------------------------------------------------------------------------
describe('orbit camera', () => {
  /** Put the camera at a chosen spot, looking at `focus` (the tests' way of setting up a view). */
  function placeOrbit(cam, view, focus) {
    const dx = view.x - focus.x;
    const dy = view.y - focus.y;
    const dz = view.z - focus.z;
    const length = Math.hypot(dx, dy, dz);
    cam.azimuth = cam.shownAzimuth = Math.atan2(dx, dz);
    cam.pitch = cam.shownPitch = Math.asin(dy / length);
    cam.distance = cam.shownDistance = length;
    cam.spinning = true;
    cam.ready = true;
  }
  const vehicle = (x = 0, y = RIDE, z = 0, heading = 0) => ({ position: { x, y, z }, heading });
  const steps = (cam, target, seconds, heightAt = flat, fps = 60) => {
    for (let i = 0; i < seconds * fps; i++) stepOrbitCam(cam, target, T, 1 / fps, heightAt);
    return cam;
  };
  const distanceFrom = (cam, target) =>
    Math.hypot(cam.position.x - target.position.x, cam.position.y - (target.position.y + T.orbitFocusHeight), cam.position.z - target.position.z);

  it('starts in a three-quarter view from behind and to the right of the vehicle', () => {
    const target = vehicle(0, RIDE, 0, 0); // facing -Z
    const cam = createOrbitCamState();
    orbitStart(cam, 0, T);
    cam.spinning = false;
    stepOrbitCam(cam, target, T, 1 / 60, flat);
    expect(cam.position.x).toBeGreaterThan(2); // to the right (+X)
    expect(cam.position.z).toBeGreaterThan(5); // and behind (+Z)
    expect(cam.position.y).toBeGreaterThan(RIDE + T.orbitFocusHeight); // and a little above
    expect(distanceFrom(cam, target)).toBeCloseTo(T.orbitStartDistance, 6);
  });

  it('the starting view follows the way the vehicle faces', () => {
    // Facing +X (heading -90 degrees): behind is -X and the right-hand side is +Z.
    const target = vehicle(0, RIDE, 0, -Math.PI / 2);
    const cam = createOrbitCamState();
    orbitStart(cam, target.heading, T);
    cam.spinning = false;
    stepOrbitCam(cam, target, T, 1 / 60, flat);
    expect(cam.position.x).toBeLessThan(-5);
    expect(cam.position.z).toBeGreaterThan(2);
  });

  it('if it was never given a starting view, it makes itself one', () => {
    const target = vehicle(5, RIDE, -5, 0);
    const cam = createOrbitCamState();
    stepOrbitCam(cam, target, T, 1 / 60, flat);
    expect(cam.ready).toBe(true);
    expect(distanceFrom(cam, target)).toBeCloseTo(T.orbitStartDistance, 1);
  });

  it('starts from where the camera already was, so switching views does not jump', () => {
    const target = vehicle(10, RIDE, -20);
    const focus = { x: 10, y: RIDE + T.orbitFocusHeight, z: -20 };
    const view = { x: 16, y: focus.y + 4, z: -12 }; // some spot beside and behind and above
    const cam = createOrbitCamState();
    placeOrbit(cam, view, focus, T);
    cam.spinning = false;
    stepOrbitCam(cam, target, T, 1 / 60, flat);
    expect(cam.position.x).toBeCloseTo(view.x, 6);
    expect(cam.position.y).toBeCloseTo(view.y, 6);
    expect(cam.position.z).toBeCloseTo(view.z, 6);
    expect(cam.lookAt).toEqual({ x: 10, y: focus.y, z: -20 });
  });

  it('circles by itself, slowly, until the first drag, and then stops for good', () => {
    const target = vehicle();
    const cam = createOrbitCamState();
    placeOrbit(cam, { x: 0, y: 4, z: 10 }, { x: 0, y: RIDE + T.orbitFocusHeight, z: 0 }, T);
    const start = cam.azimuth;
    steps(cam, target, 5);
    expect(cam.azimuth - start).toBeCloseTo(5 * T.orbitSpinDeg * DEG2RAD, 6);
    orbitDrag(cam, 0, 0, T);
    const held = cam.azimuth;
    steps(cam, target, 5);
    expect(cam.azimuth).toBe(held);
  });

  it('dragging sideways circles the vehicle, dragging down raises the camera', () => {
    const target = vehicle();
    const cam = createOrbitCamState();
    placeOrbit(cam, { x: 0, y: 4, z: 10 }, { x: 0, y: RIDE + T.orbitFocusHeight, z: 0 }, T);
    const azimuth = cam.azimuth;
    const pitch = cam.pitch;
    orbitDrag(cam, 100, 0, T);
    expect(cam.azimuth).toBeCloseTo(azimuth - 100 * T.orbitDragDegPerPixel * DEG2RAD, 9);
    expect(cam.pitch).toBe(pitch);
    steps(cam, target, 2);
    expect(cam.position.x).toBeLessThan(-1); // dragged right: the camera went round to the left
    orbitDrag(cam, 0, 20, T);
    expect(cam.pitch).toBeGreaterThan(pitch);
    expect(cam.spinning).toBe(false);
  });

  it('keeps the angle between its limits however far you drag', () => {
    const cam = createOrbitCamState();
    placeOrbit(cam, { x: 0, y: 4, z: 10 }, { x: 0, y: 1.5, z: 0 }, T);
    orbitDrag(cam, 0, 100000, T);
    expect(cam.pitch).toBeCloseTo(T.orbitMaxPitchDeg * DEG2RAD, 9);
    orbitDrag(cam, 0, -200000, T);
    expect(cam.pitch).toBeCloseTo(T.orbitMinPitchDeg * DEG2RAD, 9);
    orbitDrag(cam, 5000, 0, T);
    expect(Math.abs(cam.azimuth)).toBeLessThanOrEqual(Math.PI + 1e-9);
  });

  it('zooms in and out, between the limits', () => {
    const target = vehicle();
    const cam = createOrbitCamState();
    placeOrbit(cam, { x: 0, y: 2.1, z: 10 }, { x: 0, y: RIDE + T.orbitFocusHeight, z: 0 }, T);
    const start = cam.distance;
    orbitZoom(cam, 0.5, T);
    expect(cam.distance).toBeCloseTo(start * 0.5, 9);
    steps(cam, target, 3);
    expect(distanceFrom(cam, target)).toBeCloseTo(start * 0.5, 3); // and the picture gets there
    orbitZoom(cam, 1e-6, T);
    expect(cam.distance).toBe(T.orbitMinDistance);
    orbitZoom(cam, 1e9, T);
    expect(cam.distance).toBe(T.orbitMaxDistance);
    const before = cam.distance;
    orbitZoom(cam, NaN, T);
    orbitZoom(cam, -3, T);
    orbitZoom(cam, 0, T);
    expect(cam.distance).toBe(before);
  });

  it('always has the vehicle in the middle of the picture', () => {
    const target = vehicle(30, 7, -50);
    const cam = steps(createOrbitCamState(), target, 1);
    expect(cam.lookAt).toEqual({ x: 30, y: 7 + T.orbitFocusHeight, z: -50 });
  });

  it('follows the vehicle as it drives, keeping its angle and distance', () => {
    const cam = steps(createOrbitCamState(), vehicle(0, RIDE, 0), 3);
    cam.spinning = false;
    steps(cam, vehicle(0, RIDE, 0), 2); // let the glide that the spinning started finish
    const offsetBefore = { x: cam.position.x, z: cam.position.z };
    const moved = vehicle(40, RIDE, -90);
    steps(cam, moved, 0.1);
    expect(cam.position.x - 40).toBeCloseTo(offsetBefore.x, 6);
    expect(cam.position.z + 90).toBeCloseTo(offsetBefore.z, 6);
  });

  it('never goes into the sand, however it is dragged, zoomed or driven', () => {
    const hills = (x, z) => 4 * Math.sin(x * 0.17) + 3 * Math.cos(z * 0.11) + 0.05 * x;
    const cam = createOrbitCamState();
    placeOrbit(cam, { x: 0, y: 4, z: 10 }, { x: 0, y: 1.5, z: 0 }, T);
    // A deterministic wiggle through every angle and distance, including the lowest and closest.
    for (let i = 0; i < 3000; i++) {
      if (i % 7 === 0) orbitDrag(cam, 40 * Math.sin(i * 0.37), 25 * Math.cos(i * 0.21), T);
      if (i % 11 === 0) orbitZoom(cam, Math.exp(0.6 * Math.sin(i * 0.13)), T);
      if (i === 1000) orbitDrag(cam, 0, -100000, T); // right down to the lowest angle
      if (i === 1500) orbitZoom(cam, 1e-6, T); // and right in close
      const target = vehicle(i * 0.3, hills(i * 0.3, -i * 0.3) + RIDE, -i * 0.3, 0);
      stepOrbitCam(cam, target, T, 1 / 60, hills);
      expect(cam.position.y).toBeGreaterThanOrEqual(hills(cam.position.x, cam.position.z) + T.orbitMinClearance - 1e-9);
      expect(Number.isFinite(cam.position.x + cam.position.y + cam.position.z)).toBe(true);
    }
  });

  it('glides to a new angle the same way at 30 and 120 frames per second', () => {
    const run = (fps) => {
      const cam = createOrbitCamState();
      placeOrbit(cam, { x: 0, y: 4, z: 10 }, { x: 0, y: RIDE + T.orbitFocusHeight, z: 0 }, T);
      cam.spinning = false;
      steps(cam, vehicle(), 0.1, flat, fps);
      orbitDrag(cam, 300, 40, T);
      orbitZoom(cam, 2, T);
      steps(cam, vehicle(), 0.3, flat, fps);
      return cam;
    };
    const slow = run(30);
    const fast = run(120);
    expect(Math.hypot(slow.position.x - fast.position.x, slow.position.y - fast.position.y, slow.position.z - fast.position.z)).toBeLessThan(0.02);
  });

  it('takes the short way round when the angle crosses the back of the circle', () => {
    const cam = createOrbitCamState();
    placeOrbit(cam, { x: 0, y: 4, z: -10 }, { x: 0, y: RIDE + T.orbitFocusHeight, z: 0 }, T); // right at +-PI
    cam.spinning = false;
    orbitDrag(cam, -20, 0, T); // a small turn that crosses +-PI
    stepOrbitCam(cam, vehicle(), T, 1 / 60, flat);
    expect(Math.abs(cam.shownAzimuth)).toBeGreaterThan(Math.PI - 0.2); // did not whip round the long way
  });

  it('does nothing and makes no NaN when no time passes (paused)', () => {
    const cam = createOrbitCamState();
    stepOrbitCam(cam, vehicle(), T, 1 / 60, flat);
    const before = JSON.stringify(cam);
    stepOrbitCam(cam, vehicle(), T, 0, flat);
    expect(JSON.stringify(cam)).toBe(before);
  });
});

// ---------------------------------------------------------------------------------------------
describe('orbit camera controls (mouse, wheel and fingers)', () => {
  /** A fake game: a canvas that is just an event target, and a rig that remembers the orbit view. */
  function orbitGame() {
    const events = createEvents();
    const canvas = new EventTarget();
    canvas.style = {};
    canvas.setPointerCapture = () => {};
    let mode = 'chase';
    const modes = new Map();
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500);
    camera.position.set(0, 5, 10);
    const game = {
      tuning,
      events,
      canvas,
      camera,
      vehicle: { position: new Vector3(0, RIDE, 0), quaternion: new Quaternion() },
      terrain: { heightAt: flat },
      cameraRig: {
        register: (name, m) => modes.set(name, m),
        get mode() {
          return mode;
        },
      },
    };
    const system = createOrbitCamMode(game);
    modes.set('orbit', system); // what createCameraExtras does with it in the real game
    const frames = (seconds) => {
      for (let i = 0; i < seconds * 60; i++) modes.get('orbit').update(1 / 60);
    };
    const choose = (name) => {
      mode = name;
      events.emit('camera:mode', { name });
    };
    const fire = (type, props = {}) => {
      const e = new Event(type, { cancelable: true });
      Object.assign(e, props);
      canvas.dispatchEvent(e);
      return e;
    };
    const distance = () => Math.hypot(camera.position.x, camera.position.y - (RIDE + T.orbitFocusHeight), camera.position.z);
    const angle = () => (Math.atan2(camera.position.x, camera.position.z) * 180) / Math.PI;
    return { game, system, canvas, frames, choose, fire, distance, angle, camera };
  }

  it('registers an "orbit" view and starts it at the starting distance when chosen', () => {
    const o = orbitGame();
    o.choose('orbit');
    o.frames(0.1);
    expect(o.distance()).toBeCloseTo(T.orbitStartDistance, 3);
    expect(o.canvas.style.cursor).toBe('grab');
    o.choose('chase');
    expect(o.canvas.style.cursor).toBe('');
  });

  it('a mouse drag circles the vehicle', () => {
    const o = orbitGame();
    o.choose('orbit');
    o.frames(0.1);
    o.fire('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
    o.fire('pointermove', { pointerId: 1, clientX: 250, clientY: 100 }); // 150 px to the right
    o.fire('pointerup', { pointerId: 1 });
    const before = o.angle();
    o.frames(1);
    let swing = o.angle() - before;
    swing = ((((swing + 180) % 360) + 360) % 360) - 180;
    expect(swing).toBeLessThan(0); // dragged right: round to the left
    // The whole move is 150 px at orbitDragDegPerPixel; what is left of it is still to glide.
    expect(o.angle() - before).not.toBe(0);
    o.frames(2);
    expect(o.distance()).toBeCloseTo(T.orbitStartDistance, 3);
  });

  it('moving the mouse without a button down does nothing', () => {
    const o = orbitGame();
    o.choose('orbit');
    o.frames(0.1);
    const pitchBefore = o.camera.position.y;
    o.fire('pointermove', { pointerId: 1, clientX: 100, clientY: 100 });
    o.fire('pointermove', { pointerId: 1, clientX: 300, clientY: 400 });
    o.frames(1);
    expect(Math.abs(o.camera.position.y - pitchBefore)).toBeLessThan(1e-9);
  });

  it('the wheel zooms, and stops the page scrolling', () => {
    const o = orbitGame();
    o.choose('orbit');
    o.frames(0.1);
    const start = o.distance();
    const e = o.fire('wheel', { deltaY: -100, deltaMode: 0 });
    expect(e.defaultPrevented).toBe(true);
    o.frames(2);
    expect(o.distance()).toBeCloseTo(start * Math.exp(-100 * T.orbitZoomRate), 3);
    o.fire('wheel', { deltaY: 3, deltaMode: 1 }); // 3 lines count as 48
    o.frames(2);
    expect(o.distance()).toBeCloseTo(start * Math.exp(-100 * T.orbitZoomRate) * Math.exp(48 * T.orbitZoomRate), 3);
  });

  it('two fingers moving apart zoom in, together zoom out (and do not swing the camera round)', () => {
    const o = orbitGame();
    o.choose('orbit');
    o.frames(0.1);
    o.fire('pointerdown', { pointerId: 9, clientX: 50, clientY: 50 }); // a tiny drag takes over from the automatic circling
    o.fire('pointermove', { pointerId: 9, clientX: 51, clientY: 50 });
    o.fire('pointerup', { pointerId: 9 });
    o.frames(2);
    const start = o.distance();
    const angleBefore = o.angle();
    o.fire('pointerdown', { pointerId: 1, clientX: 100, clientY: 200 });
    o.fire('pointerdown', { pointerId: 2, clientX: 200, clientY: 200 });
    o.fire('pointermove', { pointerId: 2, clientX: 300, clientY: 200 }); // 100 px apart -> 200 px apart
    o.frames(2);
    expect(o.distance()).toBeCloseTo(start * 0.5, 2);
    o.fire('pointermove', { pointerId: 2, clientX: 200, clientY: 200 }); // and back together
    o.frames(2);
    expect(o.distance()).toBeCloseTo(start, 2);
    expect(Math.abs(o.angle() - angleBefore)).toBeLessThan(0.01);
  });

  it('lifting one finger after a pinch carries on as a drag, without a jump', () => {
    const o = orbitGame();
    o.choose('orbit');
    o.frames(0.1);
    // A first small drag takes over from the slow automatic circling, so nothing else is moving.
    o.fire('pointerdown', { pointerId: 9, clientX: 50, clientY: 50 });
    o.fire('pointermove', { pointerId: 9, clientX: 51, clientY: 50 });
    o.fire('pointerup', { pointerId: 9 });
    o.frames(2);
    const angleBefore = o.angle();
    o.fire('pointerdown', { pointerId: 1, clientX: 100, clientY: 200 });
    o.fire('pointerdown', { pointerId: 2, clientX: 200, clientY: 200 });
    o.fire('pointerup', { pointerId: 2 });
    o.fire('pointermove', { pointerId: 1, clientX: 100, clientY: 200 }); // the finger left behind has not moved
    o.frames(1);
    expect(Math.abs(o.angle() - angleBefore)).toBeLessThan(0.01);
    o.fire('pointermove', { pointerId: 1, clientX: 140, clientY: 200 }); // now it drags
    o.frames(1);
    expect(o.angle() - angleBefore).toBeLessThan(-5);
  });

  it('ignores fingers, the mouse and the wheel while another view is in use', () => {
    const o = orbitGame();
    o.choose('orbit');
    o.frames(0.1);
    o.choose('cinematic');
    const e = o.fire('wheel', { deltaY: -500, deltaMode: 0 });
    expect(e.defaultPrevented).toBe(false); // the page keeps its own wheel behaviour
    o.fire('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
    o.fire('pointermove', { pointerId: 1, clientX: 400, clientY: 100 });
    o.choose('orbit'); // coming back starts afresh from the starting view
    o.frames(0.1);
    expect(o.distance()).toBeCloseTo(T.orbitStartDistance, 3);
  });

  it('stops listening when the game shuts down', () => {
    const o = orbitGame();
    o.choose('orbit');
    o.system.dispose();
    const e = o.fire('wheel', { deltaY: -500, deltaMode: 0 });
    expect(e.defaultPrevented).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
describe('the camera extras system (the one system of task C3)', () => {
  /** A fake game with the REAL camera rig, so the order of the views is the order C really cycles. */
  function extrasGame() {
    const events = createEvents();
    const settings = createSettings(events, fakeStorage());
    const canvas = new EventTarget();
    canvas.style = {};
    canvas.setPointerCapture = () => {};
    const game = {
      tuning,
      events,
      settings,
      canvas,
      camera: new PerspectiveCamera(60, 16 / 9, 0.1, 500),
      vehicle: { position: new Vector3(0, RIDE, 0), quaternion: new Quaternion(), velocity: new Vector3(), speed: 0, airTime: 0 },
      terrain: { heightAt: flat },
    };
    const rig = createCameraRig(game);
    const extras = createCameraExtras(game);
    const frame = (dt = 1 / 60) => {
      rig.update(dt);
    };
    return { game, rig, extras, canvas, frame };
  }

  it('adds the cinematic and orbit views after chase, so C goes chase, cinematic, orbit, chase', () => {
    const { game } = extrasGame();
    const seen = [game.cameraRig.mode];
    for (let i = 0; i < 4; i++) {
      game.cameraRig.next();
      seen.push(game.cameraRig.mode);
    }
    expect(seen).toEqual(['chase', 'cinematic', 'orbit', 'chase', 'cinematic']);
  });

  it('publishes game.cameraShake and tilts the picture in every view when it is shaken', () => {
    const { game, frame } = extrasGame();
    expect(game.cameraShake.trauma).toBe(0);
    // The views never roll the picture (they keep the horizon level), so any sideways lean of the
    // camera's right-hand direction can only come from the shake being applied after the view.
    const lean = () => Math.abs(new Vector3(1, 0, 0).applyQuaternion(game.camera.quaternion).y);
    for (const view of ['chase', 'cinematic', 'orbit']) {
      expect(game.cameraRig.mode).toBe(view);
      for (let i = 0; i < 180; i++) frame(); // let the last view's shake die away: three calm seconds
      expect(game.cameraShake.trauma).toBe(0);
      expect(lean()).toBeLessThan(1e-6); // calm: level
      game.events.emit('vehicle:landing', { impactSpeed: T.shakeLandingFullSpeed, position: null });
      expect(game.cameraShake.trauma).toBeGreaterThan(0.5);
      let biggest = 0;
      for (let i = 0; i < 30; i++) {
        frame();
        biggest = Math.max(biggest, lean());
      }
      expect(biggest).toBeGreaterThan(0.002);
      game.cameraRig.next();
    }
  });

  it('is a single system with a name, and dispose switches all three parts off', () => {
    const { game, extras, canvas, frame } = extrasGame();
    expect(extras.name).toBe('cameraExtras');
    game.cameraRig.next();
    game.cameraRig.next(); // orbit: listening to the canvas
    const e1 = new Event('wheel', { cancelable: true });
    e1.deltaY = -100;
    canvas.dispatchEvent(e1);
    expect(e1.defaultPrevented).toBe(true);

    extras.dispose();
    const e2 = new Event('wheel', { cancelable: true });
    e2.deltaY = -100;
    canvas.dispatchEvent(e2);
    expect(e2.defaultPrevented).toBe(false); // the orbit view stopped listening
    const before = game.cameraShake.trauma;
    game.events.emit('vehicle:landing', { impactSpeed: 30, position: null });
    expect(game.cameraShake.trauma).toBe(before); // and so did the landing listener
    frame(); // the rig still runs without the effect
  });
});
