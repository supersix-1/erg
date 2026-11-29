// Vite is the build tool: `npm run dev` serves the game with live reload,
// `npm run build` writes the finished static site into dist/.
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths so the same build works on GitHub Pages (served from /erg/)
  // and on itch.io (served from a random folder).
  base: './',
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
