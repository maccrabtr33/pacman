// core/ghost.js
// Ghost entity: state + mode helpers (system-design §4.2, §7). Pure logic.

import { MODE, RELEASE } from './constants.js';
import { tileOf } from './maze.js';

export const GHOST_NAMES = ['blinky', 'pinky', 'inky', 'clyde'];

export function createGhost(name, maze) {
  const s = maze.level.spawns[name];
  const { px, py } = maze.centerPx(s.x, s.y);
  return {
    name,
    px, py,
    dir: s.dir,
    mode: s.start === 'OUT' ? MODE.OUT : MODE.IN_HOUSE,
    reviveTimer: 0,
    releaseAt: RELEASE[name],
  };
}

export function resetGhost(g, maze) {
  const s = maze.level.spawns[g.name];
  const { px, py } = maze.centerPx(s.x, s.y);
  g.px = px; g.py = py;
  g.dir = s.dir;
  g.mode = s.start === 'OUT' ? MODE.OUT : MODE.IN_HOUSE;
  g.reviveTimer = 0;
}

export function ghostTile(g) {
  return tileOf(g.px, g.py);
}

export function isEdible(g) {
  return g.mode === MODE.FRIGHTENED;
}

// True when this ghost can collide fatally with Pacman.
export function isDangerous(g) {
  return g.mode === MODE.OUT;
}
