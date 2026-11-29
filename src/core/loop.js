// Fixed-timestep clock. The screen may draw at 30, 60 or 144 frames per second,
// but physics always advances in equal 1/60 s ticks, so handling feels identical
// on every device. This helper works out how many ticks to run for each frame.

export const FIXED_STEP = 1 / 60;

/**
 * @param {object} [opts]
 * @param {number} [opts.step]      Length of one physics tick in seconds.
 * @param {number} [opts.maxSteps]  Most ticks allowed per frame. If the device is too slow
 *   to keep up, the game slows down instead of freezing ("spiral of death" guard).
 */
export function createFixedClock({ step = FIXED_STEP, maxSteps = 5 } = {}) {
  let accumulator = 0;
  return {
    step,
    /**
     * @param {number} frameDt Seconds since the previous frame.
     * @returns {{steps: number, alpha: number}} How many ticks to run now, and how far
     *   (0..1) the leftover time reaches into the next tick (used to draw smoothly).
     */
    advance(frameDt) {
      accumulator += Math.max(0, frameDt);
      let steps = Math.floor(accumulator / step + 1e-9);
      if (steps > maxSteps) {
        steps = maxSteps;
        accumulator = 0; // drop the backlog
      } else {
        accumulator -= steps * step;
        if (accumulator < 0) accumulator = 0;
      }
      return { steps, alpha: accumulator / step };
    },
    reset() {
      accumulator = 0;
    },
  };
}
