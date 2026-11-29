---
id: G1
title: Open the published link on a laptop and a phone
milestone: M1
status: done
who: eric
depends: [S0]
owns: []
---

# G1 — Open the published link on a laptop and a phone

## Goal
Prove the sharing pipeline works: the game opens from one link, with nothing to install.

## Eric: do this once
1. Merge the pull request that added the project skeleton.
2. On GitHub, open the repository, then **Settings → Pages**. Under **Build and deployment → Source** choose **GitHub Actions**. (GitHub Pages on a free account needs the repository to be public.)
3. Open the **Actions** tab and wait for "Deploy to GitHub Pages" to show a green tick (about a minute). If it shows a red cross, tell the assistant.
4. Open `https://supersix-1.github.io/erg/` on a laptop, then on your phone.

## You should see
- A warm sky with a low sun, pale sand dunes, and a blocky vehicle.
- A small counter in the top-left corner showing frames per second.
- On the laptop: **W A S D** (or the arrow keys) drives. **F** hides the counter. The **`** key (under Esc) opens the tuning panel.
- On the phone: the same picture, with rough touch controls. Drag a thumb on the left half to steer; press **Gas** or **Brake** on the right. (Proper touch controls come in milestone M8.)

## Sign off
Tell the assistant "M1 works", or run `npm run tasks -- set G1 done`.

## Notes
Signed off by Eric on 2026-11-29: the published link opens on his phone, shows build `78a3db7`, and the rough touch controls appear and work on the plain link. Not yet tried on a laptop, so WebGPU on a desktop browser is still unseen (task P3 covers the browser table).
