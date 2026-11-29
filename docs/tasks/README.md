# Task files

One file per unit of work. `npm run tasks` reads them and prints the board.

## Header

Every task file starts with this block:

```
---
id: T1
title: Real dune shapes
milestone: M2
status: todo
who: agent
depends: [S0]
owns: [src/terrain/dunes.js, tests/unit/dunes.test.js]
---
```

| Field | Meaning |
| --- | --- |
| `id` | Short unique name. The file name must start with it (`T1-….md`). |
| `milestone` | `M1`…`M12`. |
| `status` | `todo`, `in-progress` or `done`. Change it with `npm run tasks -- set T1 done`. |
| `who` | `agent`, or `eric` for a gate only Eric can complete. |
| `depends` | Tasks that must be `done` first. |
| `owns` | Files this task may create or change. Nothing else, apart from the shared files listed in `docs/ARCHITECTURE.md`. |

Two tasks may list the same file only if one depends on the other (so they can never
run at the same time). `npm run tasks -- --validate` enforces this.

## Body

Use these headings, in this order:

- **Goal**: one or two sentences. What is true when this is finished.
- **Spec**: which sections of `docs/SPEC.md` and `docs/ARCHITECTURE.md` to read.
- **Build**: the approach, as concrete steps.
- **Done when**: checks that can be run or looked at. A task is not done until every one passes.
- **Eric sees**: one plain sentence describing the visible change.
- **Not in this task**: what to leave alone.
- **Notes**: added by the agent when finishing (see below).

## Finishing a task

Add a `## Notes` section at the bottom of the task file with:

- what was built, in two or three sentences;
- any shared file touched, and the line or section;
- anything the next task should know (a surprise, a limit, a number that needs Eric's eye);
- any "done when" check that could not be met, and why. Do not mark the task `done` in that case.

## Adding a task

Copy the header above, pick the next free id for its letter, and fill in every
heading. Keep tasks small enough for one agent in one sitting, and make sure the
`owns` list does not overlap a task it does not depend on.
