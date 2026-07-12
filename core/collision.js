// core/collision.js
// Tile/entity collision resolution (system-design §6). Pure logic.

import { HALF, MODE, SCORE } from './constants.js';
import { pacTile } from './pacman.js';
import { ghostTile, isEdible, isDangerous } from './ghost.js';
import { addScore, ghostPoints } from './scoring.js';

// Pacman ↔ pellets / power pellets / fruit. Returns 'power' if a power pellet
// was eaten (so the caller can start frightened mode), else null.
export function resolvePellets(state) {
  const { maze, pacman } = state;
  const { x, y } = pacTile(pacman);

  let powered = null;
  const eaten = maze.eatAt(x, y);
  if (eaten === 'pellet') {
    addScore(state, SCORE.PELLET);
    state.pelletsEaten = (state.pelletsEaten || 0) + 1;
    state.events.push('pellet');
    maybeSpawnFruit(state);
  } else if (eaten === 'power') {
    addScore(state, SCORE.POWER);
    state.pelletsEaten = (state.pelletsEaten || 0) + 1;
    state.events.push('power');
    powered = 'power';
    maybeSpawnFruit(state);
  }

  // Fruit pickup.
  const f = state.fruit;
  if (f.active && f.tile.x === x && f.tile.y === y) {
    f.active = false;
    addScore(state, SCORE.FRUIT);
    state.events.push('fruit');
  }

  return powered;
}

function maybeSpawnFruit(state) {
  // Fruit appears after 70 and 170 pellets eaten (classic thresholds).
  const eaten = state.pelletsEaten;
  const f = state.fruit;
  if ((eaten === 70 && f.spawnedCount === 0) || (eaten === 170 && f.spawnedCount === 1)) {
    f.active = true;
    f.tile = { ...state.levelData.fruitTile };
    f.timer = state.fruitTime;
    f.spawnedCount += 1;
  }
}

// Pacman ↔ ghosts. Mutates ghosts that get eaten. Returns true if Pacman dies.
export function resolveGhosts(state) {
  const { pacman } = state;
  let died = false;

  for (const g of state.ghosts) {
    if (Math.abs(g.px - pacman.px) >= HALF || Math.abs(g.py - pacman.py) >= HALF) continue;

    if (isEdible(g)) {
      addScore(state, ghostPoints(state.ghostCombo));
      state.ghostCombo += 1;
      g.mode = MODE.EYES;
      g.reviveTimer = 0;
      state.events.push('eatGhost');
    } else if (isDangerous(g)) {
      died = true;
    }
    // EYES / EXITING / IN_HOUSE ghosts don't interact.
  }

  return died;
}

// Robust swap check: Pacman and a dangerous ghost exchanged tiles this step.
export function resolveSwap(state, prevPacTile, prevGhostTiles) {
  const pt = pacTile(state.pacman);
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (!isDangerous(g)) continue;
    const gt = ghostTile(g);
    const pg = prevGhostTiles[i];
    if (pt.x === pg.x && pt.y === pg.y && gt.x === prevPacTile.x && gt.y === prevPacTile.y) {
      return true;
    }
  }
  return false;
}
