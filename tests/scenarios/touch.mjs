// Rough touch controls: the gas pedal drives, dragging on the left steers,
// and both work at the same time (two thumbs).
export const query = 'webgl=1&seed=1&flat=1&touch=1';

/** Pretend a finger did something at a point on the screen. */
function finger(page, selector, type, id, x, y) {
  return page.evaluate(
    ([sel, eventType, pointerId, clientX, clientY]) => {
      const target = document.querySelector(sel);
      target.dispatchEvent(
        new PointerEvent(eventType, { pointerId, pointerType: 'touch', clientX, clientY, bubbles: true, isPrimary: pointerId === 1 }),
      );
    },
    [selector, type, id, x, y],
  );
}

export async function run({ page, check, advance, snapshot, screenshot }) {
  const boxes = await page.evaluate(() =>
    ['.gas', '.brake', '.steer', '.reset'].map((sel) => {
      const r = document.querySelector(`#touch ${sel}`).getBoundingClientRect();
      return { sel, left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight };
    }),
  );
  check(
    boxes.every((b) => b.left >= 0 && b.top >= 0 && b.right <= b.w && b.bottom <= b.h && b.right > b.left),
    'all touch controls are on screen',
  );

  const start = await snapshot();
  await finger(page, '#touch .gas', 'pointerdown', 1, 1200, 600);
  await advance(3);
  const straight = await snapshot();
  const forward = start.vehicle.position[2] - straight.vehicle.position[2];
  check(forward > 10, `pressing GAS drives forward (${forward.toFixed(1)} m in 3 s)`);
  check(Math.abs(straight.vehicle.position[0] - start.vehicle.position[0]) < 0.5, 'no steering without a steering thumb');

  // Second finger: land on the left, drag right, while the first is still on the gas.
  await finger(page, '#touch .steer', 'pointerdown', 2, 200, 400);
  await finger(page, '#touch .steer', 'pointermove', 2, 320, 400);
  await advance(1);
  await screenshot('driving');
  const turned = await snapshot();
  check(turned.vehicle.position[0] - straight.vehicle.position[0] > 2, 'dragging right on the left half steers right, with GAS still held');

  await finger(page, '#touch .steer', 'pointerup', 2, 320, 400);
  await finger(page, '#touch .gas', 'pointerup', 1, 1200, 600);
  await finger(page, '#touch .brake', 'pointerdown', 3, 1000, 600);
  await advance(4);
  await finger(page, '#touch .brake', 'pointerup', 3, 1000, 600);
  const braked = await snapshot();
  check(braked.vehicle.speed < turned.vehicle.speed - 5, `BRAKE slows down (${turned.vehicle.speed.toFixed(1)} -> ${braked.vehicle.speed.toFixed(1)} m/s)`);
}
