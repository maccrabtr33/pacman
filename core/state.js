// core/state.js
// The single source of truth: GameState construction, level setup, resets,
// and the deterministic RNG (system-design §5, §9). Pure logic.

import {
  PHASE, MODE, MODE_SCHEDULE, START_LIVES, READY_TIME, FRIGHT_TIME, FPS, FRUIT_TIME,
} from './constants.js';
import { Maze } from './maze.js';
import { createPacman, resetPacman } from './pacman.js';
import { createGhost, resetGhost, GHOST_NAMES } from './ghost.js';

// Deterministic PRNG (mulberry32) so frightened movement is reproducible.
export function nextRandom(state) {
  let a = (state.rngState + 0x6d2b79f5) >>> 0;
  state.rngState = a;
  a = Math.imul(a ^ (a >>> 15), a | 1);
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
}

export function createGameState(level, highScore = 0, seed = 12345) {
  const state = {
    phase: PHASE.MENU,
    level: 1,
    score: 0,
    highScore,
    lives: START_LIVES,
    extraLifeAwarded: false,

    levelData: level,
    maze: null,
    pacman: null,
    ghosts: [],

    fruit: { active: false, tile: null, timer: 0, spawnedCount: 0 },
    pelletsEaten: 0,
    frightTime: FRIGHT_TIME, // per-level frightened duration (steps)
    fruitTime: FRUIT_TIME,   // how long a spawned fruit lingers (steps)

    frightened: false,
    frightTimer: 0,
    ghostCombo: 0,

    schedule: { index: 0, timer: MODE_SCHEDULE[0].dur },
    playTimer: 0, // steps since the current life started (drives ghost release)

    timers: { ready: 0, dying: 0, levelFlash: 0 },

    rngState: seed >>> 0,

    // Transient render/audio cues raised by update() and drained by the loop.
    events: [],
  };
  return state;
}

// Build the maze + entities for the current level and enter READY.
export function setupLevel(state) {
  state.maze = new Maze(state.levelData);
  state.pacman = createPacman(state.maze);
  state.ghosts = GHOST_NAMES.map((n) => createGhost(n, state.maze));
  state.fruit = { active: false, tile: null, timer: 0, spawnedCount: 0 };
  state.pelletsEaten = 0;
  state.frightTime = Math.max(2 * FPS, FRIGHT_TIME - (state.level - 1) * 30);
  state.fruitTime = FRUIT_TIME;
  state.frightened = false;
  state.frightTimer = 0;
  state.ghostCombo = 0;
  state.schedule = { index: 0, timer: MODE_SCHEDULE[0].dur };
  state.playTimer = 0;
  state.timers.ready = READY_TIME;
  state.phase = PHASE.READY;
}

// Put entities back at spawns after Pacman dies (keeps the maze/pellets).
export function resetAfterDeath(state) {
  resetPacman(state.pacman, state.maze);
  for (const g of state.ghosts) resetGhost(g, state.maze);
  state.frightened = false;
  state.frightTimer = 0;
  state.ghostCombo = 0;
  state.schedule = { index: 0, timer: MODE_SCHEDULE[0].dur };
  state.playTimer = 0;
  state.timers.ready = READY_TIME;
  state.phase = PHASE.READY;
}

// Current scatter/chase mode from the wave schedule.
export function currentGlobalMode(state) {
  return MODE_SCHEDULE[state.schedule.index].mode;
}

// Advance the scatter/chase schedule. Returns true if the mode changed
// (callers reverse out-ghosts on a change). Frozen while frightened.
export function tickSchedule(state) {
  if (state.frightened) return false;
  const sched = state.schedule;
  if (sched.timer === Infinity) return false;
  sched.timer -= 1;
  if (sched.timer > 0) return false;
  if (sched.index < MODE_SCHEDULE.length - 1) {
    sched.index += 1;
    sched.timer = MODE_SCHEDULE[sched.index].dur;
    return true;
  }
  sched.timer = Infinity;
  return false;
}

export { FRIGHT_TIME, MODE };
