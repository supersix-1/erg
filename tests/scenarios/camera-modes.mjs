// The extra camera views and the landing shake, in the real game.
//
//   - Pressing C three times visits three different views (cinematic, orbit, chase) and ends back on chase.
//   - In every view the camera stays above the sand, parked and while driving flat out over the dunes,
//     and the vehicle is in the picture.
//   - The orbit view really does answer to a mouse drag and the wheel.
//   - A real hard landing shakes the picture (it tilts), the shake dies away, and nothing shakes when
//     the player has switched shake off.
// Saves a picture of each view (open them in artifacts/ and look).
export const query = 'webgl=1&seed=1';

export async function run({ page, check, advance, screenshot }) {
  await page.evaluate(() => {
    window.__cameraModes = [];
    window.__erg.game.events.on('camera:mode', (e) => window.__cameraModes.push(e.name));
  });

  /** Where the camera is and what it sees, right now. */
  const measure = () =>
    page.evaluate(() => {
      const g = window.__erg.game;
      g.camera.updateMatrixWorld(true); // the projection below needs an up-to-date camera
      const cam = g.camera.position;
      const car = g.vehicle.position;
      const onScreen = car.clone().project(g.camera); // x and y run -1..1 across the picture
      return {
        mode: g.cameraRig.mode,
        distance: cam.distanceTo(car),
        aboveSand: cam.y - g.terrain.heightAt(cam.x, cam.z),
        screen: [onScreen.x, onScreen.y, onScreen.z],
        // Compass-style angle of the camera round the vehicle, in degrees.
        angle: (Math.atan2(cam.x - car.x, cam.z - car.z) * 180) / Math.PI,
        height: cam.y - car.y,
      };
    });

  /** The least clearance any view must keep over the sand, per view. */
  const needed = await page.evaluate(() => {
    const c = window.__erg.game.tuning.camera;
    return { chase: c.minClearance, cinematic: c.cineMinClearance, orbit: c.orbitMinClearance };
  });

  /** Run the game on in quarter-second steps, noting the lowest the camera got above the sand. */
  const sweep = (seconds) =>
    page.evaluate((s) => {
      const g = window.__erg.game;
      let lowest = Infinity;
      let offScreen = 0;
      for (let i = 0; i < s * 4; i++) {
        window.__erg.advance(0.25);
        g.camera.updateMatrixWorld(true);
        const cam = g.camera.position;
        lowest = Math.min(lowest, cam.y - g.terrain.heightAt(cam.x, cam.z));
        const p = g.vehicle.position.clone().project(g.camera);
        if (Math.abs(p.x) >= 1 || Math.abs(p.y) >= 1 || p.z <= -1 || p.z >= 1) offScreen++;
      }
      return { lowest, offScreen, speed: g.vehicle.speed };
    }, seconds);

  const inPicture = (m) => Math.abs(m.screen[0]) < 1 && Math.abs(m.screen[1]) < 1 && m.screen[2] > -1 && m.screen[2] < 1;
  const summary = (m) => `${m.mode}, ${m.aboveSand.toFixed(2)} m above sand, ${m.distance.toFixed(1)} m away`;

  // --- Press C three times, parked ----------------------------------------------------------
  await page.keyboard.down('Space'); // handbrake: steep dune faces would roll a parked skiff away
  await advance(2);
  const start = await measure();
  check(start.mode === 'chase', 'starts on the chase view');
  check(start.aboveSand >= needed.chase - 1e-6, `chase: above the sand (${summary(start)})`);
  check(inPicture(start), 'chase: the vehicle is in the picture');
  await screenshot('1-chase');

  const visits = [];
  for (const [name, label] of [['cinematic', '2-cinematic'], ['orbit', '3-orbit'], ['chase', '4-chase-again']]) {
    await page.keyboard.press('KeyC');
    await advance(1.5);
    const m = await measure();
    visits.push(m.mode);
    check(m.mode === name, `C moves on to the ${name} view (now ${m.mode})`);
    check(m.aboveSand >= needed[name] - 1e-6, `${name}: above the sand (${summary(m)})`);
    check(inPicture(m), `${name}: the vehicle is in the picture (screen ${m.screen[0].toFixed(2)}, ${m.screen[1].toFixed(2)})`);
    await screenshot(label);
  }
  const announced = await page.evaluate(() => [...window.__cameraModes]);
  check(
    announced.length === 3 && new Set(announced).size === 3 && announced[2] === 'chase',
    `three presses announce three different views and end on chase (${announced.join(', ')})`,
  );
  check(new Set(visits).size === 3, 'the three views are really three different views');

  // --- The orbit view answers to the mouse ----------------------------------------------------
  await page.keyboard.press('KeyC'); // cinematic
  await page.keyboard.press('KeyC'); // orbit
  await advance(1);
  const before = await measure();
  check(before.mode === 'orbit', 'back in the orbit view');
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(790, 360, { steps: 12 }); // 150 px to the right
  await page.mouse.up();
  await advance(1);
  const turned = await measure();
  let swing = turned.angle - before.angle;
  swing = ((((swing + 180) % 360) + 360) % 360) - 180; // the short way round
  check(swing < -30 && swing > -60, `dragging right circles the camera round the vehicle (${swing.toFixed(0)} degrees, expected about -45)`);
  check(Math.abs(turned.distance - before.distance) < 0.5, 'circling keeps the distance');
  await screenshot('5-orbit-dragged');

  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(640, 410, { steps: 8 }); // 50 px down: look from higher up
  await page.mouse.up();
  await advance(1);
  const higher = await measure();
  check(higher.height > turned.height + 1, `dragging down raises the camera (${turned.height.toFixed(1)} m -> ${higher.height.toFixed(1)} m above the vehicle)`);

  await page.mouse.wheel(0, -400); // wheel forward: zoom in
  await advance(1);
  const closer = await measure();
  check(closer.distance < higher.distance * 0.7, `the wheel zooms in (${higher.distance.toFixed(1)} m -> ${closer.distance.toFixed(1)} m)`);
  await page.mouse.wheel(0, 900); // wheel back: zoom out
  await advance(1);
  const farther = await measure();
  check(farther.distance > closer.distance * 1.5, `the wheel zooms out (${closer.distance.toFixed(1)} m -> ${farther.distance.toFixed(1)} m)`);
  await screenshot('6-orbit-zoomed-out');

  // Drag the camera right down to the sand: it must stay above it.
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(640, 0, { steps: 20 });
  await page.mouse.up();
  await page.mouse.wheel(0, -3000); // and right in
  await advance(1.5);
  const lowest = await measure();
  check(lowest.aboveSand >= needed.orbit - 1e-6, `orbit dragged low and close stays above the sand (${summary(lowest)})`);
  await screenshot('7-orbit-low');

  // Mouse drags outside the orbit view must do nothing (they must not break the chase view).
  await page.keyboard.press('KeyC'); // chase
  await advance(1);
  const chaseAgain = await measure();
  check(chaseAgain.mode === 'chase', 'C from orbit goes back to chase');
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(900, 300, { steps: 6 });
  await page.mouse.up();
  await page.mouse.wheel(0, -500);
  await advance(1);
  const unchanged = await measure();
  check(Math.abs(unchanged.distance - chaseAgain.distance) < 0.05, 'dragging and the wheel do nothing in the chase view');

  // --- Every view, flat out over the dunes -----------------------------------------------------
  await page.keyboard.up('Space');
  await page.keyboard.down('KeyW');
  await advance(3); // get up to speed first
  for (const [name, label] of [['chase', 'speed-1-chase'], ['cinematic', 'speed-2-cinematic'], ['orbit', 'speed-3-orbit']]) {
    if (name !== 'chase') await page.keyboard.press('KeyC');
    const drive = await sweep(3);
    const m = await measure();
    check(m.mode === name, `driving in the ${name} view`);
    check(drive.speed > 8, `${name}: really moving (${drive.speed.toFixed(1)} m/s)`);
    check(drive.lowest >= needed[name] - 1e-6, `${name} at speed: never lower than ${needed[name]} m over the sand (lowest ${drive.lowest.toFixed(2)} m)`);
    check(drive.offScreen === 0, `${name} at speed: the vehicle stays in the picture (${drive.offScreen} of 12 looks missed)`);
    await screenshot(label);
  }
  await page.keyboard.press('KeyC'); // back to chase for the shake test
  check((await measure()).mode === 'chase', 'ends on the chase view again');

  // --- Landing shake ----------------------------------------------------------------------------
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  await advance(6);
  await page.keyboard.up('KeyS');
  await page.keyboard.down('Space');
  await advance(2);

  /** How far the picture is tilted, as the sideways slope of the camera's right-hand direction. 0 means level. */
  const dropAndWatch = (seconds) =>
    page.evaluate((s) => {
      const g = window.__erg.game;
      const out = { landings: [], maxTilt: 0, peakAtLanding: 0 };
      const stop = g.events.on('vehicle:landing', (e) => {
        out.landings.push(e.impactSpeed);
        out.peakAtLanding = Math.max(out.peakAtLanding, g.cameraShake.trauma); // after the shake's own listener has run
      });
      g.events.emit('vehicle:place', { lift: 6, speed: 0 }); // drop it from 6 m: a hard landing
      for (let i = 0; i < s * 20; i++) {
        window.__erg.advance(0.05);
        const q = g.camera.quaternion;
        out.maxTilt = Math.max(out.maxTilt, Math.abs(2 * (q.x * q.y + q.w * q.z)));
      }
      stop();
      out.troubleLeft = g.cameraShake.trauma;
      return out;
    }, seconds);

  // First, a quiet look: the picture is level when nothing is happening.
  const quiet = await page.evaluate(() => {
    const g = window.__erg.game;
    let maxTilt = 0;
    for (let i = 0; i < 20; i++) {
      window.__erg.advance(0.05);
      const q = g.camera.quaternion;
      maxTilt = Math.max(maxTilt, Math.abs(2 * (q.x * q.y + q.w * q.z)));
    }
    return { maxTilt, trauma: g.cameraShake.trauma };
  });
  check(quiet.maxTilt < 1e-4 && quiet.trauma === 0, `no shake while parked (tilt ${quiet.maxTilt.toExponential(1)})`);

  const hit = await dropAndWatch(1.2);
  check(hit.landings.length >= 1, `the drop ends in a landing (${hit.landings.map((v) => v.toFixed(1)).join(', ')} m/s)`);
  check(hit.peakAtLanding > 0.5, `a hard landing adds a lot of trauma (${hit.peakAtLanding.toFixed(2)})`);
  check(hit.maxTilt > 0.003, `the picture tilts during the shake (sideways slope ${hit.maxTilt.toFixed(4)})`);
  await advance(3);
  const calm = await page.evaluate(() => window.__erg.game.cameraShake.trauma);
  check(calm === 0, `the shake dies away (trauma ${calm})`);

  // The player's setting turns it all off.
  await page.evaluate(() => window.__erg.game.settings.set('cameraShake', false));
  const off = await dropAndWatch(1.2);
  check(off.landings.length >= 1, 'the second drop also lands');
  check(off.peakAtLanding === 0 && off.troubleLeft === 0, 'with shake off, a landing adds no trauma');
  check(off.maxTilt < 1e-6, `with shake off, the picture stays level (tilt ${off.maxTilt.toExponential(1)})`);
  await page.keyboard.up('Space');
}
