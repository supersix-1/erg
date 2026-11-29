// Sand colour and distance haze.
//
// Saves pictures to artifacts/ (open them and look): a chase view and a high one, plus
// a few extra ones used for measuring. Then it measures three things from the pictures:
//   1. The far edge of the world does not show: at the horizon the haze and the sky meet
//      with no visible seam.
//   2. Haze leaves sand near the camera alone but turns distant dunes toward the horizon
//      colour (found by taking the same picture with haze switched off and comparing).
//   3. Crests come out lighter than troughs (same trick, with the sand colour variation
//      switched off).
import { readFile } from 'node:fs/promises';

// ?fps=0 hides the frame counter so it cannot land inside a measured area.
export const query = 'webgl=1&seed=1&fps=0';

const OUT = 'artifacts';
const WIDE = [0, 250, 500]; // camera offset (metres) that sees near sand, far dunes and the horizon
const SKYLINE = [0, 100, 700]; // high enough to see over every dune, so nothing hides the edge of the world

/** Helpers that run inside the browser page (the test runner itself cannot decode pictures). */
function installPageHelpers() {
  const h = (window.__hazeTest = {});

  /** Turn a saved PNG (as base64 text) into raw pixels. */
  h.decode = async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  };

  /** Average colour of a 5x5 block of pixels around (px, py). */
  h.colourAt = (img, px, py) => {
    const sum = [0, 0, 0];
    let n = 0;
    for (let y = py - 2; y <= py + 2; y++) {
      for (let x = px - 2; x <= px + 2; x++) {
        if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
        const i = (y * img.width + x) * 4;
        sum[0] += img.data[i];
        sum[1] += img.data[i + 1];
        sum[2] += img.data[i + 2];
        n++;
      }
    }
    return sum.map((v) => v / n);
  };
  h.luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  h.distance = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;

  /**
   * The screen row for a direction `below` degrees under the horizon, straight ahead of the
   * camera (0 = the horizon itself, the line at infinity level with the camera).
   */
  h.rowBelowHorizon = (below) => {
    const { camera } = window.__erg.game;
    camera.updateMatrixWorld();
    const ahead = camera.getWorldDirection(camera.position.clone());
    ahead.y = 0;
    ahead.normalize();
    const a = (below * Math.PI) / 180;
    const p = camera.position.clone();
    p.addScaledVector(ahead, Math.cos(a) * 100000);
    p.y -= Math.sin(a) * 100000;
    p.project(camera);
    return Math.round((0.5 - p.y * 0.5) * window.innerHeight);
  };

  /**
   * Points on the sand that the camera can really see: where on the screen each one is,
   * how far away, and how high. Used to ask "what colour was the sand at this spot?".
   */
  h.visibleSand = () => {
    const { camera, terrain } = window.__erg.game;
    camera.updateMatrixWorld();
    const eye = camera.position;
    const forward = camera.getWorldDirection(eye.clone());
    const p = eye.clone();
    const found = [];
    for (let x = eye.x - 1000; x <= eye.x + 1000; x += 16) {
      for (let z = eye.z - 1000; z <= eye.z + 1000; z += 16) {
        const y = terrain.heightAt(x, z);
        if ((x - eye.x) * forward.x + (y - eye.y) * forward.y + (z - eye.z) * forward.z <= 0) continue; // behind us
        p.set(x, y, z).project(camera);
        if (Math.abs(p.x) > 0.9 || Math.abs(p.y) > 0.9) continue; // off the edge of the picture
        const px = Math.round((p.x * 0.5 + 0.5) * window.innerWidth);
        const py = Math.round((0.5 - p.y * 0.5) * window.innerHeight);
        if (Math.abs(px - window.innerWidth / 2) < 50 && Math.abs(py - window.innerHeight / 2) < 50) continue; // the skiff
        // Hidden behind a nearer dune? Walk along the line of sight and see if the sand rises above it.
        let hidden = false;
        for (let s = 1; s < 40 && !hidden; s++) {
          const t = s / 40;
          const rayY = eye.y + (y - eye.y) * t;
          hidden = terrain.heightAt(eye.x + (x - eye.x) * t, eye.z + (z - eye.z) * t) > rayY + 0.3;
        }
        if (hidden) continue;
        found.push({ px, py, y, dist: Math.hypot(x - eye.x, y - eye.y, z - eye.z) });
      }
    }
    return found;
  };
}

/** Wait until the page has drawn a few new frames (the invisible browser draws only a few per second). */
function settle(page, frames = 3) {
  return page.evaluate(
    (n) =>
      new Promise((resolve) => {
        const target = window.__erg.game.time.frame + n;
        const poll = () => (window.__erg.game.time.frame >= target ? resolve() : requestAnimationFrame(poll));
        poll();
      }),
    frames,
  );
}

/** Look from a fixed offset, wait for it to be drawn, and save artifacts/haze-<label>.png. Returns the file path. */
async function shoot(page, label, view) {
  await page.evaluate((v) => window.__erg.view(...v), view);
  await settle(page);
  const file = `${OUT}/haze-${label}.png`;
  await page.screenshot({ path: file });
  return file;
}

/** Change tuning values the way a debug-panel slider does. */
function tune(page, changes) {
  return page.evaluate((c) => {
    const { tuning, events } = window.__erg.game;
    for (const [path, value] of Object.entries(c)) {
      const [section, key] = path.split('.');
      tuning[section][key] = value;
      events.emit('tuning:changed', { path, value });
    }
  }, changes);
}

const fileToBase64 = async (file) => (await readFile(file)).toString('base64');

export async function run({ page, check, advance, screenshot }) {
  await page.evaluate(installPageHelpers);

  const setup = await page.evaluate(() => {
    const { scene, tuning } = window.__erg.game;
    return { fogNode: scene.fogNode != null, plainFog: scene.fog != null, atmosphere: { ...tuning.atmosphere }, sand: { ...tuning.sand } };
  });
  check(setup.fogNode && !setup.plainFog, 'the haze is a fog node (the plain built-in fog is gone)');

  // Drive a little so the pictures are not of the starting spot, then freeze the world so
  // that pictures taken a few seconds apart show exactly the same thing.
  await page.keyboard.down('KeyW');
  await advance(3);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => (window.__erg.game.paused = true));

  // The two pictures this task is judged by (open them in artifacts/ and look).
  await screenshot('chase');
  await screenshot('high', { view: [0, 60, 80] });

  // --- 1. The far edge of the world does not show -------------------------------------
  // From 100 m up the sky meets the far end of the sand just below the horizon line. Everything
  // from the horizon down to 5 degrees below it is either sky or sand farther away than the
  // haze can see through, so it must all be one colour per column, the same as the sky just
  // above the horizon. A hard edge would show up as a step.
  const skylineFile = await shoot(page, 'skyline', SKYLINE);
  const rows = await page.evaluate(() => ({
    horizon: window.__hazeTest.rowBelowHorizon(0),
    fiveDegrees: window.__hazeTest.rowBelowHorizon(5),
  }));
  const seam = await page.evaluate(
    async ([b64, { horizon, fiveDegrees }]) => {
      const t = window.__hazeTest;
      const img = await t.decode(b64);
      const above = [];
      for (let x = 0; x < img.width; x += 8) {
        const sum = [0, 0, 0];
        for (let y = horizon - 8; y <= horizon - 3; y++) t.colourAt(img, x, y).forEach((v, i) => (sum[i] += v / 6));
        above.push(sum);
      }
      let worst = 0;
      let worstRow = horizon;
      for (let y = horizon + 3; y <= fiveDegrees; y += 3) {
        let gap = 0;
        above.forEach((ref, i) => (gap += t.distance(t.colourAt(img, i * 8, y), ref)));
        gap /= above.length;
        if (gap > worst) [worst, worstRow] = [gap, y];
      }
      // The sky colour just above the horizon (average over the picture), used by the haze test below.
      const sky = above[0].map((_, c) => above.reduce((s, v) => s + v[c], 0) / above.length);
      return { worst, worstRow, sky };
    },
    [await fileToBase64(skylineFile), rows],
  );
  console.log(`      horizon at row ${rows.horizon}, 5 degrees below at row ${rows.fiveDegrees}; biggest colour step ${seam.worst.toFixed(1)} (row ${seam.worstRow})`);
  check(seam.worst < 8, `no visible line where the far sand meets the sky (biggest colour step ${seam.worst.toFixed(1)} of 255)`);

  // --- 2. Haze: gentle up close, strong far away --------------------------------------
  const hazyFile = await shoot(page, 'wide', WIDE);
  const spots = await page.evaluate(() => window.__hazeTest.visibleSand());
  const hazeOff = { 'atmosphere.hazeDensity': 0, 'atmosphere.hazeEnd': 1000000, 'atmosphere.hazeSolidStart': 999999 };
  await tune(page, hazeOff);
  const clearFile = await shoot(page, 'wide-clear', WIDE);
  const haze = await page.evaluate(
    async ([hazyB64, clearB64, skyColour, spotList]) => {
      const t = window.__hazeTest;
      const hazy = await t.decode(hazyB64);
      const clear = await t.decode(clearB64);
      const mean = (list, f) => (list.length ? list.reduce((s, v) => s + f(v), 0) / list.length : NaN);
      const near = spotList.filter((s) => s.dist < 350); // haze only starts at 120 m, and is thin at first
      const far = spotList.filter((s) => s.dist > 700);
      const change = (s) => t.distance(t.colourAt(hazy, s.px, s.py), t.colourAt(clear, s.px, s.py));
      const fromSky = (img) => (s) => t.distance(t.colourAt(img, s.px, s.py), skyColour);
      return {
        nearCount: near.length,
        farCount: far.length,
        nearChange: mean(near, change),
        farChange: mean(far, change),
        farFromSkyHazy: mean(far, fromSky(hazy)),
        farFromSkyClear: mean(far, fromSky(clear)),
      };
    },
    [await fileToBase64(hazyFile), await fileToBase64(clearFile), seam.sky, spots],
  );
  console.log(
    `      near sand (${haze.nearCount} spots) changes ${haze.nearChange.toFixed(1)}; far dunes (${haze.farCount} spots) change ${haze.farChange.toFixed(1)}; ` +
      `far dunes are ${haze.farFromSkyClear.toFixed(1)} from the horizon colour without haze, ${haze.farFromSkyHazy.toFixed(1)} with it`,
  );
  check(haze.nearCount > 20 && haze.farCount > 20, `the test picture shows near sand and far dunes (${haze.nearCount} and ${haze.farCount} spots)`);
  check(haze.nearChange < 15, `haze barely touches sand near the camera (changes it by ${haze.nearChange.toFixed(1)} of 255)`);
  check(haze.farChange > 15 && haze.farChange > haze.nearChange * 4, `haze changes distant dunes far more (by ${haze.farChange.toFixed(1)} of 255)`);
  check(
    haze.farFromSkyHazy < haze.farFromSkyClear * 0.6,
    'with haze, distant dunes sit much closer to the horizon colour than without it',
  );

  // --- 3. Crests are lighter than troughs ---------------------------------------------
  // Same picture again (haze still off), but with every sand colour set to the middle one.
  const { sand } = setup;
  await tune(page, { 'sand.crestColor': sand.color, 'sand.troughColor': sand.color, 'sand.steepAmount': 0 });
  const flatFile = await shoot(page, 'wide-flatsand', WIDE);
  const colour = await page.evaluate(
    async ([variedB64, flatB64, spotList]) => {
      const t = window.__hazeTest;
      const varied = await t.decode(variedB64);
      const flat = await t.decode(flatB64);
      const byHeight = [...spotList].sort((a, b) => a.y - b.y);
      const group = Math.floor(byHeight.length * 0.15);
      // How much lighter (+) or darker (-) the colour variation made the sand at each spot.
      const lift = (list) => list.reduce((s, p) => s + t.luminance(t.colourAt(varied, p.px, p.py)) - t.luminance(t.colourAt(flat, p.px, p.py)), 0) / list.length;
      const troughs = byHeight.slice(0, group);
      const crests = byHeight.slice(-group);
      return { count: group, trough: lift(troughs), crest: lift(crests), troughHeight: troughs[troughs.length - 1].y, crestHeight: crests[0].y };
    },
    // Reuse the hazy picture's spots: the camera has not moved, so they are still valid. The
    // "varied" picture must have haze off too, so take it fresh.
    [await fileToBase64(clearFile), await fileToBase64(flatFile), spots],
  );
  console.log(
    `      lowest ${colour.count} spots (below ${colour.troughHeight.toFixed(1)} m) change by ${colour.trough.toFixed(1)}; ` +
      `highest ${colour.count} (above ${colour.crestHeight.toFixed(1)} m) change by ${colour.crest.toFixed(1)}`,
  );
  check(colour.crest > 3, `crests come out lighter with the colour variation on (+${colour.crest.toFixed(1)} of 255)`);
  check(colour.trough < -3, `troughs come out darker with the colour variation on (${colour.trough.toFixed(1)} of 255)`);
  check(colour.crest > colour.trough + 6, 'crests are lighter than troughs');
}
