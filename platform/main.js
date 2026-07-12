// platform/main.js
// Game-loop wiring: fixed-timestep simulation + decoupled rendering
// (system-design §3, §10). This is the only place simulation, rendering,
// input, and persistence meet.

import { CLASSIC } from '../assets/levels/classic.js';
import { PHASE, FPS } from '../core/constants.js';
import { createGameState, setupLevel } from '../core/state.js';
import { update } from '../core/update.js';
import { draw, canvasSize } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const DT = 1000 / FPS;        // fixed step in ms
const MAX_STEPS = 5;          // clamp catch-up to avoid a spiral of death
const SCALE = 2;              // integer upscale for crisp pixels
const HS_KEY = 'pacman.highScore';

function main() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  // Build state + a fully placed board so the menu shows an attract screen.
  const highScore = Number(localStorage.getItem(HS_KEY) || 0);
  const state = createGameState(CLASSIC, highScore);
  setupLevel(state);
  state.phase = PHASE.MENU;

  // Size the canvas from the maze dimensions.
  const size = canvasSize(state.maze);
  canvas.width = size.w * SCALE;
  canvas.height = size.h * SCALE;
  canvas.style.width = `${size.w * SCALE}px`;
  canvas.style.height = `${size.h * SCALE}px`;
  ctx.imageSmoothingEnabled = false;

  const input = createInput(window);
  const audio = createAudio();
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') audio.toggleMute();
  });

  let previous = performance.now();
  let accumulator = 0;

  function frame(now) {
    accumulator += now - previous;
    previous = now;
    if (accumulator > DT * 20) accumulator = DT * 20; // avoid huge jumps

    const held = input.poll();
    const paused = input.isPaused();

    let steps = 0;
    while (accumulator >= DT && steps < MAX_STEPS) {
      // Apply the one-shot "start" only on the first sub-step of the frame.
      const stepInput = { desired: held.desired, start: steps === 0 ? held.start : false };
      if (!paused) {
        update(state, stepInput);
        if (state.events.length) audio.play(state.events);
      }
      accumulator -= DT;
      steps += 1;
    }
    // If we bailed on MAX_STEPS, drop the backlog.
    if (steps >= MAX_STEPS) accumulator = 0;

    // Persist high score when it changes.
    if (state.highScore > highScoreRef.value) {
      highScoreRef.value = state.highScore;
      try { localStorage.setItem(HS_KEY, String(state.highScore)); } catch (_) {}
    }

    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    draw(ctx, state);
    if (paused) drawPaused(ctx, size);

    requestAnimationFrame(frame);
  }

  const highScoreRef = { value: highScore };
  requestAnimationFrame(frame);
}

function drawPaused(ctx, size) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, size.w, size.h);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '16px "Courier New", monospace';
  ctx.fillText('PAUSED  (press P)', size.w / 2, size.h / 2);
}

window.addEventListener('DOMContentLoaded', main);
