---
id: U2
title: Pause and settings menus
milestone: M12
status: todo
who: agent
depends: [U1, T8]
owns: [src/ui/pause.js, src/ui/settingsMenu.js, tests/scenarios/menus.mjs]
---

# U2 — Pause and settings menus

## Goal
Let the player pause, change their preferences, and wipe the desert clean.

## Spec
`docs/SPEC.md` → "Performance budget" (*manual override in settings*); "Controls and camera" (*a setting can turn shake off*; tilt option); "Sand terrain and deformation" → *Reset Desert button*.

## Build
- `pause.js`: shown on `game:paused`. Buttons: Resume, Settings, Reset vehicle. Esc or Start toggles it.
- `settingsMenu.js`: every entry in `DEFAULTS` in `src/core/settings.js` gets a control, read and written through `game.settings`:
  - Quality: Auto / Low / Medium / High (says "applies after reload", with a Reload button).
  - Camera shake: on / off.
  - Tilt steering: on / off (touch devices only).
  - Volume: slider.
  - Show FPS: on / off.
  - Reset Desert: asks "Erase all tracks? This cannot be undone." and then calls `game.deform.reset()`.
- Register the screens with the UI layer from U1; add them with one line each in `ui.js` (say so in your notes).
- Usable by touch (targets at least 44 pixels), keyboard (Tab, arrows, Enter) and controller.

## Done when
- `tests/scenarios/menus.mjs`: Esc shows the pause menu and stops game time; changing shake to off is still off after a reload; Reset Desert after confirming removes stamped marks; cancelling keeps them. Pictures saved at phone and desktop sizes.
- `npm run check` passes.

## Eric sees
A pause menu with the options you would expect.

## Not in this task
Key rebinding. Graphics options beyond the preset.
