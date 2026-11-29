// Vite is the build tool: `npm run dev` serves the game with live reload,
// `npm run build` writes the finished static site into dist/.
import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

// A short label for this exact build (the commit it was built from), shown next to the
// FPS counter so anyone can tell which version of the game their browser is showing.
function buildStamp() {
  try {
    const sha = process.env.GITHUB_SHA ?? execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    return sha.trim().slice(0, 7);
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  // Relative paths so the same build works on GitHub Pages (served from /erg/)
  // and on itch.io (served from a random folder).
  base: './',
  define: { __BUILD__: JSON.stringify(buildStamp()) },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
  },
  server: { host: true },
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
  },
});
