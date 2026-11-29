// The chase camera in the real game: drive, turn and stop, and make sure that the camera stays
// above the sand, a sensible distance away, with the vehicle in the picture. Saves pictures
// at rest, at speed, mid-turn and after stopping (open them in artifacts/ and look).
export const query = 'webgl=1&seed=1';

export async function run({ page, check, advance, snapshot, screenshot }) {
  // Remember every "camera:mode" announcement, to prove the camera button is wired up.
  await page.evaluate(() => {
    window.__cameraModes = [];
    window.__erg.game.events.on('camera:mode', (e) => window.__cameraModes.push(e.name));
  });

  /** Where the camera is, and where the vehicle lands on the screen, right now. */
  const measure = () =>
    page.evaluate(() => {
      const g = window.__erg.game;
      g.camera.updateMatrixWorld(true); // the projection below needs an up-to-date camera
      const cam = g.camera.position;
      const car = g.vehicle.position;
      const onScreen = car.clone().project(g.camera); // x and y run -1..1 across the picture
      // Angle between where the nose points and the direction the camera looks (flattened).
      const nose = { x: 0, z: -1 };
      const q = g.vehicle.quaternion;
      nose.x = -2 * (q.x * q.z + q.w * q.y);
      nose.z = -(1 - 2 * (q.x * q.x + q.y * q.y));
      const look = { x: car.x - cam.x, z: car.z - cam.z };
      const lagRad = Math.abs(
        Math.atan2(nose.x * look.z - nose.z * look.x, nose.x * look.x + nose.z * look.z),
      );
      return {
        mode: g.cameraRig.mode,
        speed: g.vehicle.speed,
        fov: g.camera.fov,
        distance: cam.distanceTo(car),
        aboveSand: cam.y - g.terrain.heightAt(cam.x, cam.z),
        minClearance: g.tuning.camera.minClearance,
        screen: [onScreen.x, onScreen.y, onScreen.z],
        lagDeg: (lagRad * 180) / Math.PI,
      };
    });

  /** The standard checks, run at every stage. */
  function looksRight(m, stage) {
    check(m.mode === 'chase', `${stage}: chase camera is in use`);
    check(
      m.aboveSand >= m.minClearance - 1e-6,
      `${stage}: camera is above the sand (${m.aboveSand.toFixed(2)} m clear, needs ${m.minClearance})`,
    );
    check(m.distance >= 4 && m.distance <= 25, `${stage}: camera is 4 to 25 m from the vehicle (${m.distance.toFixed(1)} m)`);
    const [x, y, z] = m.screen;
    check(
      Math.abs(x) < 1 && Math.abs(y) < 1 && z > -1 && z < 1,
      `${stage}: the vehicle is inside the picture (screen ${x.toFixed(2)}, ${y.toFixed(2)})`,
    );
  }

  // At rest, right behind the vehicle.
  await advance(1);
  const rest = await measure();
  looksRight(rest, 'at rest');
  await screenshot('rest');

  // Flat out in a straight line: the camera backs off and the picture widens.
  await page.keyboard.down('KeyW');
  await advance(5);
  const fast = await measure();
  looksRight(fast, 'at speed');
  check(fast.speed > 10, `really at speed (${fast.speed.toFixed(1)} m/s)`);
  check(fast.distance > rest.distance + 2, `camera pulls back with speed (${rest.distance.toFixed(1)} m -> ${fast.distance.toFixed(1)} m)`);
  check(fast.fov > rest.fov + 4, `picture widens with speed (${rest.fov.toFixed(0)} -> ${fast.fov.toFixed(0)} degrees)`);
  await screenshot('speed');

  // Steer hard to the right: the camera swings round behind with some lag.
  await page.keyboard.down('KeyD');
  await advance(1.2);
  const turning = await measure();
  looksRight(turning, 'mid-turn');
  check(turning.lagDeg > 1.5, `camera lags the turn, so the side of the vehicle shows (${turning.lagDeg.toFixed(1)} degrees off the nose)`);
  await screenshot('turn');

  // Straighten up, brake to a stop, and let everything settle.
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  for (let i = 0; i < 40 && (await snapshot()).vehicle.speed > 0.5; i++) await advance(0.25);
  // Hold the handbrake (Space) from here on. The real dunes (task T1) have faces steeper than the
  // 16 degrees a parked skiff can hold on its own, and without it the skiff would roll away while
  // we measure "after stopping".
  await page.keyboard.down('Space');
  await page.keyboard.up('KeyS');
  await advance(4);
  const stopped = await measure();
  looksRight(stopped, 'after stopping');
  check(Math.abs(stopped.speed) < 3, `really stopped (${stopped.speed.toFixed(1)} m/s)`);
  check(stopped.distance < fast.distance - 2, `camera comes back in when you stop (${fast.distance.toFixed(1)} m -> ${stopped.distance.toFixed(1)} m)`);
  await screenshot('stopped');
  await page.keyboard.up('Space');

  // The camera button works. (Only the chase view exists until task C3 adds the others.)
  await page.keyboard.press('KeyC');
  const afterButton = await page.evaluate(() => ({ names: window.__cameraModes, mode: window.__erg.game.cameraRig.mode }));
  check(afterButton.names.length === 1, 'pressing C announces camera:mode');
  check(afterButton.names[0] === afterButton.mode, `the announcement names the mode now in use (${afterButton.mode})`);
}
