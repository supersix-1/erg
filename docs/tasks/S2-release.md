---
id: S2
title: Release checklist
milestone: M12
status: todo
who: agent
depends: [A1, U2, P3]
owns: [index.html, README.md, scripts/zip.mjs, public/favicon.svg, public/social.png]
---

# S2 — Release checklist

## Goal
Make the published link ready to send to friends.

## Spec
`docs/SPEC.md` → "Concept and pillars" (*Easy to share*); "Platform and tech stack" (hosting on GitHub Pages or itch.io); "Build order" step 12.

## Build
- `showFps` defaults to `false` in `src/core/settings.js` (F still toggles it).
- `index.html`: page title, description, favicon, and the link-preview tags (`og:title`, `og:description`, `og:image`) so the link shows a picture when shared in a chat. Make `public/social.png` from a real screenshot of the game.
- A friendly message for browsers that cannot run the game at all.
- `scripts/zip.mjs` plus an `npm run zip` script: packs `dist/` into `erg.zip`, the format itch.io accepts. Add `erg.zip` to `.gitignore`.
- `README.md`: what the game is, the link, the controls, how to run it locally.
- Run the full check, deploy, and open the live link to confirm it starts.

## Done when
- `npm run check` passes and `npm run size` reports under 10 MB.
- `npm run zip` produces a zip whose `index.html` is at the top level.
- The deployed page loads and starts with no console errors.

## Eric sees
A link you can text to friends, with a preview picture.

## Not in this task
Anything in "Future plans" in the spec (outposts, fuel, cargo, sand yacht).
