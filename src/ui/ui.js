// Menus drawn over the game (title screen, settings, pause).
// NOT BUILT YET: tasks U1 and U2. This empty system only reserves the slot in
// src/systems.js so that work can start without touching shared files.

/** @param {import('../types.js').Game} _game @returns {import('../types.js').System} */
export function createUi(_game) {
  return { name: 'ui' };
}
