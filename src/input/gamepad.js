// Gamepad (controller) controls. NOT BUILT YET: task C4 fills this in.
// See the control table in docs/SPEC.md ("Controls and camera").

/**
 * @param {import('../types.js').Game} _game
 * @returns {import('./input.js').InputSource}
 */
export function createGamepad(_game) {
  return {
    name: 'gamepad',
    read() {
      return null; // null = "this device has nothing to say right now"
    },
  };
}
