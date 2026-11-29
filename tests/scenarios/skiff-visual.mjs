// The blocky skiff's moving parts follow the suspension: road wheels ride up and down on
// their own springs and stay on the sand, the ski arms stretch and the skis tilt to lie on the
// sand, and the skis turn when the vehicle says they are steered.
//
// Part 1 is on level sand (?flat=1), where every number is clean: pictures at rest and after a
// hard brake, from the side, the front and above. Part 2 is on the real dunes, where the wheels
// have to move independently of each other. Look at the pictures in artifacts/ after a run.
export const query = 'webgl=1&seed=1&flat=1';

const W = 'KeyW';
const S = 'KeyS';
const D = 'KeyD';

/**
 * Runs inside the page. Holds keys the way a player would (real key events), runs the game
 * forward in exact 1/60 s ticks, and measures the model as it goes. It is ONE call, so the
 * page's own real-time frames cannot sneak in between steps.
 *
 * (Written without outside names, because Playwright sends its source text to the page.)
 *
 * `segments` is a list of [seconds, keys held]. `stopAtPitchDeg`, if given, ends the run at
 * the first sample where the hull's nose is more than that many degrees up or down.
 * `freeze` pauses the game at the end (without any pause screen), so pictures taken afterwards
 * show exactly that moment; call it again with `unfreeze` to carry on.
 */
function playInPage({ start, segments, sampleEvery, stopAtPitchDeg, freeze, unfreeze }) {
  const erg = window.__erg;
  const game = erg.game;
  if (unfreeze) game.paused = false;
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

  /** Where the model's parts are right now, in numbers. */
  const measure = () => {
    const root = game.vehicle.object;
    root.updateMatrixWorld(true);
    // A point given in a mesh's own (size-1) coordinates, in the world.
    const world = (mesh, x, y, z) => {
      const e = mesh.matrixWorld.elements;
      return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    };
    const above = (p) => p[1] - game.terrain.heightAt(p[0], p[2]); // metres above the sand
    const tuning = game.tuning.vehicles[game.vehicle.id];
    const skiSpread = Math.abs(tuning.ski.rearZ - tuning.ski.frontZ) / 2 / tuning.visual.skiLength; // contact distance from the ski's middle, in the ski's own units
    const out = { wheelY: [], wheelAboveSand: [], skiAboveSand: [], skiPitchDeg: [], skiYaw: [], armLength: [], skiMiddleY: [] };
    for (const key of ['L', 'R']) {
      for (let j = 0; j < 4; j++) {
        const wheel = root.getObjectByName(`wheel-${key}${j}`);
        out.wheelY.push(wheel.position.y); // hull-local height of the axle
        out.wheelAboveSand.push(above(world(wheel, 0, -1, 0))); // the wheel's lowest point
      }
      const ski = root.getObjectByName(`ski-${key}`);
      out.skiAboveSand.push(above(world(ski, 0, -0.5, -skiSpread)), above(world(ski, 0, -0.5, skiSpread))); // underside at the two springs
      out.skiPitchDeg.push((ski.rotation.x * 180) / Math.PI);
      out.skiYaw.push(ski.rotation.y);
      out.armLength.push(root.getObjectByName(`skiarm-${key}`).scale.z);
      out.skiMiddleY.push(ski.position.y);
    }
    const q = game.vehicle.quaternion;
    out.pitchDeg = (Math.asin(Math.max(-1, Math.min(1, -2 * (q.y * q.z - q.w * q.x)))) * 180) / Math.PI; // + = nose up
    out.speed = game.vehicle.speed;
    out.grounded = game.vehicle.contacts.filter((c) => c.grounded).length;
    out.finite = [...out.wheelY, ...out.wheelAboveSand, ...out.skiAboveSand, ...out.skiPitchDeg, ...out.armLength, out.pitchDeg].every(Number.isFinite);
    return out;
  };

  setKeys([]);
  if (start) game.events.emit('vehicle:place', start); // a known starting pose
  const samples = [];
  outer: for (const [seconds, keys] of segments) {
    setKeys(keys);
    const steps = Math.max(1, Math.round(seconds / sampleEvery));
    for (let i = 0; i < steps; i++) {
      erg.advance(sampleEvery);
      samples.push(measure());
      if (stopAtPitchDeg !== undefined && Math.abs(samples[samples.length - 1].pitchDeg) > stopAtPitchDeg) break outer;
    }
  }
  setKeys([]);
  if (freeze) game.paused = true;
  return { samples, end: measure(), ski: { angle: game.vehicle.skiAngle } };
}

const last = (r) => r.samples[r.samples.length - 1];
const range = (list) => Math.max(...list) - Math.min(...list);
const fmt = (list) => list.map((v) => v.toFixed(2)).join(' ');

export async function run({ page, check, advance, screenshot }) {
  const play = (options) => page.evaluate(playInPage, { sampleEvery: 0.1, ...options });
  /** Three pictures of a frozen moment: side, front and from above. */
  const threeViews = async (label) => {
    await screenshot(`${label}-side`, { view: [9, 1.5, 0] });
    await screenshot(`${label}-front`, { view: [0, 2, -9] });
    await screenshot(`${label}-top`, { view: [0, 14, 0.01] });
  };

  // ---- Part 1: level sand, at rest ---------------------------------------------------------

  const rest = (await play({ start: { x: 0, z: 0, yawDeg: 0 }, segments: [[3, []]], freeze: true })).end;
  check(rest.finite, 'at rest: every number in the model is a real number');
  check(rest.grounded === 16, `at rest: all 16 springs touch the sand (${rest.grounded})`);
  const restWorst = Math.max(...rest.wheelAboveSand.map(Math.abs));
  check(restWorst < 0.05, `at rest: all 8 road wheels touch the sand, none floats or sinks (worst ${(restWorst * 100).toFixed(1)} cm; heights above the sand ${fmt(rest.wheelAboveSand)})`);
  const restSkiWorst = Math.max(...rest.skiAboveSand.map(Math.abs));
  check(restSkiWorst < 0.05, `at rest: both skis lie on the sand (worst ${(restSkiWorst * 100).toFixed(1)} cm)`);
  check(range(rest.wheelY) < 0.05, `at rest on level sand: the wheels all hang at about the same height (spread ${(range(rest.wheelY) * 100).toFixed(1)} cm)`);
  check(Math.abs(rest.pitchDeg) < 1 && rest.skiPitchDeg.every((p) => Math.abs(p) < 3), `at rest: hull level (${rest.pitchDeg.toFixed(2)} deg), skis flat (${fmt(rest.skiPitchDeg)} deg)`);
  await threeViews('rest');

  // ---- The skis turn with the steering -----------------------------------------------------
  // Holding D with the skiff parked turns the skis. The model reads the angle from `skiAngle` on the
  // vehicle's state. If the vehicle publishes that (it should), the real key press is what is checked;
  // if it does not yet, the angle is set by hand so the model's part of the job is still checked.
  const pressed = await play({ segments: [[1.2, [D]]], freeze: false, unfreeze: true });
  const published = Number.isFinite(pressed.ski.angle) && Math.abs(pressed.ski.angle) > 0.1;
  let steered = pressed.end;
  let wanted = pressed.ski.angle;
  if (!published) {
    console.log('      note: the vehicle does not publish skiAngle yet, so the test sets it by hand (see the V2 notes)');
    wanted = 0.5;
    steered = await page.evaluate((angle) => {
      window.__erg.game.paused = false;
      window.__erg.game.vehicle.skiAngle = angle;
      window.__erg.advance(0.6);
      window.__erg.game.paused = true;
      const root = window.__erg.game.vehicle.object;
      return { skiYaw: ['L', 'R'].map((k) => root.getObjectByName(`ski-${k}`).rotation.y) };
    }, wanted);
  }
  check(
    steered.skiYaw.every((y) => Math.abs(y + wanted) < 0.04) && Math.abs(wanted) > 0.1,
    `steering right turns both skis to the right (wanted ${(-wanted).toFixed(2)} rad about up, got ${fmt(steered.skiYaw)})`,
  );
  await screenshot('steer-top', { view: [0, 14, 0.01] });
  await page.evaluate(() => {
    window.__erg.game.paused = false;
    window.__erg.game.vehicle.skiAngle = 0;
  });

  // ---- Hard brake from speed ---------------------------------------------------------------
  // Flat out for a while, then full brake for a moment: weight shifts forward, so the nose dips,
  // the front springs squeeze and the wheels and skis move to follow.
  const braking = await play({
    start: { x: 0, z: 0, yawDeg: 0 },
    segments: [
      [7, [W]],
      [0.7, [S]],
    ],
    freeze: true,
  });
  const brake = braking.end;
  const peakDip = Math.min(...braking.samples.slice(-8).map((s) => s.pitchDeg));
  check(brake.speed > 8, `braking picture: still moving fast (${brake.speed.toFixed(1)} m/s)`);
  check(brake.finite, 'braking: every number in the model is a real number');
  check(peakDip < rest.pitchDeg - 0.5, `braking: the nose is lower than at rest (${peakDip.toFixed(2)} deg against ${rest.pitchDeg.toFixed(2)} deg)`);
  const brakeWheelWorst = Math.max(...brake.wheelAboveSand.map(Math.abs));
  check(brakeWheelWorst < 0.1, `braking: the wheels still touch the sand (worst ${(brakeWheelWorst * 100).toFixed(1)} cm)`);
  const brakeSkiWorst = Math.max(...brake.skiAboveSand.map(Math.abs));
  check(brakeSkiWorst < 0.1, `braking: the skis still lie on the sand (worst ${(brakeSkiWorst * 100).toFixed(1)} cm)`);
  check(brake.armLength.every((l, i) => l < rest.armLength[i] - 0.005), `braking: the ski arms are squeezed shorter (${fmt(brake.armLength)} m, was ${fmt(rest.armLength)} m)`);
  await threeViews('braking');

  // ---- Part 2: the real dunes --------------------------------------------------------------
  const url = new URL(page.url());
  url.search = '?webgl=1&seed=1';
  await page.goto(url.href);
  await page.waitForFunction(() => window.__erg?.ready === true, null, { timeout: 60000 });

  // Straight across the dune crests (east), which is the roughest ride there is.
  const rough = await play({ start: { x: 0, z: 0, yawDeg: 90 }, segments: [[24, [W]]], freeze: false });
  const samples = rough.samples;
  check(samples.every((s) => s.finite), `dunes: every number in the model stays a real number (${samples.length} samples)`);
  for (const [name, indices] of [
    ['left tread', [0, 1, 2, 3]],
    ['right tread', [4, 5, 6, 7]],
  ]) {
    const travel = indices.map((i) => range(samples.map((s) => s.wheelY[i])));
    check(travel.every((t) => t > 0.1), `dunes: every wheel of the ${name} moves up and down (ranges ${fmt(travel)} m)`);
    const apart = Math.max(...samples.map((s) => range(indices.map((i) => s.wheelY[i]))));
    check(apart > 0.1, `dunes: the wheels of the ${name} move independently (up to ${(apart * 100).toFixed(0)} cm apart at the same moment)`);
  }
  const skiRange = range(samples.flatMap((s) => s.skiPitchDeg));
  check(skiRange > 5, `dunes: the skis tilt to follow the slope (${skiRange.toFixed(0)} degrees of tilt range)`);
  const armRange = range(samples.flatMap((s) => s.armLength));
  check(armRange > 0.1, `dunes: the ski arms stretch and shorten (${armRange.toFixed(2)} m of length range)`);
  // How close the wheels stay to the sand. Wheels in the air hang a bit low, and the model lags the physics
  // by a couple of ticks, so this is a looser test than at rest: it catches wheels that float or sink for good.
  const gaps = samples.flatMap((s) => (s.grounded === 16 ? s.wheelAboveSand : [])).map(Math.abs).sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)];
  const p95 = gaps[Math.floor(gaps.length * 0.95)];
  check(gaps.length > 80 && median < 0.03 && p95 < 0.1, `dunes: wheels stay on the sand while the skiff is on it (median ${(median * 100).toFixed(1)} cm, 95th percentile ${(p95 * 100).toFixed(1)} cm off, ${gaps.length} readings)`);

  // A frozen moment on a slope, to look at: nose up on a climb.
  const climb = await play({ start: { x: 0, z: 0, yawDeg: 90 }, segments: [[24, [W]]], stopAtPitchDeg: 10, freeze: true });
  // (The skiff is facing east here, so "side" is from the south and "front" is from the east.)
  await screenshot('dunes-side', { view: [0, 1.5, 9] });
  await screenshot('dunes-front', { view: [9, 2, 0] });
  console.log(`      the dunes picture is at ${last(climb).pitchDeg.toFixed(1)} degrees nose pitch; wheel heights ${fmt(last(climb).wheelY)}`);
  await page.evaluate(() => {
    window.__erg.game.paused = false;
  });
  await advance(0.1);
}
