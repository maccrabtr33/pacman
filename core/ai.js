// core/ai.js
// Ghost targeting personalities + tile-local greedy pathfinding (§7).

import { DIR, VEC, OPPOSITE, DIR_ORDER } from './constants.js';
import { ghostTile } from './ghost.js';

// Tile `n` steps ahead of Pacman along his current facing.
function ahead(pacTileXY, dir, n) {
  const v = VEC[dir] || VEC.NONE;
  return { x: pacTileXY.x + v.x * n, y: pacTileXY.y + v.y * n };
}

// --- Per-ghost chase targets (§7.2) --------------------------------------

export function chaseTarget(name, ghostTileXY, pacTileXY, pacDir, blinkyTileXY, scatterCorner) {
  switch (name) {
    case 'blinky':
      return { ...pacTileXY };
    case 'pinky':
      return ahead(pacTileXY, pacDir, 4);
    case 'inky': {
      const pivot = ahead(pacTileXY, pacDir, 2);
      // Reflect Blinky's tile through the pivot (vector doubled).
      return { x: 2 * pivot.x - blinkyTileXY.x, y: 2 * pivot.y - blinkyTileXY.y };
    }
    case 'clyde': {
      // Chase Pacman when farther than 8 tiles; otherwise retreat to corner.
      const far = dist2(ghostTileXY.x, ghostTileXY.y, pacTileXY.x, pacTileXY.y) > 8 * 8;
      return far ? { ...pacTileXY } : { ...scatterCorner };
    }
    default:
      return { ...pacTileXY };
  }
}

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

// Greedy tile-local choice: among legal, non-reversing moves, pick the one
// whose resulting tile is closest to `target`. Ties break by DIR_ORDER.
// Frightened ghosts choose randomly. Returns a DIR.
export function chooseDirection(maze, ghost, target, opts = {}) {
  const { frightened = false, permissive = false, allowReverse = false, rng = null } = opts;
  const tile = ghostTile(ghost);
  const rev = OPPOSITE[ghost.dir];

  const options = [];
  for (const d of DIR_ORDER) {
    if (!allowReverse && d === rev) continue;
    const v = VEC[d];
    if (maze.isWalkable(tile.x + v.x, tile.y + v.y, 'ghost', { permissive })) {
      options.push(d);
    }
  }

  // Dead end: the only way out is to reverse.
  if (options.length === 0) {
    return maze.isWalkable(
      tile.x + VEC[rev].x, tile.y + VEC[rev].y, 'ghost', { permissive }
    ) ? rev : DIR.NONE;
  }

  if (frightened) {
    const i = rng ? Math.floor(rng() * options.length) : 0;
    return options[i];
  }

  let best = options[0];
  let bestD = Infinity;
  for (const d of options) {
    const v = VEC[d];
    const nx = maze.wrapX(tile.x + v.x);
    const ny = tile.y + v.y;
    const dd = dist2(nx, ny, target.x, target.y);
    if (dd < bestD) { bestD = dd; best = d; }
  }
  return best;
}

// --- BFS distance field (system-design §7.3) ------------------------------
// Greedy tile-local steering can trap "eyes" returning home in local minima,
// so eyes follow an exact shortest path via a precomputed distance field.
export function computeField(maze, target, permissive) {
  const idx = (x, y) => y * maze.cols + x;
  const dist = new Array(maze.rows * maze.cols).fill(-1);
  const q = [{ x: target.x, y: target.y }];
  dist[idx(target.x, target.y)] = 0;
  let head = 0;
  while (head < q.length) {
    const { x, y } = q[head++];
    const d = dist[idx(x, y)];
    for (const dir of DIR_ORDER) {
      const v = VEC[dir];
      const nx = maze.wrapX(x + v.x);
      const ny = y + v.y;
      if (ny < 0 || ny >= maze.rows) continue;
      if (!maze.isWalkable(nx, ny, 'ghost', { permissive })) continue;
      const id = idx(nx, ny);
      if (dist[id] !== -1) continue;
      dist[id] = d + 1;
      q.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// Cached distance field toward the ghost-house center (used by eyes).
export function eyesField(maze) {
  if (!maze._eyesField) maze._eyesField = computeField(maze, maze.house.center, true);
  return maze._eyesField;
}

// Step in the direction that most reduces the field distance (gradient
// descent can't oscillate, unlike greedy Euclidean steering).
export function stepDownField(maze, ghost, field) {
  const t = ghostTile(ghost);
  const idx = (x, y) => y * maze.cols + x;
  let best = ghost.dir;
  let bestD = Infinity;
  for (const dir of DIR_ORDER) {
    const v = VEC[dir];
    const nx = maze.wrapX(t.x + v.x);
    const ny = t.y + v.y;
    if (ny < 0 || ny >= maze.rows) continue;
    if (!maze.isWalkable(nx, ny, 'ghost', { permissive: true })) continue;
    const d = field[idx(nx, ny)];
    if (d < 0) continue;
    if (d < bestD) { bestD = d; best = dir; }
  }
  return best;
}
