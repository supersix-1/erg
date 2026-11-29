# Scenarios

A scenario is a small script that drives the real game in an invisible browser and
checks that one feature works. `npm run smoke` runs every `.mjs` file in this folder,
each on a fresh page. The task that builds a feature adds the scenario that proves it.

Copy this to start a new one (`tests/scenarios/my-feature.mjs`):

```js
// Optional. URL options for this scenario. Always keep webgl=1 (cloud machines cannot draw WebGPU).
export const query = 'webgl=1&seed=1';

export async function run({ page, check, advance, snapshot, screenshot }) {
  await page.keyboard.down('KeyW'); // hold throttle
  await advance(5); // fast-forward 5 seconds of game time
  await page.keyboard.up('KeyW');

  const s = await snapshot(); // see src/debug/hooks.js for what is in here
  check(s.vehicle.speed > 5, `picks up speed (${s.vehicle.speed.toFixed(1)} m/s)`);

  await screenshot('after-5s'); // saved to artifacts/my-feature-after-5s.png — open it and look
  await screenshot('side', { view: [8, 2, 0] }); // same, looking at the vehicle from 8 m to its right
}
```

Rules:

- Useful URL options: `flat=1` (perfectly level sand, for physics checks), `seed=N`,
  `quality=low|medium|high`, `debug=1` (tuning panel open).
- `check(condition, message)` records a pass or a fail. Any fail makes `npm run smoke` fail.
- Use `advance(seconds)` instead of waiting in real time. The invisible browser draws only
  a few frames per second, but `advance` always simulates exactly 60 ticks per second.
- If your check needs a value the snapshot does not have, add it to `snapshot()` in
  `src/debug/hooks.js` (add fields only; never rename or remove one).
- Look at the saved pictures yourself. A passing check does not prove it looks right.
