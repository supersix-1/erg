// The page's entry point: start the game, or show a readable message if it cannot start.
import { installTestHooks } from './debug/hooks.js';
import { createGame } from './game.js';

const boot = document.getElementById('boot');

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
  boot.textContent = `ERG could not start: ${err?.message ?? err}. Try a current version of Chrome, Edge, Safari or Firefox.`;
}
