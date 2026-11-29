// Smoke test: opens the built game in a real (invisible) browser and checks that it
// starts, drives, and draws without errors. Run it with `npm run smoke` after
// `npm run build`. It saves pictures of what it saw into artifacts/.
//
// It tests the WebGL path, because cloud machines have no graphics card and their
// browsers cannot draw with WebGPU. The same shader code runs on both, but WebGPU
// itself must be checked by eye on a real computer or phone.
//
// Extra checks live in tests/scenarios/*.mjs. Each file there is run on a fresh page;
// see tests/scenarios/README.md for how to write one.
//
// Options:  --webgpu   also try the WebGPU path (only works on a machine with a GPU)
//           --keep     leave the preview server running and print its address
import { mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';

const args = new Set(process.argv.slice(2));
const OUT = 'artifacts';
const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${message}`);
  if (!ok) failures.push(message);
};

if (!existsSync('dist/index.html')) {
  console.error('dist/ is missing. Run `npm run build` first.');
  process.exit(1);
}
await mkdir(OUT, { recursive: true });

const server = await preview({ preview: { port: 4173, strictPort: false, host: '127.0.0.1' }, logLevel: 'silent' });
const base = server.resolvedUrls.local[0];

// A machine without a graphics card needs the software renderer (SwiftShader).
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'],
});

/** Load the game with some URL options and run the standard checks. */
async function run(label, query) {
  console.log(`\n${label}  (${base}?${query})`);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto(`${base}?${query}`);
  const started = await page
    .waitForFunction(() => window.__erg?.ready === true, null, { timeout: 60000 })
    .then(() => true)
    .catch(() => false);
  check(started, 'game starts');
  if (!started) {
    console.log(await page.locator('#boot').textContent());
    await page.close();
    return;
  }

  const before = await page.evaluate(() => window.__erg.snapshot());
  console.log(`      backend: ${before.backend}, quality: ${before.quality}`);
  check(Math.abs(before.vehicle.position[1] - before.vehicle.groundHeight) < 3, 'vehicle starts on the sand');

  // Hold "W" (throttle) for 4 seconds of game time and make sure we moved forward (-Z).
  await page.keyboard.down('KeyW');
  await page.evaluate(() => window.__erg.advance(4));
  await page.keyboard.up('KeyW');
  const after = await page.evaluate(() => window.__erg.snapshot());
  const moved = before.vehicle.position[2] - after.vehicle.position[2];
  check(moved > 20, `holding W drives forward (moved ${moved.toFixed(1)} m in 4 s)`);
  check(after.vehicle.speed > 5, `vehicle picks up speed (${after.vehicle.speed.toFixed(1)} m/s)`);
  check(after.vehicle.position.every(Number.isFinite), 'vehicle position is a real number');
  check(after.camera[1] > after.vehicle.groundHeight, 'camera is above the sand');

  // Let a few real frames draw, then take a picture.
  await page.waitForTimeout(1500);
  const file = `${OUT}/smoke-${label}.png`;
  const png = await page.screenshot({ path: file });
  console.log(`      picture saved: ${file}`);

  // The picture should not be one flat colour (that would mean nothing was drawn).
  const colours = await page.evaluate(async (base64) => {
    const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const probe = new OffscreenCanvas(32, 18);
    const ctx = probe.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, 32, 18);
    const data = ctx.getImageData(0, 0, 32, 18).data;
    const seen = new Set();
    for (let i = 0; i < data.length; i += 4) seen.add(`${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`);
    return seen.size;
  }, png.toString('base64'));
  check(colours > 8, `the frame has a picture in it (${colours} distinct colours)`);

  check(errors.length === 0, `no errors in the browser console${errors.length ? ':\n        ' + errors.join('\n        ') : ''}`);
  await page.close();
}

await run('webgl', 'webgl=1&seed=1');
if (args.has('--webgpu')) await run('webgpu', 'seed=1');

// Scenarios: one file per feature, added by the task that builds the feature.
const scenarioDir = 'tests/scenarios';
const scenarioFiles = existsSync(scenarioDir) ? (await readdir(scenarioDir)).filter((f) => f.endsWith('.mjs')).sort() : [];
for (const fileName of scenarioFiles) {
  const scenario = await import(pathToFileURL(`${scenarioDir}/${fileName}`).href);
  const name = fileName.replace(/\.mjs$/, '');
  const query = scenario.query ?? 'webgl=1&seed=1';
  console.log(`\nscenario ${name}  (?${query})`);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  try {
    await page.goto(`${base}?${query}`);
    await page.waitForFunction(() => window.__erg?.ready === true, null, { timeout: 60000 });
    await scenario.run({
      page,
      check,
      /** Fast-forward the game by this many seconds of game time. */
      advance: (seconds) => page.evaluate((s) => window.__erg.advance(s), seconds),
      /** Read the game's state (see src/debug/hooks.js). */
      snapshot: () => page.evaluate(() => window.__erg.snapshot()),
      /**
       * Save a picture to artifacts/<name>-<label>.png so you can look at it.
       * Pass view: [dx, dy, dz] to look at the vehicle from that offset in metres.
       */
      screenshot: async (label, { view } = {}) => {
        await page.evaluate((v) => (v ? window.__erg.view(...v) : window.__erg.view()), view ?? null);
        await page.waitForTimeout(1200); // let a few real frames draw
        await page.screenshot({ path: `${OUT}/${name}-${label}.png` });
        await page.evaluate(() => window.__erg.view());
      },
    });
  } catch (err) {
    check(false, `scenario ${name} threw: ${err?.message ?? err}`);
  }
  check(errors.length === 0, `no errors in the browser console${errors.length ? ':\n        ' + errors.join('\n        ') : ''}`);
  await page.close();
}

if (args.has('--keep')) {
  console.log(`\nPreview server still running at ${base} (Ctrl+C to stop).`);
} else {
  await browser.close();
  await server.close();
  console.log(failures.length ? `\nSMOKE TEST FAILED (${failures.length})` : '\nSMOKE TEST PASSED');
  process.exit(failures.length ? 1 : 0);
}
