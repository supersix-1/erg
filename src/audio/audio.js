// Sound (engine, tread clatter, wind, landing thump).
// NOT BUILT YET: task A1. This empty system only reserves the slot in
// src/systems.js so that work can start without touching shared files.

/** @param {import('../types.js').Game} _game @returns {import('../types.js').System} */
export function createAudio(_game) {
  return { name: 'audio' };
}
