// The driving helpers (task V4) in the real game: R always gets a flipped skiff upright and
// still within 2 s; in the air, D leans the skiff and W tips its nose; and the same throttle
// climbs a 20 degree slope more slowly than it drives across the flat.
//
// Uses perfectly level sand (?flat=1) so the numbers are clean. The 20 degree slope is a tilted
// plane laid over the flat sand with the terrain's own deformation hook (the same hook the
// ruts use), so the skiff and the picture both see it.
export const query = 'webgl=1&seed=1&flat=1';

const W = 'KeyW';
const A = 'KeyA';
const S = 'KeyS';
const D = 'KeyD';

// Everything that runs inside the page is written without outside names, because Playwright sends
// a function's source text to the page. `installTools` runs once and leaves a toolbox on `window.__v4`
// for the other page functions to use. It presses keys the way a player would (real key events) and
// runs the game in exact 1/60 s ticks, so a run is the same every time.

/** Runs in the page: build the toolbox. */
function installTools() {
  const erg = window.__erg;
  const game = erg.game;
  const body = game.physics.world.bodies.getAll()[0]; // the skiff is the only body
  const held = new Set();
  const toDeg = 180 / Math.PI;
  window.__v4 = {
    erg,
    game,
    /** Hold exactly these keys (releasing any others). */
    keys(list) {
      for (const k of [...held]) {
        if (!list.includes(k)) {
          window.dispatchEvent(new KeyboardEvent('keyup', { code: k }));
          held.delete(k);
        }
      }
      for (const k of list) {
        if (!held.has(k)) {
          window.dispatchEvent(new KeyboardEvent('keydown', { code: k }));
          held.add(k);
        }
      }
    },
    /** Tap a key: down, then up. */
    tap(code) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    },
    place(opts) {
      game.events.emit('vehicle:place', opts);
    },
    /** The skiff's real (unsmoothed) state. Lean: + = right side down. Pitch: + = nose up. */
    pose() {
      const t = body.translation();
      const r = body.rotation();
      const v = body.linvel();
      const w = body.angvel();
      const upY = 1 - 2 * (r.x * r.x + r.z * r.z);
      const rightY = 2 * (r.x * r.y + r.w * r.z);
      const forwardY = -2 * (r.y * r.z - r.w * r.x);
      const forwardX = -2 * (r.x * r.z + r.w * r.y);
      const forwardZ = -(1 - 2 * (r.x * r.x + r.y * r.y));
      return {
        x: t.x,
        y: t.y,
        z: t.z,
        ground: game.terrain.heightAt(t.x, t.z),
        upY,
        rollDeg: Math.atan2(-rightY, upY) * toDeg,
        pitchDeg: Math.asin(Math.max(-1, Math.min(1, forwardY))) * toDeg,
        headingDeg: Math.atan2(forwardX, -forwardZ) * toDeg,
        speed: Math.hypot(v.x, v.y, v.z),
        forwardSpeed: game.vehicle.speed,
        spin: Math.hypot(w.x, w.y, w.z),
        grounded: game.vehicle.grounded,
        airTime: game.vehicle.airTime,
        finite: [t.x, t.y, t.z, r.x, r.y, r.z, r.w, v.x, v.y, v.z].every(Number.isFinite),
      };
    },
    /** Turn the skiff about its own forward axis by `deg` (+ = right side down), keeping its heading and speed. */
    roll(deg) {
      const r = body.rotation();
      const half = (-deg * Math.PI) / 360; // the axis is -Z, so the sine goes into z with a minus sign
      const bz = Math.sin(half);
      const bw = Math.cos(half);
      // q = r * (0, 0, bz, bw)
      body.setRotation(
        { w: r.w * bw - r.z * bz, x: r.x * bw + r.y * bz, y: r.y * bw - r.x * bz, z: r.z * bw + r.w * bz },
        true,
      );
      const t = body.translation();
      body.setTranslation({ x: t.x, y: t.y + 1.5, z: t.z }, true); // a little higher, so it is not inside the sand
    },
  };
}

/** Runs in the page: drive a bit, turn the skiff over by `rollDeg`, wait, press R, and report each step. */
function flipAndReset({ rollDeg, driveSeconds }) {
  const t = window.__v4;
  t.keys([]);
  t.place({ x: 0, z: 0, yawDeg: 40, speed: 0 });
  t.erg.advance(1);
  if (driveSeconds > 0) {
    t.keys(['KeyW']);
    t.erg.advance(driveSeconds);
    t.keys([]);
  }
  t.roll(rollDeg);
  t.erg.advance(0.5);
  const flipped = t.pose();
  t.tap('KeyR');
  const justAfter = t.pose();
  const samples = [];
  for (let i = 0; i < 20; i++) {
    t.erg.advance(0.1);
    samples.push(t.pose());
  }
  const settled = t.pose();
  // The first moment after which the skiff is upright and slower than 0.1 m/s for the rest of the 2 s.
  let stillAt = Infinity;
  for (let i = samples.length - 1; i >= 0; i--) {
    if (samples[i].upY > 0.99 && samples[i].speed < 0.1) stillAt = (i + 1) / 10;
    else break;
  }
  return { flipped, justAfter, settled, stillAt };
}

/** Runs in the page: drop the skiff from high up, hold some keys for a while, and report how it turned. */
function airTest({ keys, seconds, lift }) {
  const t = window.__v4;
  // Let go of every key and wait long enough for the keyboard's smoothing to run down to zero BEFORE
  // placing the skiff. The game eases a held key in and out over `input.keyboardRamp` (0.2 s), and
  // placing the skiff does not reset that easing. Without this wait, the steering left over from the
  // previous test (it ended with a key held) leaks into this one: air control adds no push or brake
  // when no key is held, so any spin it gave stays, and "W changes the pitch, not the roll" read
  // -2.4 degrees on a slow machine (on a fast one, real frames between the calls happened to drain it).
  t.keys([]);
  t.erg.advance(0.5);
  t.place({ x: 0, z: 0, yawDeg: 0, lift, speed: 0 });
  t.erg.advance(0.2);
  const before = t.pose();
  t.keys(keys);
  // The furthest it ever leans or tips while the keys are held, looked at every tenth of a second.
  const worst = { roll: 0, pitch: 0 };
  const steps = Math.round(seconds * 10);
  for (let i = 0; i < steps; i++) {
    t.erg.advance(0.1);
    const now = t.pose();
    worst.roll = Math.max(worst.roll, Math.abs(now.rollDeg));
    worst.pitch = Math.max(worst.pitch, Math.abs(now.pitchDeg));
  }
  const after = t.pose();
  t.keys([]);
  return { before, after, worst };
}

/** Runs in the page: hold throttle from a standstill for a while on whatever the ground is, and report the speed. */
function climb({ seconds, sandDrag }) {
  const t = window.__v4;
  const assists = t.game.tuning.vehicles.skiff.assists;
  const saved = assists.sandDrag;
  if (sandDrag !== undefined) assists.sandDrag = sandDrag;
  t.keys([]);
  t.place({ x: 0, z: 0, yawDeg: 90, speed: 0 }); // facing +X, which is up the test slope
  t.erg.advance(1);
  t.keys(['KeyW']);
  t.erg.advance(seconds);
  const end = t.pose();
  t.keys([]);
  assists.sandDrag = saved;
  return { speed: end.forwardSpeed, x: end.x, finite: end.finite, nose: end.pitchDeg };
}

/** Runs in the page: lay a tilted plane over the flat sand (rising toward +X), or take it away (degrees = 0). */
function setSlope(degrees) {
  const t = window.__v4;
  const rise = Math.tan((degrees * Math.PI) / 180);
  t.game.terrain.setDeformation(degrees === 0 ? null : (x) => rise * x);
  // Ask the terrain to rebuild the squares it has already drawn, so the picture shows the slope too.
  t.game.events.emit('tuning:changed', { path: 'terrain.skirtDepth', value: t.game.tuning.terrain.skirtDepth });
}

const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const f1 = (n) => n.toFixed(1);

export async function run({ page, check, snapshot, screenshot }) {
  await page.evaluate(installTools);
  const call = (fn, arg) => page.evaluate(fn, arg);
  const pause = () => page.evaluate(() => window.__erg.game.events.emit('action:pause'));
  // A picture of one frozen moment (pausing keeps real-time frames from changing it while the picture is taken).
  const shot = async (label, view) => {
    await pause();
    await screenshot(label, view ? { view } : {});
    await pause();
  };
  const keys = (list) => page.evaluate((l) => window.__v4.keys(l), list);

  // ---- Flip reset: R always gets it going again ------------------------------------------

  // Upside down after a drive: look at it, press R, and look at it again.
  const base = await call(flipAndReset, { rollDeg: 180, driveSeconds: 2 });
  check(base.flipped.upY < -0.5, `it really is upside down before R (up.y ${base.flipped.upY.toFixed(2)})`);
  check(base.justAfter.upY > 0.999, `pressing R puts it upright at once (up.y ${base.justAfter.upY.toFixed(4)})`);
  check(base.justAfter.speed < 0.001 && base.justAfter.spin < 0.001, `R zeroes its speed and spin (${base.justAfter.speed.toFixed(4)} m/s, ${base.justAfter.spin.toFixed(4)} rad/s)`);
  const turnedBy = Math.abs(wrapDeg(base.justAfter.headingDeg - base.flipped.headingDeg));
  check(turnedBy < 5, `R keeps the way it was facing (${turnedBy.toFixed(1)} deg different)`);
  check(base.justAfter.y - base.justAfter.ground > 1.9, `R lifts it about 1 m above its resting height (${(base.justAfter.y - base.justAfter.ground).toFixed(2)} m above the sand, it rests at about 1.1)`);
  check(base.settled.upY > 0.99, `2 s after R it is upright (up.y ${base.settled.upY.toFixed(4)})`);
  check(base.settled.speed < 0.1, `2 s after R it is still (${base.settled.speed.toFixed(3)} m/s)`);
  check(base.stillAt <= 2, `after R it is upright and still by ${base.stillAt.toFixed(1)} s`);

  // The same from every other bad position: on its side (either side), nearly over, and moving fast.
  for (const [rollDeg, driveSeconds, label] of [
    [90, 0, 'lying on its right side'],
    [-90, 0, 'lying on its left side'],
    [135, 0, 'nearly upside down'],
    [180, 6, 'upside down after a fast drive'],
  ]) {
    const r = await call(flipAndReset, { rollDeg, driveSeconds });
    check(r.settled.upY > 0.99 && r.settled.speed < 0.1 && r.stillAt <= 2, `R works ${label}: upright and still after ${r.stillAt.toFixed(1)} s (up.y ${r.settled.upY.toFixed(3)}, ${r.settled.speed.toFixed(3)} m/s)`);
  }

  // Pictures: the flipped skiff, and the same skiff 2 s after R.
  await page.evaluate(() => {
    const t = window.__v4;
    t.keys([]);
    t.place({ x: 0, z: 0, yawDeg: 40, speed: 0 });
    t.erg.advance(1);
    t.roll(180);
    t.erg.advance(0.6);
  });
  await shot('flipped', [9, 2.5, 5]);
  await page.evaluate(() => {
    const t = window.__v4;
    t.tap('KeyR');
    t.erg.advance(2);
  });
  await shot('reset-settled', [9, 2.5, 5]);

  // ---- Air control: in the air, D leans and W tips the nose -------------------------------

  const still = await call(airTest, { keys: [], seconds: 1, lift: 40 });
  const right = await call(airTest, { keys: [D], seconds: 1, lift: 40 });
  const left = await call(airTest, { keys: [A], seconds: 1, lift: 40 });
  const nose = await call(airTest, { keys: [W], seconds: 1, lift: 40 });
  const tail = await call(airTest, { keys: [S], seconds: 1, lift: 40 });
  const dRoll = (r) => r.after.rollDeg - r.before.rollDeg;
  const dPitch = (r) => r.after.pitchDeg - r.before.pitchDeg;
  check(still.after.grounded === false && right.after.grounded === false, 'it is still in the air while the keys are held');
  check(Math.abs(dRoll(still)) < 0.5 && Math.abs(dPitch(still)) < 0.5, `with no keys it does not turn in the air (roll ${f1(dRoll(still))}, pitch ${f1(dPitch(still))} deg)`);
  check(dRoll(right) > 5, `holding D in the air leans it right (roll changes by ${f1(dRoll(right))} deg in 1 s)`);
  check(dRoll(left) < -5, `holding A in the air leans it left (roll changes by ${f1(dRoll(left))} deg in 1 s)`);
  check(Math.abs(dPitch(right)) < 1, `D changes the roll, not the pitch (pitch changes by ${f1(dPitch(right))} deg)`);
  check(dPitch(nose) < -5, `holding W in the air tips the nose down (pitch changes by ${f1(dPitch(nose))} deg in 1 s)`);
  check(dPitch(tail) > 5, `holding S in the air tips the nose up (pitch changes by ${f1(dPitch(tail))} deg in 1 s)`);
  check(Math.abs(dRoll(nose)) < 1, `W changes the pitch, not the roll (roll changes by ${f1(dRoll(nose))} deg)`);

  // Holding a key through a very long fall does not roll it over: air control stops at its limit.
  const longFall = await call(airTest, { keys: [D, W], seconds: 3, lift: 120 });
  check(longFall.after.grounded === false, 'the long fall is still going after 3 s');
  check(
    longFall.worst.roll < 60 && longFall.worst.pitch < 60,
    `holding D and W through a 3 s fall does not spin it over (it leaned at most ${f1(longFall.worst.roll)} deg and tipped at most ${f1(longFall.worst.pitch)} deg; the air-control limit is 40)`,
  );

  // Pictures: mid-air, leaned right (from behind) and nose down (from the side).
  await page.evaluate(() => {
    const t = window.__v4;
    t.keys([]);
    t.place({ x: 0, z: 0, yawDeg: 0, lift: 60, speed: 0 });
    t.erg.advance(0.2);
    t.keys(['KeyD']);
    t.erg.advance(1.4);
  });
  await shot('air-lean-from-behind', [0, 2.5, 11]);
  await keys([]);
  await page.evaluate(() => {
    const t = window.__v4;
    t.place({ x: 0, z: 0, yawDeg: 0, lift: 60, speed: 0 });
    t.erg.advance(0.2);
    t.keys(['KeyW']);
    t.erg.advance(1.6);
  });
  await shot('air-nose-down-from-side', [11, 1.5, 0]);
  await keys([]);

  // ---- Anti-flip: a skiff left on its side rights itself -----------------------------------

  const side = await page.evaluate(() => {
    const t = window.__v4;
    t.keys([]);
    t.place({ x: 0, z: 0, yawDeg: 0, speed: 0 });
    t.erg.advance(1);
    t.roll(90);
    t.erg.advance(6);
    return t.pose();
  });
  check(side.upY > 0.99, `left on its side, it rights itself (up.y ${side.upY.toFixed(3)} after 6 s)`);

  // ---- Sand drag: the same throttle climbs slower on a 20 degree slope ---------------------

  const flat = await call(climb, { seconds: 8 });
  await call(setSlope, 20);
  const slope = await call(climb, { seconds: 8 });
  const slopeNoDrag = await call(climb, { seconds: 8, sandDrag: 0 });
  check(flat.finite && slope.finite, 'the climb never makes a bad number');
  check(slope.nose > 10, `the test slope really is steep: the nose points up ${f1(slope.nose)} deg while climbing`);
  check(slope.speed < flat.speed * 0.6, `on a 20 degree slope the same throttle gives a lower speed (${f1(slope.speed)} m/s, on the flat ${f1(flat.speed)} m/s after 8 s)`);
  check(slope.speed > 2, `it still climbs the slope (${f1(slope.speed)} m/s, reached x = ${f1(slope.x)} m)`);
  check(slopeNoDrag.speed > slope.speed + 0.2, `sand drag takes speed off the climb (${f1(slope.speed)} m/s with it, ${f1(slopeNoDrag.speed)} m/s with it switched off)`);

  // A picture of the climb (the terrain has been rebuilt around the skiff, so the slope shows).
  await page.evaluate(() => {
    const t = window.__v4;
    t.place({ x: 0, z: 0, yawDeg: 90, speed: 0 });
    t.erg.advance(1);
    t.keys(['KeyW']);
    t.erg.advance(7);
  });
  await shot('climbing-the-slope', [0, 3, 12]);
  await keys([]);
  await call(setSlope, 0);

  const end = await snapshot();
  check(end.vehicle.position.every(Number.isFinite), 'the skiff is still a real number at the end');
}
