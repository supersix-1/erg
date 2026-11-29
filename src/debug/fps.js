// The frames-per-second counter in the top-left corner. Press F to show or hide it.
// It also shows how long a frame takes, which graphics system is in use, and which
// build of the game this is (so you can tell whether your browser has the latest one).

/** @param {import('../types.js').Game} game @returns {import('../types.js').System} */
export function createFpsCounter(game) {
  const el = document.createElement('div');
  el.id = 'fps';
  game.overlay.appendChild(el);

  // ?fps=1 or ?fps=0 in the URL wins over the saved setting.
  let visible = game.params.has('fps') ? game.params.get('fps') !== '0' : game.settings.get('showFps');
  el.hidden = !visible;
  game.events.on('action:toggleFps', () => {
    visible = !visible;
    el.hidden = !visible;
  });

  let frames = 0;
  let windowStart = performance.now();
  const stats = { fps: 0, frameMs: 0 };
  game.stats = stats;

  return {
    name: 'fps',
    update() {
      frames++;
      const now = performance.now();
      const span = now - windowStart;
      if (span < 500) return;
      stats.fps = (frames * 1000) / span;
      stats.frameMs = span / frames;
      frames = 0;
      windowStart = now;
      if (visible) {
        el.textContent = `${stats.fps.toFixed(0)} fps  ${stats.frameMs.toFixed(1)} ms\n${game.backend} · ${game.quality.name}\nbuild ${__BUILD__}`;
      }
    },
  };
}
