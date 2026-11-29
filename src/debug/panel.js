// The debug panel: a slider for every number in src/tuning.js, so the game can be
// tuned by feel while driving. Press the ` key (top-left of the keyboard, under Esc)
// to show or hide it, or add ?debug=1 to the URL.
//
// The panel builds itself from the tuning object. To get a new slider, just add a
// value to src/tuning.js; this file does not need to change.
import GUI from 'three/addons/libs/lil-gui.module.min.js';

/** A sensible slider range for a starting value. */
export function sliderRange(value) {
  if (value === 0) return [-1, 1];
  const span = Math.abs(value) * 3;
  return value > 0 ? [0, span] : [-span, 0];
}

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createDebugPanel(game) {
  /** @type {GUI | null} */
  let gui = null;

  function addFolder(parent, object, path) {
    for (const key of Object.keys(object)) {
      const value = object[key];
      const fullPath = path ? `${path}.${key}` : key;
      const changed = (v) => game.events.emit('tuning:changed', { path: fullPath, value: v });
      if (value && typeof value === 'object') {
        addFolder(parent.addFolder(key).close(), value, fullPath);
      } else if (typeof value === 'number') {
        const [min, max] = sliderRange(value);
        parent.add(object, key, min, max).onChange(changed);
      } else if (typeof value === 'string' && value.startsWith('#')) {
        parent.addColor(object, key).onChange(changed);
      } else {
        parent.add(object, key).onChange(changed);
      }
    }
  }

  function build() {
    gui = new GUI({ title: 'Tuning (` to hide)', width: 320 });
    gui.add(
      {
        copy() {
          // Copies every current value, ready to paste back to the coding assistant.
          navigator.clipboard?.writeText(JSON.stringify(game.tuning, null, 2));
        },
      },
      'copy',
    ).name('Copy all values');
    addFolder(gui, game.tuning, '');
  }

  function toggle() {
    if (!gui) build();
    else gui.show(gui._hidden);
  }
  game.events.on('action:toggleDebug', toggle);
  if (game.params.get('debug') === '1') build();

  return {
    name: 'debugPanel',
    dispose() {
      gui?.destroy();
    },
  };
}
