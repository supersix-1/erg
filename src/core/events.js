// A tiny message board. One part of the game announces something ("the vehicle
// landed hard") and any other part can listen for it, without the two knowing
// about each other.

/**
 * @typedef {object} Events
 * @property {(name: string, fn: (payload?: any) => void) => () => void} on  Listen. Returns a function that stops listening.
 * @property {(name: string, payload?: any) => void} emit  Announce.
 */

/** @returns {Events} */
export function createEvents() {
  /** @type {Map<string, Set<Function>>} */
  const listeners = new Map();
  return {
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
      return () => listeners.get(name)?.delete(fn);
    },
    emit(name, payload) {
      const set = listeners.get(name);
      if (!set) return;
      for (const fn of [...set]) fn(payload);
    },
  };
}
