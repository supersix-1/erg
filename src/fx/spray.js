// Sand spray and dust (turn spray, roostertails, landing bursts, crest drift).
// NOT BUILT YET: tasks F1 (particle pool) and F2 (emitters). This empty system only reserves the slot in
// src/systems.js so that work can start without touching shared files.

/** @param {import('../types.js').Game} _game @returns {import('../types.js').System} */
export function createSpray(_game) {
  return { name: 'fx' };
}
