// The page's entry point: start the game, or show a readable message if it cannot start.
import { installTestHooks } from './debug/hooks.js';
import { createGame } from './game.js';

const boot = document.getElementById('boot');

// Phones have no developer console, so show any error on the screen itself.
// That way a problem on a real device can be read out or screenshotted.
const errorBox = document.createElement('div');
errorBox.id = 'errors';
errorBox.hidden = true;
document.getElementById('overlay').appendChild(errorBox);
let errorCount = 0;
function showError(message) {
  if (++errorCount > 4) return; // a few are useful; a flood is not
  errorBox.hidden = false;
  errorBox.textContent += `${errorBox.textContent ? '\n' : ''}Error (build ${__BUILD__}): ${message}`;
}
window.addEventListener('error', (e) => showError(e.message || String(e.error)));
window.addEventListener('unhandledrejection', (e) => showError(e.reason?.message ?? String(e.reason)));

try {
  const game = await createGame({
    canvas: document.getElementById('game'),
    overlay: document.getElementById('overlay'),
    params: new URLSearchParams(location.search),
  });
  installTestHooks(game);
  game.start();
  boot.classList.add('done');
} catch (err) {
  console.error(err);
  boot.classList.add('error');
  boot.textContent = `ERG could not start: ${err?.message ?? err}. Try a current version of Chrome, Edge, Safari or Firefox. (build ${__BUILD__})`;
}
