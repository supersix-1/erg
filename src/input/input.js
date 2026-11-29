// Gathers what the player is asking for from every device (keyboard, gamepad,
// touch) and publishes one combined answer as game.input. The rest of the game
// reads game.input and never cares which device it came from.
import { clamp } from '../core/math.js';
import { createGamepad } from './gamepad.js';
import { createKeyboard } from './keyboard.js';
import { createTouch } from './touch.js';

/**
 * One input device.
 * @typedef {object} InputSource
 * @property {string} name
 * @property {(dt: number) => (import('../types.js').InputState | null)} read
 *   Current values from this device, or null if it is not in use.
 */

/**
 * Combine devices: for each control, whichever device is pushing hardest wins.
 * Pure function so it can be tested.
 * @param {import('../types.js').InputState} out
 * @param {(import('../types.js').InputState | null)[]} readings
 */
export function mergeInputs(out, readings) {
  out.throttle = 0;
  out.brake = 0;
  out.steer = 0;
  out.handbrake = false;
  for (const r of readings) {
    if (!r) continue;
    out.throttle = Math.max(out.throttle, clamp(r.throttle, 0, 1));
    out.brake = Math.max(out.brake, clamp(r.brake, 0, 1));
    if (Math.abs(r.steer) > Math.abs(out.steer)) out.steer = clamp(r.steer, -1, 1);
    out.handbrake = out.handbrake || !!r.handbrake;
  }
  return out;
}

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createInput(game) {
  const sources = [createKeyboard(game), createGamepad(game), createTouch(game)];
  /** @type {import('../types.js').InputState} */
  const state = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  game.input = state;

  return {
    name: 'input',
    frameStart(dt) {
      mergeInputs(
        state,
        sources.map((s) => s.read(dt)),
      );
    },
  };
}
