# ERG

A browser game about driving a heavy half-track sand skiff across an endless desert
of dunes. It opens from a link, with nothing to install, on phones and computers.

**Status:** early. The project skeleton works: sky, sun, placeholder dunes and a
placeholder vehicle you can drive. See [the roadmap](docs/ROADMAP.md) for what comes next.

## Play

Once published: **https://supersix-1.github.io/erg/**
(First-time setup for that link is in [docs/tasks/G1-eric-open-the-link.md](docs/tasks/G1-eric-open-the-link.md).)

| Action | Keyboard |
| --- | --- |
| Throttle | W or Up |
| Brake / reverse | S or Down |
| Steer | A D or Left Right |
| Slide (handbrake) | Space |
| Reset the vehicle | R |
| Change camera | C |
| Pause | Esc |
| Show or hide the frame counter | F |
| Show or hide the tuning panel | ` (the key under Esc) |

On a phone: drag a thumb on the left half of the screen to steer, and press **Gas** or
**Brake** on the right. This is a rough first version; proper touch controls and gamepad
support arrive in milestone M8.

## Run it on your own computer

You need [Node.js](https://nodejs.org) version 22 or newer (a free program that runs
JavaScript tools). Then, in a terminal opened in this folder:

```
npm install
npm run dev
```

The second command prints an address like `http://localhost:5173`. Open it in your
browser. The page reloads by itself whenever a file changes. Press Ctrl+C in the
terminal to stop.

## Change how it feels

Every number that affects feel or looks is in one file: [`src/tuning.js`](src/tuning.js).
Each one is also a slider in the tuning panel (the **`** key in the game). Move sliders
while driving; when you like the result, press **Copy all values** and paste it to
the coding assistant so the numbers become the new defaults.

## Working with the coding assistant

Useful things to say:

- "Show me the board." (what is done, what is next, what is waiting for you)
- "Run the next wave of tasks."
- "M2 feels right." (signs off a milestone after you have tried it)
- "The skiff feels too floaty when it lands." (any description of what feels wrong)

## Where things are

| Path | What it is |
| --- | --- |
| `docs/SPEC.md` | The design document |
| `docs/ROADMAP.md` | The 12 milestones and how work flows |
| `docs/ARCHITECTURE.md` | How the code fits together |
| `docs/tasks/` | One file per task, with its goal and its pass/fail checks |
| `src/tuning.js` | Every tunable number |
| `src/` | The game's code, one folder per system |
| `tests/` | Automated checks |
| `CLAUDE.md` | Instructions for the coding assistant |
