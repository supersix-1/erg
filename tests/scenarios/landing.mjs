// Big landings feel good: the skiff is dropped level onto flat sand from 2, 4 and 6 metres, at 15 m/s
// forward. Its long suspension squashes deep without bottoming out, the hull never touches the sand,
// it settles in one motion (no pogo-stick bouncing), and the landing event reports the right speed.
//
// Flat sand (?flat=1) keeps the numbers clean: the only thing that changes between drops is the height.
export const query = 'webgl=1&seed=1&flat=1';

const HEIGHTS = [2, 4, 6];
const GRAVITY = 9.81;

/**
 * Runs inside the page. Drops the vehicle from `height`, then runs the game forward one exact 1/60 s
 * tick at a time for `seconds` and records what happened. It is ONE call, so the page's own real-time
 * frames cannot sneak in between ticks. (Written without outside names, because Playwright sends its
 * source text to the page.)
 *
 * With `stopAtPeak` it stops (and pauses the game) the moment the springs are at their most squashed,
 * so a picture can be taken of the deepest squash.
 */
function dropInPage({ height, seconds, stopAtPeak }) {
  const erg = window.__erg;
  const game = erg.game;
  const body = game.physics.world.bodies.getAll()[0]; // the skiff is the only body
  const def = game.tuning.vehicles.skiff;
  const state = game.vehicle;

  // Where the tread springs hang from and where the hull's 8 corners are, in the hull's own coordinates
  // (+X right, +Y up, -Z forward). The springs mount on the belly; see src/vehicle/contacts.js.
  const treadMounts = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < def.tread.count; i++) {
      const t = def.tread.count === 1 ? 0.5 : i / (def.tread.count - 1);
      treadMounts.push([side * def.tread.x, -def.size.height / 2, def.tread.frontZ + (def.tread.rearZ - def.tread.frontZ) * t]);
    }
  }
  const corners = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) corners.push([(sx * def.size.width) / 2, (sy * def.size.height) / 2, (sz * def.size.length) / 2]);

  // A hull-local point in the world: rotate by the body's orientation (a quaternion q), then add its position t.
  const toWorld = (p, t, q) => {
    const [x, y, z] = p;
    const tx = 2 * (q.y * z - q.z * y);
    const ty = 2 * (q.z * x - q.x * z);
    const tz = 2 * (q.x * y - q.y * x);
    return [x + q.w * tx + (q.y * tz - q.z * ty) + t.x, y + q.w * ty + (q.z * tx - q.x * tz) + t.y, z + q.w * tz + (q.x * ty - q.y * tx) + t.z];
  };
  const deepest = () => {
    let d = 0;
    for (const c of state.contacts) if (c.grounded) d = Math.max(d, c.compression);
    return d;
  };

  let landing = null;
  const stopListening = game.events.on('vehicle:landing', (e) => {
    if (!landing) landing = { impactSpeed: e.impactSpeed };
  });
  erg.drop(height);

  let peak = 0; // deepest squash of any spring, as a fraction of its travel (1 = fully squeezed)
  let lowestCorner = Infinity; // lowest hull corner above the sand, over the whole drop
  let landedAt = -1; // tick of the first touchdown
  let leftGround = 0; // how many times it lifted off again after touching down
  let inAir = false;
  let liftHeight = 0; // how high the treads' feet are above the sand in the current lift-off
  let bounce = 0; // the highest of those, over every lift-off
  let vyAt2s = null; // vertical speed 2 s after touchdown
  let vyAfter2s = 0; // the largest vertical speed from then on
  let finite = true;
  let reachedPeak = false;
  let wentDeep = false;
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    erg.advance(1 / 60);
    const t = body.translation();
    const r = body.rotation();
    const vy = body.linvel().y;
    if (![t.x, t.y, t.z, vy].every(Number.isFinite)) finite = false;
    peak = Math.max(peak, deepest());
    for (const p of corners) {
      const w = toWorld(p, t, r);
      lowestCorner = Math.min(lowestCorner, w[1] - game.terrain.heightAt(w[0], w[2]));
    }
    if (state.grounded && landedAt < 0) landedAt = i;
    if (landedAt >= 0) {
      if (!state.grounded) {
        // In the air again: how high are the treads' feet (springs fully extended) above the sand?
        if (!inAir) {
          inAir = true;
          leftGround++;
          liftHeight = 0;
        }
        let lowestFoot = Infinity;
        for (const m of treadMounts) {
          const w = toWorld(m, t, r);
          lowestFoot = Math.min(lowestFoot, w[1] - def.tread.travel - game.terrain.heightAt(w[0], w[2]));
        }
        liftHeight = Math.max(liftHeight, lowestFoot);
        bounce = Math.max(bounce, liftHeight);
      } else {
        inAir = false;
      }
      const since = (i - landedAt) / 60;
      if (since >= 2 - 1e-9) {
        if (vyAt2s === null) vyAt2s = vy;
        vyAfter2s = Math.max(vyAfter2s, Math.abs(vy));
      }
    }
    if (stopAtPeak) {
      if (peak > 0.5) wentDeep = true;
      // The squash has peaked once it is clearly past its deepest and easing off again.
      if (wentDeep && deepest() < peak - 0.02) {
        reachedPeak = true;
        break;
      }
    }
  }
  stopListening();
  if (stopAtPeak) game.events.emit('action:pause'); // freeze this moment for the picture
  return { peak, lowestCorner, leftGround, bounce, vyAt2s, vyAfter2s, landing, finite, reachedPeak };
}

export async function run({ page, check, screenshot }) {
  const drop = (height, seconds = 4, stopAtPeak = false) => page.evaluate(dropInPage, { height, seconds, stopAtPeak });
  const pause = () => page.evaluate(() => window.__erg.game.events.emit('action:pause'));
  const pct = (x) => `${(x * 100).toFixed(0)}%`;

  // The helper puts the vehicle up in the air, level, moving at 15 m/s.
  // (Dropped and looked at in one call, so no real-time frame can move it in between.)
  const up = await page.evaluate(() => {
    window.__erg.drop(3);
    return window.__erg.snapshot();
  });
  const rise = up.vehicle.position[1] - up.vehicle.groundHeight;
  check(rise > 3, `__erg.drop(3) lifts the vehicle clear of the sand (${rise.toFixed(2)} m up)`);
  check(up.vehicle.up[1] > 0.9999, 'it is level when dropped');
  check(Math.abs(up.vehicle.speed - 15) < 0.01, `it moves forward at 15 m/s when dropped (${up.vehicle.speed.toFixed(2)} m/s)`);

  const results = {};
  for (const height of HEIGHTS) {
    await page.evaluate(() => window.__erg.advance(3)); // settle after the previous drop
    const r = await drop(height);
    results[height] = r;
    const expected = Math.sqrt(2 * GRAVITY * height);
    const label = `${height} m drop`;
    check(r.finite, `${label}: every number stays a real number`);
    check(r.peak < 0.999, `${label}: the springs never bottom out (deepest squash ${pct(r.peak)} of travel)`);
    check(r.lowestCorner > 0, `${label}: the hull corners never touch the sand (lowest ${r.lowestCorner.toFixed(2)} m above it)`);
    check(r.leftGround <= 1, `${label}: it leaves the ground again at most once (${r.leftGround} times)`);
    check(r.bounce < 0.15, `${label}: any bounce is under 0.15 m (${r.bounce.toFixed(3)} m)`);
    check(
      r.vyAt2s !== null && Math.abs(r.vyAt2s) < 0.1 && r.vyAfter2s < 0.1,
      `${label}: vertical speed is under 0.1 m/s from 2 s after touchdown (${r.vyAt2s === null ? 'never touched down' : Math.abs(r.vyAt2s).toFixed(3)} m/s at 2 s, at most ${r.vyAfter2s.toFixed(3)} after)`,
    );
    check(!!r.landing, `${label}: a vehicle:landing event fires`);
    if (r.landing) {
      const off = Math.abs(r.landing.impactSpeed / expected - 1);
      check(off <= 0.1, `${label}: impactSpeed ${r.landing.impactSpeed.toFixed(2)} m/s is within 10% of the expected ${expected.toFixed(2)} (${pct(off)} off)`);
    }
  }
  check(results[6].peak >= 0.85, `the 6 m drop uses 85-100% of the travel (${pct(results[6].peak)})`);
  check(results[6].peak > results[2].peak, 'a higher drop squashes the springs deeper');

  // Pictures: the deepest squash of the 6 m drop (from the side and the front), and the skiff settled a moment later.
  await page.evaluate(() => window.__erg.advance(3));
  const shown = await drop(6, 4, true);
  check(shown.reachedPeak, `found the moment of deepest squash for the pictures (${pct(shown.peak)} of travel)`);
  await screenshot('deepest-squash-side', { view: [10, 0.4, 0] }); // a low view, so the gap between hull and sand shows
  await screenshot('deepest-squash-front', { view: [0, 0.8, -10] });
  await pause(); // un-pause
  await page.evaluate(() => window.__erg.advance(2.5));
  await pause();
  await screenshot('settled-side', { view: [10, 0.4, 0] });
  await pause();
}
