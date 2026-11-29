// Touch-screen controls for phones. NOT BUILT YET: task C5 fills this in.
// See the control table in docs/SPEC.md ("Controls and camera").

/**
 * @param {import('../types.js').Game} _game
 * @returns {import('./input.js').InputSource}
 */
export function createTouch(_game) {
  return {
    name: 'touch',
    read() {
      return null; // null = "this device has nothing to say right now"
    },
  };
}
