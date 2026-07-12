// core/scoring.js
// Score + ghost-combo rules (system-design §8). Pure logic.

import { SCORE } from './constants.js';

export function addScore(state, points) {
  state.score += points;
  // Extra life at the threshold (once).
  if (!state.extraLifeAwarded && state.score >= SCORE.EXTRA_LIFE) {
    state.lives += 1;
    state.extraLifeAwarded = true;
  }
  if (state.score > state.highScore) state.highScore = state.score;
}

// Points for eating the Nth ghost in the current frightened chain.
export function ghostPoints(combo) {
  const chain = SCORE.GHOST_CHAIN;
  return chain[Math.min(combo, chain.length - 1)];
}
