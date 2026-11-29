// The skiff drives like a heavy vehicle on springs: sits still, accelerates, turns,
// brakes, and survives a minute of rough driving over dunes, the same way every time.
//
// Part 1 uses perfectly level sand (?flat=1) so the numbers are clean.
// Part 2 uses the real dunes.
export const query = 'webgl=1&seed=1&flat=1';

const W = 'KeyW';
const S = 'KeyS';
const A = 'KeyA';
const D = 'KeyD';
const SPACE = 'Space';

// A minute of mixed driving: [seconds, keys held]. (play() also understands a third number,
// "stop this stretch early once slower than that many m/s".)
const MIXED = [
  [4, [W]],
  [3, [W, D]],
  [3, [W, A]],
  [2, [S]],
  [5, [W]],
  [2, [W, D, SPACE]], // handbrake: the tail slides
  [6, [W, A]],
  [3, [S, D]],
  [6, [W]],
  [4, [W, D]],
  [5, [W, A]],
  [3, []],
  [8, [W]],
  [6, [W, D]],
];

/**
 * Runs inside the page. Presses keys the way a player would (real key events), runs the
 * game forward in exact 1/60 s ticks, and records the vehicle's real physics state every
 * `sampleEvery` seconds. It is ONE call, so the page's own real-time frames cannot sneak in
 * between steps. That is what lets two runs match to the millimetre.
 *
 * (Written without outside names, because Playwright sends its source text to the page.)
 */
function playInPage({ segments, sampleEvery, start }) {
  const erg = window.__erg;
  const game = erg.game;
  const body = game.physics.world.bodies.getAll()[0]; // the skiff is the only body
  const held = new Set();
  const setKeys = (keys) => {
    for (const k of [...held]) {
      if (!keys.includes(k)) {
        window.dispatchEvent(new KeyboardEvent('keyup', { code: k }));
        held.delete(k);
      }
    }
    for (const k of keys) {
      if (!held.has(k)) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: k }));
        held.add(k);
      }
    }
  };
  const sample = () => {
    const t = body.translation();
    const r = body.rotation();
    const fx = -2 * (r.x * r.z + r.w * r.y);
    const fy = -2 * (r.y * r.z - r.w * r.x);
    const fz = -(1 - 2 * (r.x * r.x + r.y * r.y));
    const v = body.linvel();
    return {
      x: t.x,
      y: t.y,
      z: t.z,
      ground: game.terrain.heightAt(t.x, t.z),
      upY: 1 - 2 * (r.x * r.x + r.z * r.z),
      pitch: fy, // forward vector's vertical part: positive = nose up
      heading: (Math.atan2(fx, -fz) * 180) / Math.PI,
      speed: game.vehicle.speed,
      vy: v.y,
      finite: [t.x, t.y, t.z, r.x, r.y, r.z, r.w, v.x, v.y, v.z, game.vehicle.speed].every(Number.isFinite),
    };
  };
  let landings = 0;
  const stopListening = game.events.on('vehicle:landing', () => landings++);
  setKeys([]);
  if (start) game.events.emit('vehicle:place', start); // a known starting pose, so runs can be compared
  const samples = [sample()];
  for (const [seconds, keys, slowerThan] of segments) {
    setKeys(keys);
    const steps = Math.round(seconds / sampleEvery);
    for (let i = 0; i < steps; i++) {
      erg.advance(sampleEvery);
      samples.push(sample());
      // Optional third number: end this stretch early once the skiff is slower than that (m/s).
      if (slowerThan !== undefined && Math.abs(samples[samples.length - 1].speed) < slowerThan) break;
    }
  }
  setKeys([]);
  stopListening();
  return { samples, landings };
}

const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export async function run({ page, check, advance, snapshot, screenshot }) {
  const play = (segments, start = { x: 0, z: 0, yawDeg: 0 }) => page.evaluate(playInPage, { segments, sampleEvery: 0.1, start });
  const last = (r) => r.samples[r.samples.length - 1];
  const pause = () => page.evaluate(() => window.__erg.game.events.emit('action:pause'));
  // A picture of one frozen moment (pausing keeps the keys we hold from changing it while the picture is taken).
  const shot = async (label, view) => {
    await pause();
    await screenshot(label, view ? { view } : {});
    await pause();
  };

  // ---- Part 1: level sand ------------------------------------------------------------

  // At rest for 3 s the vehicle is still and level.
  const rest = await play([[3, []]]);
  const r = last(rest);
  const speedAtRest = Math.abs(r.speed);
  check(speedAtRest < 0.05, `at rest for 3 s it is still (${speedAtRest.toFixed(4)} m/s)`);
  check(r.upY > 0.999 && Math.abs(r.pitch) < 0.02, `at rest it is level (up.y ${r.upY.toFixed(5)}, nose ${((Math.asin(r.pitch) * 180) / Math.PI).toFixed(2)} deg)`);
  const snap = await snapshot();
  check(snap.vehicle.up.length === 3 && snap.vehicle.up[1] > 0.999, 'the snapshot reports the hull up vector');
  check(snap.vehicle.groundedContacts === 16, `all 16 contacts touch the sand at rest (${snap.vehicle.groundedContacts})`);
  check(snap.vehicle.angularSpeed < 0.01, `it is not spinning at rest (${snap.vehicle.angularSpeed.toFixed(4)} rad/s)`);
  check(Number.isFinite(snap.vehicle.headingDeg) && snap.vehicle.headingDeg >= 0 && snap.vehicle.headingDeg < 360, `the snapshot reports a heading (${snap.vehicle.headingDeg.toFixed(1)} deg)`);
  await shot('rest-side', [9, 1.5, 0]);
  await shot('rest-front', [0, 2, -9]);
  await shot('rest-top', [0, 30, 0.01]);

  // Holding W for 15 s reaches roughly 90 km/h.
  const full = await play([[15, [W]]]);
  const top = last(full).speed;
  check(top > 21 && top < 29, `holding W for 15 s reaches 21-29 m/s (${top.toFixed(1)} m/s)`);
  const squat = Math.max(...full.samples.slice(1, 30).map((s) => s.pitch));
  check(squat > 0.01, `it squats (nose lifts) when it accelerates (nose up ${((Math.asin(squat) * 180) / Math.PI).toFixed(1)} deg)`);
  await screenshot('top-speed');

  // W + D for 5 s turns right by more than 45 degrees.
  await advance(1); // lets the keyboard's smooth ramps die down between runs
  const turn = await play([[5, [W, D]]]);
  const turned = wrapDeg(last(turn).heading - turn.samples[0].heading);
  check(turned > 45, `W + D for 5 s turns right by more than 45 deg (${turned.toFixed(0)} deg)`);
  const leaned = Math.max(...turn.samples.map((s) => 1 - s.upY));
  check(leaned > 0.0005 && last(turn).upY > 0.9, 'it leans in the turn but stays upright');
  await shot('turn-right', [9, 3, 0]);

  // W + A turns left.
  await advance(1);
  const turnLeft = await play([[5, [W, 'KeyA']]]);
  const turnedLeft = wrapDeg(last(turnLeft).heading - turnLeft.samples[0].heading);
  check(turnedLeft < -45, `W + A for 5 s turns left by more than 45 deg (${turnedLeft.toFixed(0)} deg)`);

  // S brings it to a stop from full speed (and dips the nose on the way).
  await advance(1);
  // (S held past a stop would start reversing, so the script lets go of S the moment it is stopped.)
  const brake = await play([
    [15, [W]],
    [8, [S], 0.3],
    [2, []],
  ]);
  const fullSpeed = brake.samples[150].speed;
  const stoppedAt = brake.samples.slice(150).findIndex((s) => Math.abs(s.speed) < 0.3);
  check(fullSpeed > 21, `it was at full speed before braking (${fullSpeed.toFixed(1)} m/s)`);
  check(stoppedAt >= 0 && stoppedAt < 75, `holding S stops it from full speed (stopped after ${(stoppedAt / 10).toFixed(1)} s)`);
  const dip = Math.min(...brake.samples.slice(150, 180).map((s) => s.pitch));
  check(dip < -0.01, `it dips its nose when braking (nose down ${((-Math.asin(dip) * 180) / Math.PI).toFixed(1)} deg)`);
  check(Math.abs(last(brake).speed) < 0.5, `it stays stopped once S is released (${Math.abs(last(brake).speed).toFixed(2)} m/s)`);

  // Braking picture: full speed, then brake for a moment.
  await play(
    [
      [12, [W]],
      [1, [S]],
    ],
    { x: 0, z: 0, yawDeg: 0 },
  );
  await shot('braking-side', [9, 1.5, 0]);

  // ---- Part 2: real dunes --------------------------------------------------------------

  const url = new URL(page.url());
  url.search = '?webgl=1&seed=1';
  await page.goto(url.href);
  await page.waitForFunction(() => window.__erg?.ready === true, null, { timeout: 60000 });

  const first = await play(MIXED);
  await advance(1);
  const second = await play(MIXED);
  for (const [name, result] of [
    ['first', first],
    ['second', second],
  ]) {
    const finite = result.samples.every((s) => s.finite);
    check(finite, `dunes, ${name} run: no value ever stops being a number (${result.samples.length} samples)`);
    const clearance = Math.min(...result.samples.map((s) => s.y - s.ground));
    check(clearance > -0.3, `dunes, ${name} run: the hull centre is never more than 0.3 m below the sand (lowest ${clearance.toFixed(2)} m above it)`);
    const upright = result.samples.filter((s) => s.upY > 0).length / result.samples.length;
    check(upright > 0.9, `dunes, ${name} run: the hull is the right way up in more than 90% of samples (${(upright * 100).toFixed(1)}%)`);
  }
  const a = last(first);
  const b = last(second);
  const apart = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  check(apart < 0.001, `dunes: the same script twice ends in the same place (${(apart * 1000).toFixed(3)} mm apart)`);
  const travelled = Math.hypot(a.x, a.z);
  check(travelled > 100, `dunes: it really drove somewhere (${travelled.toFixed(0)} m from the start, ${first.landings} landings announced)`);
  await shot('dunes-end', [10, 3, 4]);

  // Flat out across the dunes, straight over every crest the skiff meets (crests run along Z, so
  // driving along X crosses them): the roughest ride there is. East (+X) goes down the steep slip faces.
  for (const [name, yawDeg] of [
    ['east', 90],
    ['west', 270],
  ]) {
    await advance(1);
    const rough = await play([[40, [W]]], { x: 0, z: 0, yawDeg });
    const clearance = Math.min(...rough.samples.map((s) => s.y - s.ground));
    const upright = rough.samples.filter((s) => s.upY > 0).length / rough.samples.length;
    check(rough.samples.every((s) => s.finite), `dunes, flat out ${name}: no value ever stops being a number`);
    check(clearance > -0.3, `dunes, flat out ${name}: the hull centre stays out of the sand (lowest ${clearance.toFixed(2)} m above it, ${rough.landings} landings announced)`);
    check(upright > 0.9, `dunes, flat out ${name}: the hull stays the right way up (${(upright * 100).toFixed(0)}% of samples)`);
    if (name === 'east') await shot('dunes-flat-out', [10, 3, 4]);
  }
}
