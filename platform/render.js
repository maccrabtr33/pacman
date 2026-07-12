// platform/render.js
// Draws GameState to a 2D canvas. Never mutates state (system-design §3, §10).

import { TILE, HALF, T, DIR, PHASE, MODE, FRIGHT_FLASH } from '../core/constants.js';
import { isFrightFlashing } from '../core/update.js';

export const HUD_TOP = 3 * TILE;    // space above the maze for score
export const HUD_BOTTOM = 2 * TILE; // space below for lives / level

const COLORS = {
  bg: '#000000',
  wall: '#2121de',
  wallEdge: '#4040ff',
  gate: '#ff9ccb',
  pellet: '#ffb897',
  power: '#ffb897',
  pacman: '#ffe100',
  text: '#ffffff',
  frightBody: '#2121de',
  frightFlash: '#ffffff',
  frightFace: '#ffb8ff',
  eye: '#ffffff',
  pupil: '#1414c8',
  fruit: '#ff0000',
  ghost: { blinky: '#ff0000', pinky: '#ffb8ff', inky: '#00ffff', clyde: '#ffb852' },
};

const DIR_ANGLE = { RIGHT: 0, DOWN: Math.PI / 2, LEFT: Math.PI, UP: -Math.PI / 2, NONE: 0 };

export function canvasSize(maze) {
  return { w: maze.cols * TILE, h: maze.rows * TILE + HUD_TOP + HUD_BOTTOM };
}

export function draw(ctx, state) {
  const { maze } = state;
  const size = canvasSize(maze);

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, size.w, size.h);

  drawTopHud(ctx, state, size);

  ctx.save();
  ctx.translate(0, HUD_TOP);
  drawMaze(ctx, state);
  drawFruit(ctx, state);
  if (state.pacman) drawPacman(ctx, state);
  for (const g of state.ghosts) drawGhost(ctx, state, g);
  drawOverlays(ctx, state, maze);
  ctx.restore();

  drawBottomHud(ctx, state, size);
}

// --- HUD ------------------------------------------------------------------
function drawTopHud(ctx, state, size) {
  ctx.fillStyle = COLORS.text;
  ctx.textBaseline = 'top';
  ctx.font = `${TILE}px "Courier New", monospace`;

  ctx.textAlign = 'left';
  ctx.fillText('1UP', TILE * 3, 2);
  ctx.textAlign = 'right';
  ctx.fillText(String(state.score).padStart(2, '0'), TILE * 7, TILE + 2);

  ctx.textAlign = 'center';
  ctx.fillText('HIGH SCORE', size.w / 2, 2);
  ctx.fillText(String(state.highScore).padStart(2, '0'), size.w / 2, TILE + 2);
}

function drawBottomHud(ctx, state, size) {
  const y = size.h - HUD_BOTTOM + 2;
  // Lives (Pacman icons); one is the current life in play.
  const shown = Math.max(0, state.lives - 1);
  for (let i = 0; i < shown; i++) {
    const cx = TILE * 1.5 + i * TILE * 1.4 + HALF;
    const cy = y + HALF;
    ctx.fillStyle = COLORS.pacman;
    ctx.beginPath();
    ctx.arc(cx, cy, HALF - 1, Math.PI * 0.2, Math.PI * 1.8);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();
  }
  // Level indicator.
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `${TILE}px "Courier New", monospace`;
  ctx.fillText(`LEVEL ${state.level}`, size.w - TILE, y);
}

// --- Maze -----------------------------------------------------------------
function drawMaze(ctx, state) {
  const { maze } = state;
  const flashing =
    state.phase === PHASE.LEVEL_COMPLETE && Math.floor(state.timers.levelFlash / 15) % 2 === 0;

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const t = maze.grid[y][x];
      const px = x * TILE;
      const py = y * TILE;
      if (t === T.WALL) {
        ctx.fillStyle = flashing ? COLORS.wallEdge : COLORS.wall;
        roundRect(ctx, px + 1, py + 1, TILE - 2, TILE - 2, 4);
        ctx.fill();
      } else if (t === T.GATE) {
        ctx.fillStyle = COLORS.gate;
        ctx.fillRect(px, py + HALF - 2, TILE, 4);
      } else if (t === T.PELLET) {
        ctx.fillStyle = COLORS.pellet;
        ctx.fillRect(px + HALF - 1, py + HALF - 1, 3, 3);
      } else if (t === T.POWER) {
        // Blink the power pellets.
        if (Math.floor(state.playTimer / 12) % 2 === 0) {
          ctx.fillStyle = COLORS.power;
          ctx.beginPath();
          ctx.arc(px + HALF, py + HALF, HALF - 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

// --- Pacman ---------------------------------------------------------------
function drawPacman(ctx, state) {
  const pac = state.pacman;
  if (state.phase === PHASE.DYING) return drawDying(ctx, state);
  if (!pac.alive) return;

  const open = state.phase === PHASE.PLAYING ? Math.abs(Math.sin(pac.anim * 0.2)) * 0.28 : 0.15;
  const a = DIR_ANGLE[pac.dir] ?? 0;
  ctx.fillStyle = COLORS.pacman;
  ctx.beginPath();
  ctx.arc(pac.px, pac.py, HALF - 1, a + open * Math.PI, a + (2 - open) * Math.PI);
  ctx.lineTo(pac.px, pac.py);
  ctx.closePath();
  ctx.fill();
}

function drawDying(ctx, state) {
  const pac = state.pacman;
  // Mouth opens wider as the death animation progresses until it vanishes.
  const p = 1 - state.timers.dying / 90; // 0 -> 1
  const open = p; // 0 (full) .. 1 (closed to nothing)
  if (open >= 1) return;
  const a = -Math.PI / 2;
  ctx.fillStyle = COLORS.pacman;
  ctx.beginPath();
  ctx.arc(pac.px, pac.py, HALF - 1, a + open * Math.PI, a + (2 - open) * Math.PI);
  ctx.lineTo(pac.px, pac.py);
  ctx.closePath();
  ctx.fill();
}

// --- Ghosts ---------------------------------------------------------------
function drawGhost(ctx, state, g) {
  const r = HALF - 1;
  const x = g.px;
  const y = g.py;
  const eyesOnly = g.mode === MODE.EYES;
  const frightened = g.mode === MODE.FRIGHTENED;

  if (!eyesOnly) {
    let body = COLORS.ghost[g.name];
    if (frightened) {
      const flash = isFrightFlashing(state) && Math.floor(state.frightTimer / 12) % 2 === 0;
      body = flash ? COLORS.frightFlash : COLORS.frightBody;
    }
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI, 0); // domed top
    ctx.lineTo(x + r, y + r);
    // wavy skirt (3 humps)
    const feet = 3;
    const step = (2 * r) / feet;
    for (let i = 0; i < feet; i++) {
      const fx = x + r - step * i;
      ctx.arc(fx - step / 2, y + r, step / 2, 0, Math.PI, true);
    }
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();

    if (frightened) {
      // Simple frightened face.
      ctx.fillStyle = COLORS.frightFace;
      ctx.fillRect(x - 4, y - 2, 2, 2);
      ctx.fillRect(x + 2, y - 2, 2, 2);
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 4);
      for (let i = 0; i <= 10; i++) {
        ctx.lineTo(x - 5 + i, y + 4 + (i % 2 === 0 ? 0 : 2));
      }
      ctx.strokeStyle = COLORS.frightFace;
      ctx.stroke();
      return;
    }
  }

  // Eyes (always for normal/eyes; skip for frightened, handled above).
  const look = { UP: [0, -1], DOWN: [0, 1], LEFT: [-1, 0], RIGHT: [1, 0], NONE: [0, 1] }[g.dir] || [0, 1];
  for (const dx of [-3.5, 3.5]) {
    ctx.fillStyle = COLORS.eye;
    ctx.beginPath();
    ctx.ellipse(x + dx, y - 1, 2.6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.pupil;
    ctx.beginPath();
    ctx.arc(x + dx + look[0] * 1.4, y - 1 + look[1] * 1.6, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- Fruit ----------------------------------------------------------------
function drawFruit(ctx, state) {
  const f = state.fruit;
  if (!f.active) return;
  const c = state.maze.centerPx(f.tile.x, f.tile.y);
  ctx.fillStyle = COLORS.fruit;
  ctx.beginPath();
  ctx.arc(c.px - 2, c.py + 2, 3.5, 0, Math.PI * 2);
  ctx.arc(c.px + 3, c.py + 3, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3cba54';
  ctx.beginPath();
  ctx.moveTo(c.px - 2, c.py - 1);
  ctx.lineTo(c.px + 4, c.py - 4);
  ctx.stroke();
}

// --- Overlays -------------------------------------------------------------
function drawOverlays(ctx, state, maze) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx = (maze.cols * TILE) / 2;

  if (state.phase === PHASE.READY) {
    ctx.fillStyle = COLORS.pacman;
    ctx.font = `${TILE}px "Courier New", monospace`;
    ctx.fillText('READY!', cx, maze.centerPx(0, 17).py);
  } else if (state.phase === PHASE.GAME_OVER) {
    ctx.fillStyle = '#ff0000';
    ctx.font = `${TILE}px "Courier New", monospace`;
    ctx.fillText('GAME  OVER', cx, maze.centerPx(0, 17).py);
    ctx.fillStyle = COLORS.text;
    ctx.font = `${TILE * 0.7}px "Courier New", monospace`;
    ctx.fillText('press ENTER', cx, maze.centerPx(0, 20).py);
  } else if (state.phase === PHASE.MENU) {
    ctx.fillStyle = COLORS.pacman;
    ctx.font = `${TILE * 1.6}px "Courier New", monospace`;
    ctx.fillText('PAC-MAN', cx, maze.centerPx(0, 11).py);
    ctx.fillStyle = COLORS.text;
    ctx.font = `${TILE * 0.75}px "Courier New", monospace`;
    ctx.fillText('press ENTER to start', cx, maze.centerPx(0, 17).py);
    ctx.font = `${TILE * 0.6}px "Courier New", monospace`;
    ctx.fillText('arrows / WASD to move', cx, maze.centerPx(0, 20).py);
  }
}

// --- utils ----------------------------------------------------------------
function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export { COLORS };
