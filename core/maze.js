// core/maze.js
// Owns the tile grid and geometry queries (system-design §4.3). Pure logic.

import { T, TILE, HALF, VEC } from './constants.js';

const CHAR_TO_TYPE = {
  '#': T.WALL,
  '.': T.PELLET,
  o: T.POWER,
  ' ': T.PATH,
  '-': T.GATE,
};

export class Maze {
  constructor(level) {
    this.level = level;
    this.rows = level.layout.length;
    this.cols = level.layout[0].length;
    this.tunnelRows = new Set(level.tunnelRows);
    this.house = level.house;

    // Grid of tile types.
    this.grid = level.layout.map((line, y) =>
      Array.from({ length: this.cols }, (_, x) => {
        const ch = line[x] ?? ' ';
        return CHAR_TO_TYPE[ch] ?? T.PATH;
      })
    );

    // Reclassify house interior (spaces inside the rectangle) and tunnel edges.
    const h = this.house;
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (this.grid[y][x] !== T.PATH) continue;
        if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) {
          this.grid[y][x] = T.HOUSE;
        } else if (this.tunnelRows.has(y)) {
          this.grid[y][x] = T.TUNNEL;
        }
      }
    }

    // Pacman's spawn tile must be empty (no pellet).
    const p = level.spawns.pacman;
    if (this.grid[p.y][p.x] === T.PELLET || this.grid[p.y][p.x] === T.POWER) {
      this.grid[p.y][p.x] = T.PATH;
    }

    this.totalPellets = this.remaining();
  }

  inBounds(x, y) {
    return y >= 0 && y < this.rows && x >= 0 && x < this.cols;
  }

  typeAt(x, y) {
    if (!this.inBounds(x, y)) return T.WALL;
    return this.grid[y][x];
  }

  // Wrap a tile x across the grid width (used on tunnel rows).
  wrapX(x) {
    if (x < 0) return x + this.cols;
    if (x >= this.cols) return x - this.cols;
    return x;
  }

  // Is `tile` walkable for the given entity kind?
  //   kind: 'pacman' | 'ghost'
  //   opts.permissive: ghost may pass gate + house (exiting / as eyes)
  isWalkable(x, y, kind, opts = {}) {
    const t = this.typeAt(this.wrapX(x), y);
    switch (t) {
      case T.WALL:
        return false;
      case T.GATE:
        return kind === 'ghost' && !!opts.permissive;
      case T.HOUSE:
        return kind === 'ghost' && !!opts.permissive;
      default:
        return true; // PATH, PELLET, POWER, TUNNEL
    }
  }

  remaining() {
    let n = 0;
    for (const row of this.grid) {
      for (const t of row) if (t === T.PELLET || t === T.POWER) n++;
    }
    return n;
  }

  // Consume a pellet at a tile; returns 'pellet' | 'power' | null.
  eatAt(x, y) {
    const t = this.typeAt(x, y);
    if (t === T.PELLET) {
      this.grid[y][x] = T.PATH;
      return 'pellet';
    }
    if (t === T.POWER) {
      this.grid[y][x] = T.PATH;
      return 'power';
    }
    return null;
  }

  // Pixel center of a tile.
  centerPx(x, y) {
    return { px: x * TILE + HALF, py: y * TILE + HALF };
  }
}

// --- Pixel/tile helpers used across the core ------------------------------

export function tileOf(px, py) {
  return { x: Math.floor(px / TILE), y: Math.floor(py / TILE) };
}

export function isCentered(px, py) {
  return (px - HALF) % TILE === 0 && (py - HALF) % TILE === 0;
}

// Distance (in px) from current position to the next tile center along `dir`.
export function distToCenter(px, py, dir) {
  const v = VEC[dir];
  if (v.x > 0) return (Math.floor((px - HALF) / TILE) + 1) * TILE + HALF - px;
  if (v.x < 0) return px - ((Math.ceil((px - HALF) / TILE) - 1) * TILE + HALF);
  if (v.y > 0) return (Math.floor((py - HALF) / TILE) + 1) * TILE + HALF - py;
  if (v.y < 0) return py - ((Math.ceil((py - HALF) / TILE) - 1) * TILE + HALF);
  return 0;
}
