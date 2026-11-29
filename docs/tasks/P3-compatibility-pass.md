---
id: P3
title: Browser and device compatibility pass
milestone: M11
status: todo
who: agent
depends: [T5, T6, F2, R1, R2, R3]
owns: [docs/COMPATIBILITY.md]
---

# P3 — Browser and device compatibility pass

## Goal
Know, and write down, that the game works on every browser the spec promises, and fix what does not.

## Spec
`docs/SPEC.md` → "Platform and tech stack" (supported browsers, WebGPU-first with WebGL fallback); "Performance budget and fallbacks" → *WebGL fallback*.

## Build
- The automated checks only exercise the WebGL path, because cloud machines cannot draw with WebGPU. So this task has a part for the agent and a part for Eric.
- Agent: run `npm run smoke` and every scenario with `quality=low`, `medium` and `high`. Fix every WebGL console error, and fix or explain every warning. Confirm each feature has a working WebGL path (tracks, spray, shadows, post-processing). List anything WebGPU-only and what the WebGL version does instead.
- Agent: write `docs/COMPATIBILITY.md` with a table: browser/device × starts? × graphics system × preset picked × frame rate × problems seen.
- Eric: open the published link on each device and browser you have (Chrome, Edge, Safari, Firefox on the laptop; Safari on iPhone or Chrome on Android) and report the two lines of the FPS counter plus anything that looks wrong. The agent fills in the table.
- This task may fix bugs in files owned by other tasks. Keep each fix small and list them in your notes.

## Done when
- `docs/COMPATIBILITY.md` has a row for every browser in the spec, each either working or with a written-down reason and a tracking note.
- No console errors on WebGL at any preset, and every console warning is either fixed or explained in the document.
- `npm run check` passes.

## Eric sees
A table showing where the game runs and how fast.

## Not in this task
New features.
