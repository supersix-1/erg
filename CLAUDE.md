# ERG

A browser game: drive a heavy half-track sand skiff across endless dunes. Static site,
Vite + Three.js (WebGPU renderer, WebGL fallback) + Rapier physics, plain JavaScript.

Read these before doing anything:

1. `docs/SPEC.md`: what the game is (Eric's design document; do not edit).
2. `docs/ROADMAP.md`: the milestones and how work flows.
3. `docs/ARCHITECTURE.md`: how the code fits together and the decisions already made.
4. Your task file in `docs/tasks/`, if you were given one.

## Commands

```
npm ci               install dependencies (run first in every fresh checkout or worktree)
npm run dev          run the game with live reload
npm run tasks        the board: what is done, what is ready, what waits on Eric
npm run check        EVERYTHING: lint, unit tests, task validation, build, size budget, browser smoke test
npm run test         unit tests only (fast)
npm run build && npm run smoke     build, then drive the real game in an invisible browser
```

`npm run smoke` saves pictures to `artifacts/`. Open them with the Read tool and look.

## If you were given one task

1. Run `npm ci`. Read your task file top to bottom, then the spec and architecture sections it names.
2. Change only the files in your task's `owns:` list, plus the shared files under their rules (table in `docs/ARCHITECTURE.md`). If the task cannot be done without touching anything else, stop and report; do not improvise.
3. Build it in small steps. After each step the game must still start (`npm run build && npm run smoke`).
4. Put every feel or look number in your section of `src/tuning.js`. Read it from `game.tuning` at the moment of use, so the debug-panel sliders work.
5. Write the unit tests and the scenario the task asks for. Pure logic goes in pure functions so it can be unit tested without a browser.
6. Work through **every** line of "Done when". Look at the saved pictures yourself.
7. Run `npm run check`. It must pass completely.
8. Add a `## Notes` section to your task file (format in `docs/tasks/README.md`), run `npm run tasks -- set <ID> done`, and commit everything with a message starting with the task id, for example `T1: real dune shapes`.
9. Report: what you built, the last lines of `npm run check`, any shared file you touched, and anything you could not meet. If a "Done when" line fails, say so plainly and leave the status as `in-progress`. Never mark a task done on partial work, and never weaken or delete a check to make it pass.

## If you are coordinating several agents

1. `npm ci`, then `npm run tasks`. The "READY FOR AGENTS" list is safe to run all at once: those tasks never own the same files.
2. For each task you start: `npm run tasks -- set <ID> in-progress`, commit that, then start one agent per task, each in its own git worktree. Give each agent only this: "Follow CLAUDE.md, section 'If you were given one task'. Your task is `docs/tasks/<file>`." Run at most 4 at a time.
3. When an agent reports back, read its Notes, then merge its branch into yours. Merge **one at a time**, and run `npm run check` after each merge. If two agents both added lines to a shared file (`src/tuning.js`, `src/systems.js`, `src/types.js`), keep both sets of lines.
4. If `npm run check` fails after a merge, fix it or send the agent back with the failure output. Do not start the next wave on a failing build.
5. Open the pictures in `artifacts/` yourself. A passing check does not prove it looks right.
6. Push, open a pull request for the wave, and run `npm run tasks` again for the next wave.
7. When the board shows only "WAITING ON ERIC", stop. Tell Eric which gate is waiting and paste the "try this" steps from that gate's file.

When Eric says a milestone feels right, run `npm run tasks -- set G<n> done` and commit. Only Eric's own words complete a gate. If he reports a problem instead, fix it inside the task that owns the code (set it back to `in-progress`), or add a new small task file.

## Rules

- **Keep it runnable.** Never leave the game unable to start. If something breaks, fix that before adding more.
- **One owner per file.** See your task's `owns:` list. Shared files have rules; follow them.
- **Changing a contract.** If you need to rename or remove anything in `src/types.js`, change what a `game.*` object means, or edit a file you do not own: stop and report. The coordinator (or Eric) decides. An approved change updates `src/types.js`, `docs/ARCHITECTURE.md` and every affected task file in one commit, before dependent work starts.
- **One height source.** Everything that needs the sand's height calls `game.terrain.heightAt`. Never compute dune height another way.
- **Must work on WebGL.** No compute shaders or WebGPU-only features without a WebGL path. Cloud machines cannot draw with WebGPU, so you cannot test it; do not claim you did.
- **Check the pinned Three.js.** Its WebGPU and TSL APIs change between releases. Read `node_modules/three/src` or `examples/jsm` before using an API you are not sure of. Do not upgrade `three` or `@dimforge/rapier3d-compat` as part of another task.
- **No new dependencies** without Eric's OK. The whole download must stay under 10 MB (`npm run size`).
- **No `Math.random()` for world content.** Use `src/core/rng.js` with the seed.
- **Do not allocate in hot loops.** Reuse vectors and arrays in anything that runs every frame or every tick.
- **Never delete files** without first checking that nothing exists only on Eric's machine. Ask if unsure.
- **Do not build "Future plans"** from the spec (outposts, fuel, cargo, sand yacht). Leave room; build nothing.
- **Small files with clear names**, each starting with a short comment that says what the file does in plain words.

## Code style

- ES modules, 2-space indent, single quotes, semicolons. `npm run lint` must pass.
- Each system is `export function createX(game)` returning `{ name, frameStart?, fixedUpdate?, update?, dispose? }`.
- Comments explain *why* and define jargon the first time it appears. Eric reads this code to learn.
- JSDoc types on exported functions. No TypeScript.

## Talking to Eric

Eric designed this game and is a complete beginner at coding. He builds through AI
coding and tests by playing.

- Explain at a true beginner level. Define every technical term the first time ("a shader is a small program that runs on the graphics card"). Never assume background knowledge.
- Tell him exactly what to type or click, and exactly what he should see.
- Finish one thing, let him try it, then move on. Each milestone ends with something he can open in a browser.
- When he says something "feels" wrong, that is the bug report. Find the tuning value, tell him which slider it is, and change the default once he is happy.
- Never show him a wall of code or a list of file names when a sentence will do.
