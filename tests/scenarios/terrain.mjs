// Endless terrain: drive a long way, straight and then weaving, and check the sand keeps up.
//
// While driving, after every single physics tick we record how many vertices (corner points of
// the mesh) and squares of sand are on screen, and every third of a second we check that the
// ground around the vehicle is covered by exactly one square everywhere: no holes to see sky
// through, no two squares drawn on top of each other. Afterwards we park and check that everything
// settles, and look at the meshes themselves.
//
// The driving loops run inside the page in one go (many calls from here would each let the slow
// software-drawn frames in between, and the test would take minutes).
//
// Pictures: terrain-chase.png (the normal view) and terrain-above.png (120 m up, so the whole
// neighbourhood of squares can be seen at once).

export const query = 'webgl=1&seed=1';

const MAX_VERTICES = 400000;
// A frame that built squares "overran" if it spent this long building. A single overrun can be the
// machine itself pausing the browser (a garbage-collection pause, or the operating system giving
// the processor to something else mid-build), so the check is that overruns are rare, not that
// there is never one. A builder that really spends too long makes overruns common.
const MAX_BUILD_MS = 6;
const MAX_OVERRUN_SHARE = 0.01; // at most 1 in 100 frames that built something may overrun
const HARD_LIMIT_MS = 50; // ...and no frame may ever come close to a visible hitch of this size
const MAX_SQUARES = 400;

/**
 * Runs inside the page (so it must not use anything from this file). `job.kind` picks what to do:
 *   'coverage'  is every spot around the vehicle covered by exactly one drawn square?
 *   'drive'     tick the game for job.seconds with the keys in job.keys held (and, if job.weave is
 *               set, steering left and right in turns of that many seconds), watching the numbers.
 *   'meshes'    are the meshes built the way the task asks?
 */
function inspect(job) {
  const g = window.__erg.game;
  const root = g.scene.getObjectByName('terrain');

  function coverage() {
    const shown = root.children.filter((m) => m.visible).map((m) => m.userData);
    const p = g.vehicle.position;
    const spots = 400;
    let wrong = 0;
    for (let i = 0; i < spots; i++) {
      // A spiral of test spots from the vehicle out to 1500 m.
      const r = 1500 * Math.sqrt((i + 0.5) / spots);
      const a = i * 2.399963;
      const x = p.x + r * Math.cos(a);
      const z = p.z + r * Math.sin(a);
      let covering = 0;
      for (const c of shown) if (x >= c.x && x < c.x + c.size && z >= c.z && z < c.z + c.size) covering++;
      if (covering !== 1) wrong++;
    }
    const under = shown.find((c) => p.x >= c.x && p.x < c.x + c.size && p.z >= c.z && p.z < c.z + c.size);
    return { wrong, spots, underSize: under ? under.size : null, minCell: g.tuning.terrain.minCell };
  }

  if (job.kind === 'coverage') return coverage();

  if (job.kind === 'drive') {
    const press = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    const release = (code) => window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    const start = g.vehicle.position.clone();
    const result = { worstVertices: 0, worstCells: 0, badSpots: 0, badUnder: 0, checks: 0, distance: 0, maxBuildMs: 0, buildFrames: 0, overruns: 0 };
    for (const code of job.keys) press(code);
    let steering = null;
    const ticks = Math.round(job.seconds * 60);
    for (let tick = 1; tick <= ticks; tick++) {
      if (job.weave) {
        const leg = Math.floor((tick - 1) / (job.weave * 60));
        const want = leg % 2 === 0 ? 'KeyD' : 'KeyA';
        if (want !== steering) {
          if (steering) release(steering);
          press(want);
          steering = want;
        }
      }
      window.__erg.advance(1 / 60); // exactly one physics tick
      const s = g.terrainStats;
      if (s.vertices > result.worstVertices) result.worstVertices = s.vertices;
      if (s.built > 0) {
        result.buildFrames++;
        if (s.buildMs >= job.overrunMs) result.overruns++;
      }
      if (s.cells > result.worstCells) result.worstCells = s.cells;
      if (tick % 20 === 0) {
        const c = coverage();
        result.badSpots += c.wrong;
        if (c.underSize !== c.minCell) result.badUnder++;
        result.checks++;
      }
    }
    if (steering) release(steering);
    if (!job.keepKeys) for (const code of job.keys) release(code);
    result.distance = Math.hypot(g.vehicle.position.x - start.x, g.vehicle.position.z - start.z);
    result.maxBuildMs = g.terrainStats.maxBuildMs;
    result.position = [g.vehicle.position.x, g.vehicle.position.z];
    result.cells = g.terrainStats.cells;
    return result;
  }

  if (job.kind === 'park') {
    // Really stop: brake and handbrake (Space) until the vehicle is still (at most 30 s), then
    // keep the handbrake on for job.seconds more, ticking, so nothing is moving while the sand
    // builder catches up. The handbrake matters because the real dunes (task T1) have faces
    // steeper than the 16 degrees a parked skiff can hold by itself.
    const press = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    press('KeyS');
    press('Space');
    for (let tick = 0; tick < 30 * 60 && Math.abs(g.vehicle.speed) > 0.2; tick++) window.__erg.advance(1 / 60);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' }));
    const ticks = Math.round(job.seconds * 60);
    for (let tick = 0; tick < ticks; tick++) window.__erg.advance(1 / 60);
    return { speed: g.vehicle.speed };
  }

  if (job.kind === 'meshes') {
    let noShadow = 0;
    let sphereMisses = 0;
    let heightMisses = 0;
    let checkedHeights = 0;
    let meshes = 0;
    const verts = Math.round(g.tuning.terrain.cellVerts);
    for (const m of root.children) {
      if (!m.visible) continue;
      meshes++;
      if (!m.receiveShadow) noShadow++;
      const pos = m.geometry.attributes.position;
      const sphere = m.geometry.boundingSphere;
      for (let i = 0; i < pos.count; i++) {
        const dx = pos.getX(i) - sphere.center.x;
        const dy = pos.getY(i) - sphere.center.y;
        const dz = pos.getZ(i) - sphere.center.z;
        if (Math.hypot(dx, dy, dz) > sphere.radius + 1e-3) sphereMisses++;
      }
      // Grid points (not skirt points) must sit exactly on the height the rest of the game uses.
      for (const i of [0, verts - 1, Math.floor((verts * verts) / 2), verts * verts - 1]) {
        const x = m.position.x + pos.getX(i);
        const z = m.position.z + pos.getZ(i);
        checkedHeights++;
        if (Math.abs(g.terrain.heightAt(x, z) - pos.getY(i)) > 1e-4) heightMisses++;
      }
    }
    return { meshes, noShadow, sphereMisses, heightMisses, checkedHeights };
  }
  throw new Error(`unknown job ${job.kind}`);
}

export async function run({ page, check, snapshot, screenshot }) {
  const start = await snapshot();
  check(start.terrain && start.terrain.cells > 100, `terrain starts with squares on screen (${start.terrain?.cells})`);
  check(start.terrain.pending === 0, 'everything wanted is built before the first frame');
  let coverage = await page.evaluate(inspect, { kind: 'coverage' });
  check(coverage.wrong === 0, `at the start, all ${coverage.spots} test spots are covered by exactly one square (${coverage.wrong} wrong)`);
  check(coverage.underSize === coverage.minCell, `the square under the vehicle is the smallest size (${coverage.underSize} m)`);

  // 1. Straight ahead for 60 seconds.
  const straight = await page.evaluate(inspect, { kind: 'drive', seconds: 60, keys: ['KeyW'], keepKeys: true, overrunMs: MAX_BUILD_MS });
  console.log(
    `      straight, 60 s: ${straight.distance.toFixed(0)} m, up to ${straight.worstCells} squares and ` +
      `${straight.worstVertices} vertices, slowest frame ${straight.maxBuildMs.toFixed(2)} ms`,
  );
  check(straight.distance > 300, `the vehicle really drove a long way (${straight.distance.toFixed(0)} m)`);

  // Pictures while still driving: the normal chase view, then 120 m straight up.
  await screenshot('chase');
  await screenshot('above', { view: [0, 120, 1] });

  // 2. Weaving left and right for another 60 seconds: 1.5 s of steering one way, then the other,
  //    so the vehicle keeps making progress while it is always turning.
  const weave = await page.evaluate(inspect, { kind: 'drive', seconds: 60, keys: ['KeyW'], weave: 1.5, overrunMs: MAX_BUILD_MS });
  console.log(
    `      weaving, 60 s: ${weave.distance.toFixed(0)} m, up to ${weave.worstCells} squares and ` +
      `${weave.worstVertices} vertices, slowest frame so far ${weave.maxBuildMs.toFixed(2)} ms`,
  );
  check(weave.distance > 100, `the vehicle kept travelling while weaving (${weave.distance.toFixed(0)} m)`);

  const final = await snapshot();
  const worstVertices = Math.max(straight.worstVertices, weave.worstVertices);
  const worstCells = Math.max(straight.worstCells, weave.worstCells);
  const buildFrames = straight.buildFrames + weave.buildFrames;
  const overruns = straight.overruns + weave.overruns;
  console.log(`      building frames: ${buildFrames}, of which ${overruns} reached ${MAX_BUILD_MS} ms (slowest ${final.terrain.maxBuildMs.toFixed(2)} ms)`);
  check(
    overruns <= buildFrames * MAX_OVERRUN_SHARE,
    `at most ${MAX_OVERRUN_SHARE * 100}% of frames that built squares reached ${MAX_BUILD_MS} ms (${overruns} of ${buildFrames})`,
  );
  check(final.terrain.maxBuildMs < HARD_LIMIT_MS, `no frame spent ${HARD_LIMIT_MS} ms or more building squares (slowest ${final.terrain.maxBuildMs.toFixed(2)} ms)`);
  check(worstVertices < MAX_VERTICES, `the squares never used ${MAX_VERTICES} vertices (most ${worstVertices})`);
  check(worstCells <= MAX_SQUARES, `never more than ${MAX_SQUARES} squares on screen (most ${worstCells})`);
  const checks = straight.checks + weave.checks;
  const badSpots = straight.badSpots + weave.badSpots;
  check(badSpots === 0, `no hole and no double layer around the vehicle in ${checks} checks while driving (${badSpots} wrong spots)`);
  check(straight.badUnder + weave.badUnder === 0, 'the square under the vehicle was always the smallest size');

  // 3. Park. Everything should settle: nothing left to build, no holes.
  const stillness = await page.evaluate(inspect, { kind: 'park', seconds: 2 });
  const parked = await snapshot();
  check(Math.abs(stillness.speed) < 0.2, `the vehicle really is parked (${stillness.speed.toFixed(2)} m/s)`);
  check(parked.terrain.pending === 0, `after parking nothing is left to build (${parked.terrain.pending} waiting)`);
  coverage = await page.evaluate(inspect, { kind: 'coverage' });
  check(coverage.wrong === 0, `parked: all ${coverage.spots} test spots are covered by exactly one square (${coverage.wrong} wrong)`);

  // 4. The meshes themselves.
  const meshes = await page.evaluate(inspect, { kind: 'meshes' });
  check(meshes.noShadow === 0, `all ${meshes.meshes} squares receive shadows`);
  check(meshes.sphereMisses === 0, `every square's bounding sphere holds all of its points (${meshes.sphereMisses} outside)`);
  check(meshes.heightMisses === 0, `vertex heights match terrain.heightAt (${meshes.checkedHeights} checked, ${meshes.heightMisses} off)`);
}
