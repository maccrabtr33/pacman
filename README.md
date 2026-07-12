# Pac-Man

A classic, fully-playable Pac-Man built to the architecture in
[`docs/pacman-system-design.md`](docs/pacman-system-design.md): a **deterministic,
testable game core** cleanly separated from the **browser platform layer**
(rendering, input, audio). Zero dependencies — it runs in any modern browser,
and the core logic is unit-tested with plain Node.

![maze](https://img.shields.io/badge/maze-28×31-2121de) ![deps](https://img.shields.io/badge/dependencies-none-brightgreen)

---

## How to run

The game uses native ES modules, so it must be served over `http://` (opening
`index.html` via `file://` is blocked by browser module-loading rules). Any
static file server works; Python's built-in one needs nothing installed:

```bash
cd pacman
python3 -m http.server 8000
```

Then open **<http://localhost:8000>** in your browser and press **ENTER**.

Equivalent shortcuts (from the project root):

```bash
npm start          # same as: python3 -m http.server 8000
# or, if you have Node:
npx serve .        # then open the URL it prints
```

That's the whole setup — no build step, no `npm install`.

### Controls

| Key | Action |
|-----|--------|
| **ENTER** / **Space** | Start game · continue after Game Over |
| **← ↑ ↓ →** or **W A S D** | Move Pac-Man |
| **P** | Pause / resume |
| **M** | Mute / unmute sound |

---

## How to play

Eat every pellet to clear the maze while avoiding the four ghosts.

- **Pellets** (·) score 10; **power pellets** (○) score 50 and turn the ghosts
  **blue and edible** for a few seconds.
- While ghosts are frightened, eating them scores **200 → 400 → 800 → 1600** in
  a chain; their eyes float back to the house and respawn.
- A **bonus fruit** briefly appears near the house after eating enough pellets.
- You have **3 lives**; an extra life is awarded at **10,000** points.
- The high score is saved in your browser between sessions.
- Clear all pellets to advance to the next (faster) level.

The four ghosts each hunt differently (per the design spec §7):
**Blinky** chases you directly, **Pinky** aims ahead of you, **Inky** flanks
using Blinky's position, and **Clyde** chases from afar but peels off when close.
They alternate between *scatter* (retreat to corners) and *chase* in timed waves.

---

## Architecture

The code mirrors the module structure in the system-design doc (§10), keeping
the deterministic **core** independent of the **platform**:

```
core/                deterministic game logic — no DOM, fully unit-testable
  constants.js       tiles, directions, speeds, timings, scoring, FSM enums
  maze.js            tile grid + queries (walkable, wrap, pellet counts)
  pacman.js          player state + input-intent movement
  ghost.js           ghost state + mode helpers
  ai.js              targeting personalities, greedy pathing, BFS eyes-return
  collision.js       pellet / ghost / tunnel-swap collision resolution
  scoring.js         score + ghost-combo rules
  state.js           GameState, level setup, resets, deterministic RNG
  update.js          the fixed-step transition update(state, input) -> state'
platform/            browser I/O — the only place that touches the DOM
  render.js          draws GameState to a canvas (never mutates it)
  input.js           keyboard -> desired direction / start signal
  audio.js           tiny WebAudio blips (optional)
  main.js            fixed-timestep loop wiring + high-score persistence
assets/levels/
  classic.js         the 28×31 maze layout, spawns, and scatter targets (data)
index.html           entry point
test/                headless test suites (run with Node)
```

Key design properties from the spec, realized here:

- **Deterministic core.** `update(state, input)` is a pure state transition with
  a seeded RNG — identical inputs always produce identical runs (see the
  determinism test).
- **Fixed-timestep loop.** The simulation advances in fixed 1/60 s steps and
  rendering is decoupled, so gameplay speed is frame-rate independent
  (`platform/main.js`).
- **Tile-based world with smooth motion.** Movement/collision reason in grid
  space; entities interpolate in pixels and make turn decisions at tile centers.
- **Data-driven maze.** The layout lives in `assets/levels/classic.js` and can be
  swapped without touching code.

---

## Tests

The deterministic core and the platform wiring are both tested headlessly — no
browser required (Node ≥ 18):

```bash
npm test                          # core logic
node test/core.test.js            # (same thing)
node test/browser-smoke.test.js   # render + input + game-loop wiring
```

`test/core.test.js` verifies maze integrity, that **every pellet is reachable**
(flood fill), movement + eating, frightened mode + ghost eating, and
cross-run determinism. `test/browser-smoke.test.js` boots the real browser code
path against stubbed DOM/canvas globals and drives actual gameplay.

---

## License

MIT
