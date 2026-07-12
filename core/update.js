// core/update.js
// The deterministic fixed-step transition: update(state, input) -> state'
// (system-design §3, §9). No rendering, no I/O.

import {
  PHASE, MODE, DIR, VEC, OPPOSITE, SPEED, TILE, HALF,
  READY_TIME, DYING_TIME, LEVEL_FLASH_TIME, FRIGHT_FLASH, REVIVE_TIME, START_LIVES, T,
} from './constants.js';
import { distToCenter, isCentered, tileOf } from './maze.js';
import { decidePacman, pacTile } from './pacman.js';
import { ghostTile } from './ghost.js';
import { chaseTarget, chooseDirection, eyesField, stepDownField } from './ai.js';
import { resolvePellets, resolveGhosts, resolveSwap } from './collision.js';
import {
  setupLevel, resetAfterDeath, currentGlobalMode, tickSchedule, nextRandom,
} from './state.js';

// --- Generic tile-locked movement (§2, §6.1) ------------------------------
// Advances one entity by `speed` px, calling `decide` at each tile center.
// Guarantees the entity always lands exactly on centers, so decisions stay
// grid-aligned regardless of speed changes.
function advance(entity, speed, maze, decide) {
  let budget = speed;
  while (budget > 0) {
    if (isCentered(entity.px, entity.py)) decide(entity);
    if (entity.dir === DIR.NONE) break;
    const d = distToCenter(entity.px, entity.py, entity.dir);
    const step = Math.min(budget, d);
    const v = VEC[entity.dir];
    entity.px += v.x * step;
    entity.py += v.y * step;
    budget -= step;
    // Horizontal wrap across tunnels.
    const w = maze.cols * TILE;
    if (entity.px < 0) entity.px += w;
    else if (entity.px >= w) entity.px -= w;
  }
}

// --- Entry point ----------------------------------------------------------
export function update(state, input) {
  state.events = [];
  switch (state.phase) {
    case PHASE.MENU:
      if (input.start) startNewGame(state);
      break;
    case PHASE.READY:
      if (--state.timers.ready <= 0) state.phase = PHASE.PLAYING;
      break;
    case PHASE.PLAYING:
      stepPlaying(state, input);
      break;
    case PHASE.DYING:
      if (--state.timers.dying <= 0) {
        if (state.lives <= 0) state.phase = PHASE.GAME_OVER;
        else resetAfterDeath(state);
      }
      break;
    case PHASE.LEVEL_COMPLETE:
      if (--state.timers.levelFlash <= 0) {
        state.level += 1;
        setupLevel(state);
      }
      break;
    case PHASE.GAME_OVER:
      if (input.start) startNewGame(state);
      break;
    default:
      break;
  }
  return state;
}

function startNewGame(state) {
  state.level = 1;
  state.score = 0;
  state.lives = START_LIVES;
  state.extraLifeAwarded = false;
  setupLevel(state);
}

// --- The core simulation step --------------------------------------------
function stepPlaying(state, input) {
  const { maze, pacman } = state;

  // Buffer the latest input intent.
  if (input.desired && input.desired !== DIR.NONE) pacman.desired = input.desired;

  // Snapshot tiles for swap-collision detection (§6.3 note).
  const prevPac = pacTile(pacman);
  const prevGhost = state.ghosts.map(ghostTile);

  // Advance the scatter/chase wave; a change reverses loose ghosts.
  if (tickSchedule(state)) reverseLooseGhosts(state);

  // Release ghosts from the house on schedule.
  for (const g of state.ghosts) {
    if (g.mode === MODE.IN_HOUSE) {
      if (g.reviveTimer > 0) g.reviveTimer -= 1;
      else if (state.playTimer >= g.releaseAt) {
        g.mode = MODE.EXITING;
        // Snap to a clean tile center so bobbing can't leave it off-grid.
        g.px = Math.round((g.px - HALF) / TILE) * TILE + HALF;
        g.py = Math.round((g.py - HALF) / TILE) * TILE + HALF;
      }
    }
  }

  // Move Pacman, eat, maybe trigger frightened mode.
  pacman.anim += 1;
  advance(pacman, SPEED.PACMAN, maze, (e) => decidePacman(e, maze));
  if (resolvePellets(state) === 'power') startFrightened(state);

  // Frightened countdown.
  if (state.frightened) {
    state.frightTimer -= 1;
    if (state.frightTimer <= 0) endFrightened(state);
  }

  // Move ghosts.
  for (const g of state.ghosts) moveGhost(state, g);

  // Collisions: same-tile and tile-swap.
  if (resolveGhosts(state) || resolveSwap(state, prevPac, prevGhost)) {
    startDying(state);
    return;
  }

  // Fruit lifetime.
  if (state.fruit.active && --state.fruit.timer <= 0) state.fruit.active = false;

  // Level cleared?
  if (maze.remaining() === 0) {
    state.phase = PHASE.LEVEL_COMPLETE;
    state.timers.levelFlash = LEVEL_FLASH_TIME;
    return;
  }

  state.playTimer += 1;
}

// --- Ghost stepping -------------------------------------------------------
function moveGhost(state, g) {
  const { maze } = state;

  if (g.mode === MODE.IN_HOUSE) {
    bobInHouse(g, maze);
    return;
  }

  const speed = ghostSpeed(state, g);
  advance(g, speed, maze, (e) => decideGhost(state, e));
}

function decideGhost(state, g) {
  const { maze } = state;
  const h = maze.house;
  const tile = ghostTile(g);

  // Arrival transitions are handled here — inside the decide callback that
  // fires exactly at tile centers — so a fast entity can't slip through the
  // target center between frames (§6.1).
  if (g.mode === MODE.EXITING && tile.x === h.exit.x && tile.y === h.exit.y) {
    g.mode = MODE.OUT;
    g.dir = DIR.LEFT; // emerge heading along the corridor
    return;
  }
  if (g.mode === MODE.EYES && tile.x === h.center.x && tile.y === h.center.y) {
    g.mode = MODE.IN_HOUSE;
    g.reviveTimer = REVIVE_TIME;
    g.dir = DIR.NONE; // stop; the house bob takes over next frame
    return;
  }

  switch (g.mode) {
    case MODE.EXITING:
      g.dir = chooseDirection(maze, g, maze.house.exit, { permissive: true, allowReverse: true });
      break;
    case MODE.EYES:
      g.dir = stepDownField(maze, g, eyesField(maze));
      break;
    case MODE.FRIGHTENED:
      g.dir = chooseDirection(maze, g, null, { frightened: true, rng: () => nextRandom(state) });
      break;
    case MODE.OUT:
    default:
      g.dir = chooseDirection(maze, g, ghostTarget(state, g), {});
      break;
  }
}

// Compute a loose ghost's target tile from its personality (§7.2).
function ghostTarget(state, g) {
  const scatter = state.levelData.scatter[g.name];
  if (currentGlobalMode(state) === MODE.SCATTER) return scatter;
  const pac = state.pacman;
  const pacXY = pacTile(pac);
  const blinky = state.ghosts.find((x) => x.name === 'blinky');
  const blinkyXY = ghostTile(blinky);
  return chaseTarget(g.name, ghostTile(g), pacXY, pac.dir, blinkyXY, scatter);
}

function ghostSpeed(state, g) {
  if (g.mode === MODE.EYES) return SPEED.EYES;
  if (g.mode === MODE.FRIGHTENED) return SPEED.FRIGHT;
  if (g.mode === MODE.EXITING) return SPEED.GHOST;
  // Loose ghosts slow down inside the tunnel.
  const tile = ghostTile(g);
  if (state.maze.typeAt(tile.x, tile.y) === T.TUNNEL) return SPEED.TUNNEL;
  return SPEED.GHOST;
}

// Gentle vertical bob for ghosts waiting in the house.
function bobInHouse(g, maze) {
  const top = maze.centerPx(0, maze.house.y0).py;
  const bot = maze.centerPx(0, maze.house.y1).py;
  if (g.dir !== DIR.UP && g.dir !== DIR.DOWN) g.dir = DIR.UP;
  g.py += VEC[g.dir].y * SPEED.HOUSE;
  if (g.py <= top) { g.py = top; g.dir = DIR.DOWN; }
  else if (g.py >= bot) { g.py = bot; g.dir = DIR.UP; }
}

// --- Mode transitions -----------------------------------------------------
function startFrightened(state) {
  state.frightened = true;
  state.frightTimer = state.frightTime;
  state.ghostCombo = 0;
  for (const g of state.ghosts) {
    if (g.mode === MODE.OUT || g.mode === MODE.FRIGHTENED) {
      g.dir = OPPOSITE[g.dir]; // reverse
      g.mode = MODE.FRIGHTENED;
    }
  }
}

function endFrightened(state) {
  state.frightened = false;
  state.frightTimer = 0;
  for (const g of state.ghosts) {
    if (g.mode === MODE.FRIGHTENED) g.mode = MODE.OUT;
  }
}

function reverseLooseGhosts(state) {
  for (const g of state.ghosts) {
    if (g.mode === MODE.OUT || g.mode === MODE.FRIGHTENED) g.dir = OPPOSITE[g.dir];
  }
}

function startDying(state) {
  state.lives -= 1;
  state.pacman.alive = false;
  state.phase = PHASE.DYING;
  state.timers.dying = DYING_TIME;
  state.events.push('death');
}

// Convenience flags for the renderer.
export function isFrightFlashing(state) {
  return state.frightened && state.frightTimer <= FRIGHT_FLASH;
}

export { advance, tileOf, READY_TIME };
