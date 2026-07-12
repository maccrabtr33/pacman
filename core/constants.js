// core/constants.js
// Shared constants for the deterministic game core. No rendering / DOM here.

// --- Geometry -------------------------------------------------------------
export const TILE = 16;            // logical pixels per tile edge
export const HALF = TILE / 2;      // tile-center offset

// --- Tile types (stored in the maze grid) ---------------------------------
export const T = {
  WALL: 0,
  PATH: 1,
  PELLET: 2,
  POWER: 3,
  HOUSE: 4,   // ghost-house interior
  GATE: 5,    // ghost-house door (ghosts only, when exiting / as eyes)
  TUNNEL: 6,  // walkable path that wraps horizontally
};

// --- Directions -----------------------------------------------------------
export const DIR = { NONE: 'NONE', UP: 'UP', DOWN: 'DOWN', LEFT: 'LEFT', RIGHT: 'RIGHT' };

export const VEC = {
  NONE: { x: 0, y: 0 },
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

export const OPPOSITE = {
  NONE: 'NONE', UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT',
};

// Tie-break preference order used by ghost targeting (classic: up, left, down, right).
export const DIR_ORDER = [DIR.UP, DIR.LEFT, DIR.DOWN, DIR.RIGHT];

// --- Speeds (logical px per fixed step) -----------------------------------
// Chosen so movement always lands exactly on tile centers.
export const SPEED = {
  PACMAN: 2,
  GHOST: 2,
  FRIGHT: 1,   // frightened ghosts are slower
  TUNNEL: 1,   // ghosts slow down in the tunnel
  EYES: 4,     // eaten ghosts rush back home
  HOUSE: 1,    // bobbing inside the house
};

// --- Timings (in fixed steps @ 60 Hz) -------------------------------------
export const FPS = 60;
export const READY_TIME = 2 * FPS;
export const DYING_TIME = 90;
export const LEVEL_FLASH_TIME = 2 * FPS;
export const FRIGHT_TIME = 7 * FPS;      // frightened duration
export const FRIGHT_FLASH = 2 * FPS;     // warning flash window at the end
export const REVIVE_TIME = 45;           // eyes -> respawn delay in house
export const FRUIT_TIME = 9 * FPS;       // how long a fruit stays

// Scatter/chase wave schedule (level 1), in steps. Last entry = chase forever.
export const MODE_SCHEDULE = [
  { mode: 'SCATTER', dur: 7 * FPS },
  { mode: 'CHASE', dur: 20 * FPS },
  { mode: 'SCATTER', dur: 7 * FPS },
  { mode: 'CHASE', dur: 20 * FPS },
  { mode: 'SCATTER', dur: 5 * FPS },
  { mode: 'CHASE', dur: 20 * FPS },
  { mode: 'SCATTER', dur: 5 * FPS },
  { mode: 'CHASE', dur: Infinity },
];

// Ghost release delays from (re)start of play, in steps.
export const RELEASE = { blinky: 0, pinky: 0.5 * FPS, inky: 4 * FPS, clyde: 8 * FPS };

// --- Scoring --------------------------------------------------------------
export const SCORE = {
  PELLET: 10,
  POWER: 50,
  GHOST_CHAIN: [200, 400, 800, 1600],
  FRUIT: 100,
  EXTRA_LIFE: 10000,
};

export const START_LIVES = 3;

// --- Phases (top-level FSM) ----------------------------------------------
export const PHASE = {
  MENU: 'MENU',
  READY: 'READY',
  PLAYING: 'PLAYING',
  DYING: 'DYING',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
};

// --- Ghost modes ----------------------------------------------------------
export const MODE = {
  SCATTER: 'SCATTER',  // used by the global wave schedule
  CHASE: 'CHASE',      // used by the global wave schedule
  OUT: 'OUT',          // ghost is loose, following the global scatter/chase mode
  FRIGHTENED: 'FRIGHTENED',
  EYES: 'EYES',        // eaten, returning to house
  IN_HOUSE: 'IN_HOUSE',// waiting inside
  EXITING: 'EXITING',  // leaving the house
};
