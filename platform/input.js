// platform/input.js
// Raw keyboard input -> desired direction + start signal (system-design §10).

import { DIR } from '../core/constants.js';

const KEY_TO_DIR = {
  ArrowUp: DIR.UP, ArrowDown: DIR.DOWN, ArrowLeft: DIR.LEFT, ArrowRight: DIR.RIGHT,
  KeyW: DIR.UP, KeyS: DIR.DOWN, KeyA: DIR.LEFT, KeyD: DIR.RIGHT,
};

export function createInput(target = window) {
  const state = { desired: DIR.NONE, start: false, paused: false };
  // Track pressed direction keys so releasing one falls back to another held key.
  const pressed = [];

  target.addEventListener('keydown', (e) => {
    if (KEY_TO_DIR[e.code]) {
      e.preventDefault();
      const d = KEY_TO_DIR[e.code];
      if (!pressed.includes(d)) pressed.push(d);
      state.desired = d;
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      state.start = true;
    } else if (e.code === 'KeyP') {
      state.paused = !state.paused;
    }
  });

  target.addEventListener('keyup', (e) => {
    const d = KEY_TO_DIR[e.code];
    if (d) {
      const i = pressed.indexOf(d);
      if (i >= 0) pressed.splice(i, 1);
      if (pressed.length) state.desired = pressed[pressed.length - 1];
    }
  });

  return {
    // Returns the input for one simulation step and clears one-shot signals.
    poll() {
      const snapshot = { desired: state.desired, start: state.start };
      state.start = false; // consume the edge
      return snapshot;
    },
    isPaused: () => state.paused,
  };
}
