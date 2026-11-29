// The player's own choices (the things a settings menu changes), remembered between
// visits in the browser's localStorage. This is separate from src/tuning.js: tuning
// is how the game is built to feel; settings are what one player prefers.
//
// To add a setting: add it to DEFAULTS, then read it with game.settings.get('name').
// Task U2 builds the menu that changes them.

export const DEFAULTS = {
  quality: 'auto', // 'auto' | 'low' | 'medium' | 'high'
  cameraShake: true,
  tiltSteering: false,
  volume: 0.8, // 0..1
  showFps: true, // TODO(S2): default to false for the public release
};

const KEY = 'erg.settings.v1';

/**
 * @param {import('./events.js').Events} events
 * @param {{getItem: (k: string) => string | null, setItem: (k: string, v: string) => void} | null} [storage]
 *   Where to remember settings. Defaults to the browser's localStorage; tests pass a fake.
 */
export function createSettings(events, storage = safeLocalStorage()) {
  const values = { ...DEFAULTS };
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? '{}');
    for (const key of Object.keys(DEFAULTS)) {
      if (typeof saved[key] === typeof DEFAULTS[key]) values[key] = saved[key];
    }
  } catch {
    // Unreadable saved settings: fall back to the defaults.
  }

  return {
    /** @param {keyof typeof DEFAULTS} name */
    get(name) {
      return values[name];
    },
    /** @param {keyof typeof DEFAULTS} name */
    set(name, value) {
      if (!(name in DEFAULTS) || typeof value !== typeof DEFAULTS[name]) return;
      values[name] = value;
      try {
        storage?.setItem(KEY, JSON.stringify(values));
      } catch {
        // Storage full or blocked (private browsing): the setting still applies for this visit.
      }
      events.emit('settings:changed', { name, value });
    },
    all() {
      return { ...values };
    },
  };
}

function safeLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
