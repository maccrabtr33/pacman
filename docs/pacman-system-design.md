# Pacman — System Design Specification

**Status:** Draft (initial)
**Scope:** Reference design for implementing a classic Pacman-style arcade game.

This document describes the high-level architecture, core components, and key
design decisions for a Pacman implementation. It is intended as an
implementation reference, not a line-by-line spec. Concrete language,
rendering backend, and asset formats are left to the implementation.

---

## 1. Overview

Pacman is a single-player, tile-based maze game. The player navigates Pacman
through a maze, eating pellets while avoiding four ghosts. Eating a power
pellet temporarily lets Pacman eat the ghosts. The level is cleared when all
pellets are consumed; the game ends when the player loses all lives.

### Design goals

- **Deterministic core.** Game logic is a pure function of state + input, so
  it is testable and reproducible independent of rendering.
- **Fixed-timestep simulation.** Gameplay advances in fixed steps for stable,
  frame-rate-independent behavior.
- **Separation of concerns.** Simulation, rendering, and input are decoupled.
- **Tile-based world.** The maze is a grid; movement and collision reason in
  tile/grid space, with sub-tile pixel offsets for smooth motion.

---

## 2. Coordinate System & Maze Model

The maze is a 2D grid of tiles. Standard classic layout is **28 columns × 31
rows**, but the design treats dimensions as data.

Each tile has a type:

| Type          | Description                                        |
|---------------|----------------------------------------------------|
| `WALL`        | Impassable.                                        |
| `PATH`        | Walkable, empty.                                   |
| `PELLET`      | Walkable, contains a small pellet (10 pts).        |
| `POWER_PELLET`| Walkable, contains a power pellet (50 pts).        |
| `GHOST_HOUSE` | The pen where ghosts start / respawn.              |
| `GATE`        | The door of the ghost house (ghosts only).         |
| `TUNNEL`      | Walkable; wraps horizontally to the opposite side. |

**Positions.** Entities track both a *tile* coordinate `(col, row)` and a
*pixel* offset for smooth interpolation. Movement decisions (turning,
collision with walls) are made when an entity is aligned to a tile center.

**Tunnels / wrap-around.** Moving off a tunnel tile on one edge wraps the
entity to the opposite edge on the same row.

The maze layout is stored as data (e.g. an ASCII grid or a 2D array) so
levels can be authored and swapped without code changes.

---

## 3. Game Loop

The game uses a **fixed-timestep** loop with decoupled rendering:

```
accumulator = 0
previous = now()

loop forever:
    current = now()
    accumulator += current - previous
    previous = current

    poll_input()

    while accumulator >= DT:          # DT = fixed step, e.g. 1/60 s
        update(state, input, DT)      # advance simulation one step
        accumulator -= DT

    alpha = accumulator / DT          # interpolation factor [0,1)
    render(state, alpha)              # draw, interpolating positions
```

- **`update`** advances the simulation deterministically by one fixed step:
  moves entities, resolves collisions, updates timers, ghost AI, and score.
- **`render`** draws the current state, optionally interpolating pixel
  positions by `alpha` for smoothness. Rendering never mutates game state.
- The `while` loop lets the simulation "catch up" if a frame is slow, keeping
  gameplay speed constant regardless of display frame rate.

---

## 4. Core Components

### 4.1 Pacman (Player)

- **State:** tile position, pixel offset, current direction, *desired*
  direction (from the last input), animation frame, alive flag.
- **Movement:** continuous in the current direction. On reaching a tile
  center, if the desired direction is not blocked by a wall, Pacman turns;
  otherwise it continues straight until it hits a wall and stops.
- **Input buffering:** the desired direction is remembered so a turn happens
  as soon as it becomes legal (forgiving "pre-turn" input).

### 4.2 Ghosts

Four ghosts, each with a distinct targeting personality (see §7):

| Ghost   | Classic name | Personality (chase target)                    |
|---------|--------------|-----------------------------------------------|
| Blinky  | Red          | Targets Pacman's current tile directly.       |
| Pinky   | Pink         | Targets 4 tiles ahead of Pacman.              |
| Inky    | Cyan         | Targets a tile derived from Blinky + Pacman.  |
| Clyde   | Orange       | Chases when far, scatters to corner when near.|

- **State:** tile position, pixel offset, direction, current mode
  (see §7), and whether it is "in the house."
- Ghosts move one tile at a time and choose a direction at each tile
  intersection based on their mode and target.

### 4.3 Maze / Board

- Owns the tile grid, pellet counts, tunnel locations, ghost-house geometry,
  and spawn points.
- Provides queries: `is_walkable(tile, entity_kind)`, `tile_at(pos)`,
  `neighbors(tile)`, `wrap(tile)`, `remaining_pellets()`.

### 4.4 Pellets & Power-ups

- **Pellets** are stored in the tile grid (or a parallel set) and removed on
  consumption. A running `remaining` count drives level completion.
- **Power pellets** additionally trigger **frightened mode** for all ghosts.
- (Optional) **Fruit/bonus** items appear at a fixed tile after a set number
  of pellets are eaten, award bonus points, and time out if not collected.

---

## 5. State Management

Game state is a single, serializable structure that fully describes the
world at a given step. A sketch:

```
GameState {
    phase:        MENU | READY | PLAYING | DYING | LEVEL_COMPLETE | GAME_OVER
    level:        int
    score:        int
    high_score:   int
    lives:        int
    maze:         Maze            # tiles + pellet state
    pacman:       Pacman
    ghosts:       [Ghost x4]
    fruit:        Fruit?          # optional bonus item
    timers:       { frightened, mode_phase, ready, ... }
    frightened:   bool            # ghosts currently edible
    ghost_combo:  int             # chain multiplier while frightened
}
```

Principles:

- **Single source of truth.** All systems read/write this one state.
- **Update is a transition** `update(state, input, dt) -> state'`. Keeping it
  free of side effects (no rendering, no I/O) makes it testable and, if
  desired, replayable/rewindable.
- **Timers** are countdown values decremented each step; systems react when
  they reach zero (e.g. frightened mode ends).

---

## 6. Collision Detection

Because the world is tile-based, collision is cheap and reasoned in grid
space.

### 6.1 Pacman ↔ Walls

Before moving into an adjacent tile, check `is_walkable`. Turns are only
permitted at tile centers into non-wall tiles. This prevents clipping and
keeps entities grid-aligned at decision points.

### 6.2 Pacman ↔ Pellets

When Pacman's tile contains a pellet, consume it: remove it, add score,
decrement the pellet count. A power pellet additionally starts frightened
mode and resets the ghost-eat combo.

### 6.3 Pacman ↔ Ghosts

Two entities collide when they occupy the same tile (or their pixel bounds
overlap within a small threshold). Resolution depends on ghost mode:

- **Ghost in chase/scatter:** Pacman dies → lose a life, play death
  sequence, then reset positions (or `GAME_OVER` if no lives remain).
- **Ghost frightened (edible):** the ghost is eaten → award points using the
  combo multiplier (200 → 400 → 800 → 1600), send the ghost's eyes back to
  the house, increment the combo.
- **Ghost as "eyes" (returning home):** no interaction.

> Note: classic Pacman uses a subtle "pass-through" rule where a same-tile
> check can miss when two entities swap tiles at high speed; a robust
> implementation also checks for entities crossing/swapping between steps.

---

## 7. Ghost AI

Ghost behavior is driven by a **mode** and a **target tile**. Each ghost, at
every tile intersection, picks the legal direction whose resulting tile is
closest (straight-line distance) to its current target — never reversing
direction except when a mode change forces it.

### 7.1 Modes

- **Scatter:** target a fixed corner "home" tile; ghosts disperse.
- **Chase:** target computed from Pacman (per-ghost personality, §4.2).
- **Frightened:** triggered by a power pellet. Ghosts slow down, turn
  edible, reverse direction, and move semi-randomly. Ends after a timer;
  a "flashing" warning precedes the end.
- **Eaten / Eyes:** after being eaten, the ghost becomes a pair of eyes that
  path back to the ghost house, then revives.

The game alternates between **scatter** and **chase** on a timed schedule
(e.g. several seconds scatter, then a longer chase, repeating), which
produces the characteristic wave-like ghost movement. A mode change forces
ghosts to reverse.

### 7.2 Targeting details

- **Blinky:** Pacman's tile.
- **Pinky:** 4 tiles ahead of Pacman's facing direction.
- **Inky:** reflect Blinky's position through the tile 2 ahead of Pacman
  (vector from Blinky to that tile, doubled).
- **Clyde:** Pacman's tile when farther than 8 tiles away; his scatter corner
  when closer.

### 7.3 Pathfinding

The classic algorithm is **greedy tile-local**: at each intersection, among
non-reverse legal moves, choose the one minimizing distance to the target.
This is cheap and reproduces authentic behavior. A BFS/A* pathfinder is an
optional upgrade for smarter or custom ghosts but is not required.

---

## 8. Scoring System

| Event                         | Points                                  |
|-------------------------------|-----------------------------------------|
| Pellet                        | 10                                      |
| Power pellet                  | 50                                      |
| Ghost (frightened)            | 200, 400, 800, 1600 (combo, resets)     |
| Fruit / bonus                 | Level-dependent (e.g. 100–5000)         |
| Extra life                    | Awarded at a score threshold (e.g. 10k) |

- **Score** accrues in `GameState.score`; **high score** persists across
  games (stored locally).
- The **ghost combo** resets to the base value each time a power pellet is
  eaten and each life/level reset.
- Clearing all pellets triggers `LEVEL_COMPLETE` and advances the level,
  which may increase ghost speed and shorten frightened time.

---

## 9. Game States (FSM)

The top-level game is a finite state machine:

```
        ┌──────┐  start   ┌───────┐  timer  ┌─────────┐
        │ MENU │ ───────► │ READY │ ──────► │ PLAYING │
        └──────┘          └───────┘         └────┬────┘
            ▲                                     │
            │                       ┌─────────────┼──────────────┐
            │                 caught│         all  │pellets  quit/│
            │                       ▼         gone ▼         over │
            │                  ┌────────┐  ┌───────────────┐      │
            │                  │ DYING  │  │ LEVEL_COMPLETE│      │
            │                  └───┬────┘  └───────┬───────┘      │
            │            lives>0 / │ lives==0      │ next level   │
            │            reset     │               ▼              │
            │                      ▼          (back to READY)     │
            │                 ┌───────────┐                       │
            └──────────────── │ GAME_OVER │ ◄─────────────────────┘
                              └───────────┘
```

- **MENU:** title screen; start game, show high score.
- **READY:** brief "Ready!" pause with entities placed, before control.
- **PLAYING:** normal simulation; input active.
- **DYING:** death animation; input frozen. Then reset positions (lives > 0)
  or transition to `GAME_OVER`.
- **LEVEL_COMPLETE:** flash the maze, then advance level and return to READY.
- **GAME_OVER:** show final score, update high score, return to MENU.

Transitions are handled in `update` based on collision results, pellet
counts, lives, and timers.

---

## 10. Module Structure (suggested)

```
core/
  maze.*         # tile grid, queries, layout loading
  pacman.*       # player movement & input intent
  ghost.*        # ghost state, modes, targeting
  ai.*           # targeting + tile-local pathfinding
  collision.*    # tile/entity collision resolution
  scoring.*      # score & combo rules
  state.*        # GameState + FSM transitions
  update.*       # the fixed-step update(state, input, dt)
platform/
  render.*       # draws GameState (no mutation)
  input.*        # raw input -> desired direction
  audio.*        # sound effects (optional)
  main.*         # game loop wiring
assets/
  levels/        # maze layouts as data
```

This keeps the deterministic **core** independent of the **platform**
(rendering/input/audio), so the game logic can be unit-tested and reused
across backends.

---

## 11. Open Questions / Future Work

- Multiple/custom level layouts and difficulty curves.
- Authentic per-level speed & timing tables (Pacman/ghost speeds, frightened
  durations) as data.
- Robust swap-collision handling (see §6.3 note).
- Optional A*-based ghost AI variants.
- Save/replay via serialized `GameState` and recorded inputs.
- Accessibility: colorblind-safe ghost cues, adjustable speed.
```
