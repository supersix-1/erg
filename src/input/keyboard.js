// Keyboard controls. Keys are on/off, but driving feels better with smooth values,
// so each control ramps up over a moment (tuning.input.keyboardRamp) instead of
// snapping straight to full.
import { approach } from '../core/math.js';

// Which key does what. `code` names are physical key positions, so WASD works
// on any keyboard layout.
const HELD = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'],
};
const PRESSED = {
  KeyR: 'action:reset',
  KeyC: 'action:camera',
  Escape: 'action:pause',
  KeyF: 'action:toggleFps',
  Backquote: 'action:toggleDebug',
};

/**
 * Pure ramping step, exported so it can be tested without a browser.
 * @param {{throttle: number, brake: number, steer: number}} state  Smoothed values (changed in place).
 * @param {{throttle: boolean, brake: boolean, left: boolean, right: boolean}} held
 * @param {number} dt Seconds.
 * @param {number} ramp Seconds from zero to full.
 */
export function rampKeys(state, held, dt, ramp) {
  const maxDelta = ramp > 0 ? dt / ramp : 1;
  state.throttle = approach(state.throttle, held.throttle ? 1 : 0, maxDelta);
  state.brake = approach(state.brake, held.brake ? 1 : 0, maxDelta);
  state.steer = approach(state.steer, (held.right ? 1 : 0) - (held.left ? 1 : 0), maxDelta);
  return state;
}

/**
 * @param {import('../types.js').Game} game
 * @returns {import('./input.js').InputSource}
 */
export function createKeyboard(game) {
  const down = new Set();
  const smooth = { throttle: 0, brake: 0, steer: 0 };
  const isHeld = (name) => HELD[name].some((code) => down.has(code));

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    down.add(e.code);
    if (PRESSED[e.code]) game.events.emit(PRESSED[e.code]);
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); // stop the page scrolling
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear()); // don't get stuck accelerating if the window loses focus

  return {
    name: 'keyboard',
    read(dt) {
      rampKeys(
        smooth,
        { throttle: isHeld('throttle'), brake: isHeld('brake'), left: isHeld('left'), right: isHeld('right') },
        dt,
        game.tuning.input.keyboardRamp,
      );
      return { throttle: smooth.throttle, brake: smooth.brake, steer: smooth.steer, handbrake: isHeld('handbrake') };
    },
  };
}
