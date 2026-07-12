// test/core.test.js
// Runs the deterministic core headlessly (no browser) to verify game logic.
//   node test/core.test.js
//
// Exercises: maze integrity + pellet reachability, movement & pellet eating,
// frightened mode + ghost eating, and cross-run determinism.

import { CLASSIC } from '../assets/levels/classic.js';
import { Maze, tileOf } from '../core/maze.js';
import { T, PHASE, MODE, DIR, VEC } from '../core/constants.js';
import { createGameState } from '../core/state.js';
import { update } from '../core/update.js';
import { pacTile } from '../core/pacman.js';

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) { passed += 1; }
  else { failed += 1; console.error('  ✗ FAIL:', msg); }
}
function section(name) { console.log('\n' + name); }

// --- 1. Maze integrity ----------------------------------------------------
section('Maze integrity');
const maze = new Maze(CLASSIC);
assert(maze.rows === 31, `31 rows (got ${maze.rows})`);
assert(maze.cols === 28, `28 cols (got ${maze.cols})`);
assert(CLASSIC.layout.every((r) => r.length === 28), 'every row is 28 chars wide');

// Ghost-house interior is HOUSE, gate is GATE, tunnel edges are TUNNEL.
assert(maze.typeAt(13, 14) === T.HOUSE, 'house interior classified');
assert(maze.typeAt(13, 12) === T.GATE, 'gate classified');
assert(maze.typeAt(0, 14) === T.TUNNEL, 'tunnel edge classified');

// --- 2. Pellet reachability (BFS flood fill from Pacman's spawn) ----------
section('Pellet reachability');
function reachable(maze) {
  const start = CLASSIC.spawns.pacman;
  const seen = new Set();
  const key = (x, y) => `${x},${y}`;
  const q = [{ x: start.x, y: start.y }];
  seen.add(key(start.x, start.y));
  while (q.length) {
    const { x, y } = q.shift();
    for (const d of Object.values(VEC)) {
      if (d.x === 0 && d.y === 0) continue;
      const nx = maze.wrapX(x + d.x);
      const ny = y + d.y;
      if (!maze.inBounds(nx, ny)) continue;
      if (!maze.isWalkable(nx, ny, 'pacman')) continue;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      q.push({ x: nx, y: ny });
    }
  }
  return seen;
}
const seen = reachable(maze);
let pelletCount = 0;
let unreachable = 0;
for (let y = 0; y < maze.rows; y++) {
  for (let x = 0; x < maze.cols; x++) {
    const t = maze.typeAt(x, y);
    if (t === T.PELLET || t === T.POWER) {
      pelletCount += 1;
      if (!seen.has(`${x},${y}`)) unreachable += 1;
    }
  }
}
console.log(`  pellets: ${pelletCount}, unreachable: ${unreachable}`);
assert(pelletCount > 200, `plenty of pellets (${pelletCount})`);
assert(unreachable === 0, `every pellet reachable (${unreachable} unreachable)`);

// Count power pellets.
let powers = 0;
for (let y = 0; y < maze.rows; y++)
  for (let x = 0; x < maze.cols; x++)
    if (maze.typeAt(x, y) === T.POWER) powers += 1;
assert(powers === 4, `4 power pellets (got ${powers})`);

// --- 3. Movement + pellet eating ------------------------------------------
section('Movement & eating');
// A greedy driver that walks Pacman around eating pellets, to prove the sim
// runs for a long time without throwing and that score/pellets track.
function driveToPlaying(state) {
  update(state, { start: true });          // MENU -> READY
  while (state.phase === PHASE.READY) update(state, {});
}
function greedyDir(state) {
  // Pick any legal direction that isn't a reversal; prefer one leading to a pellet.
  const pac = state.pacman;
  const { x, y } = pacTile(pac);
  const order = [DIR.UP, DIR.LEFT, DIR.DOWN, DIR.RIGHT];
  let fallback = null;
  for (const d of order) {
    const v = VEC[d];
    const nx = state.maze.wrapX(x + v.x);
    if (!state.maze.isWalkable(nx, y + v.y, 'pacman')) continue;
    const t = state.maze.typeAt(nx, y + v.y);
    if (t === T.PELLET || t === T.POWER) return d;
    if (!fallback) fallback = d;
  }
  return fallback || pac.dir;
}
{
  const state = createGameState(CLASSIC, 0);
  driveToPlaying(state);
  assert(state.phase === PHASE.PLAYING, 'reached PLAYING after READY');

  const before = state.maze.remaining();
  let steps = 0;
  let threw = false;
  try {
    // Change desired direction only at tile centers (like a real player).
    let desired = state.pacman.dir;
    while (steps < 4000 && state.phase === PHASE.PLAYING) {
      const pac = state.pacman;
      if ((pac.px - 8) % 16 === 0 && (pac.py - 8) % 16 === 0) desired = greedyDir(state);
      update(state, { desired });
      steps += 1;
    }
  } catch (e) {
    threw = true;
    console.error('  threw:', e && e.stack ? e.stack : e);
  }
  assert(!threw, 'no exception over 4000 steps');
  assert(state.score > 0, `score increased (${state.score})`);
  assert(
    state.maze.remaining() < before,
    `pellets consumed (${before} -> ${state.maze.remaining()})`
  );
  console.log(`  ran ${steps} steps, score=${state.score}, phase=${state.phase}`);
}

// --- 4. Frightened mode + ghost eating ------------------------------------
section('Frightened mode');
{
  const state = createGameState(CLASSIC, 0);
  driveToPlaying(state);
  // Teleport Pacman onto a power pellet and step so he eats it.
  const pw = { x: 1, y: 3 }; // known power-pellet tile
  assert(state.maze.typeAt(pw.x, pw.y) === T.POWER, 'located a power pellet');
  const c = state.maze.centerPx(pw.x, pw.y);
  state.pacman.px = c.px; state.pacman.py = c.py; state.pacman.dir = DIR.NONE;
  update(state, {});
  assert(state.frightened, 'power pellet started frightened mode');
  const anyFright = state.ghosts.some((g) => g.mode === MODE.FRIGHTENED);
  assert(anyFright, 'at least one ghost became frightened');

  // Force-eat a frightened ghost by moving it onto Pacman.
  const g = state.ghosts.find((x) => x.mode === MODE.FRIGHTENED);
  g.px = state.pacman.px; g.py = state.pacman.py;
  const scoreBefore = state.score;
  update(state, {});
  assert(state.score >= scoreBefore + 200, `ate ghost for >=200 (got +${state.score - scoreBefore})`);
  assert(g.mode === MODE.EYES, 'eaten ghost became EYES');
}

// --- 5. Determinism -------------------------------------------------------
section('Determinism');
function runScripted(seed) {
  const state = createGameState(CLASSIC, 0, seed);
  driveToPlaying(state);
  let desired = state.pacman.dir;
  for (let i = 0; i < 1500 && state.phase === PHASE.PLAYING; i++) {
    const pac = state.pacman;
    if ((pac.px - 8) % 16 === 0 && (pac.py - 8) % 16 === 0) desired = greedyDir(state);
    update(state, { desired });
  }
  return { score: state.score, remaining: state.maze.remaining(), phase: state.phase };
}
const a = runScripted(777);
const b = runScripted(777);
assert(a.score === b.score && a.remaining === b.remaining, 'identical runs produce identical results');
console.log(`  run A: ${JSON.stringify(a)}`);

// --- Summary --------------------------------------------------------------
console.log(`\n${failed === 0 ? '✓ ALL PASSED' : '✗ FAILURES'}: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
