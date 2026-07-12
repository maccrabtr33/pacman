// core/pacman.js
// Player entity: state + movement intent (system-design §4.1). Pure logic.

import { DIR, VEC, OPPOSITE } from './constants.js';
import { tileOf, isCentered } from './maze.js';

export function createPacman(maze) {
  const s = maze.level.spawns.pacman;
  const { px, py } = maze.centerPx(s.x, s.y);
  return {
    px, py,
    dir: s.dir,
    desired: s.dir,
    alive: true,
    anim: 0, // animation accumulator for the mouth
  };
}

export function resetPacman(pac, maze) {
  const s = maze.level.spawns.pacman;
  const { px, py } = maze.centerPx(s.x, s.y);
  pac.px = px; pac.py = py;
  pac.dir = s.dir;
  pac.desired = s.dir;
  pac.alive = true;
}

export function pacTile(pac) {
  return tileOf(pac.px, pac.py);
}

// Decide Pacman's direction. Called while moving; turns resolve at tile
// centers, but a reversal is allowed instantly (forgiving input, §4.1).
export function decidePacman(pac, maze) {
  const { x, y } = pacTile(pac);

  // Instant reversal feels responsive and is always geometrically legal.
  if (pac.desired !== DIR.NONE && pac.desired === OPPOSITE[pac.dir]) {
    pac.dir = pac.desired;
    return;
  }

  if (!isCentered(pac.px, pac.py)) return;

  // At a tile center: apply buffered turn if the target tile is open.
  if (pac.desired !== DIR.NONE) {
    const v = VEC[pac.desired];
    if (maze.isWalkable(x + v.x, y + v.y, 'pacman')) {
      pac.dir = pac.desired;
    }
  }

  // If the way ahead is blocked, stop.
  if (pac.dir !== DIR.NONE) {
    const v = VEC[pac.dir];
    if (!maze.isWalkable(x + v.x, y + v.y, 'pacman')) {
      pac.dir = DIR.NONE;
    }
  }
}
