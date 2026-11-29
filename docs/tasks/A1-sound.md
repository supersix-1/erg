---
id: A1
title: Sound
milestone: M12
status: todo
who: agent
depends: [V1]
owns: [src/audio/audio.js, src/audio/engine.js, src/audio/surface.js, src/audio/mix.js, tests/unit/audioMix.test.js]
---

# A1 — Sound

## Goal
Add sound that sells the weight: an engine that works harder under load, clattering treads, wind, hissing sand in slides and a thump on landings.

## Spec
`docs/SPEC.md` → "Build order" step 12 (sound: engine, tread clatter, wind, landing thump).

## Build
- Everything is **synthesised** with the Web Audio API (oscillators and filtered noise). No audio files, so the download does not grow.
- `audio.js` is the system already in `src/systems.js`. Browsers only allow sound after the player taps or presses a key: create the audio context on the first input and start silent until then.
- `mix.js` (pure): from vehicle state, return target levels and pitches: engine pitch and loudness from speed and throttle; tread clatter rate from track speed; sand hiss from the largest `slipSide` / `slipLong`; wind from speed, more when airborne; everything quieter when paused. Smooth all changes so nothing clicks.
- `engine.js`: a few detuned low oscillators through a low-pass filter that opens with throttle, plus a slow wobble at idle.
- `surface.js`: tread clatter (short noise ticks at a rate tied to track speed), sand hiss (band-passed noise), wind (low-passed noise), and a landing thump on `vehicle:landing` (a short low sine drop plus a noise burst, scaled by `impactSpeed`).
- Master volume from `game.settings.get('volume')`; react to `settings:changed`. Mute when the tab is hidden.

## Done when
- Unit tests for `mix.js`: silent engine load at rest with no throttle is quiet but not zero (idle); pitch rises with speed; hiss is zero with no slip; values never exceed 1; paused gives zero.
- The smoke test still passes with no console errors (the invisible browser has no sound, so the code must not assume an audio device exists).
- `npm run check` passes.

## Eric sees (hears)
The skiff growls, clatters and thumps.

## Not in this task
Music. Recorded sound samples.
