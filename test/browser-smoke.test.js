// test/browser-smoke.test.js
// Headless smoke test of the *platform* layer (render + input + loop) using
// stubbed DOM/canvas globals. No real browser required.
//   node test/browser-smoke.test.js
//
// This can't verify pixels, but it proves the browser code path imports,
// wires up, and drives the simulation without runtime errors — and that
// gameplay actually progresses (score text is drawn and grows).

let passed = 0, failed = 0;
const assert = (c, m) => { c ? passed++ : (failed++, console.error('  ✗', m)); };

// --- Fake 2D canvas context: records fillText, no-ops everything else ------
const drawnText = [];
function makeCtx() {
  const handler = {
    get(_t, prop) {
      if (prop === 'fillText') return (s) => drawnText.push(String(s));
      if (prop === 'measureText') return () => ({ width: 10 });
      // any other method -> no-op; any property read -> undefined-ish
      return typeof prop === 'string' ? (() => {}) : undefined;
    },
    set() { return true; }, // absorb fillStyle/font/etc.
  };
  return new Proxy({}, handler);
}

// --- Minimal event target ------------------------------------------------
function bus() {
  const map = new Map();
  return {
    addEventListener(type, fn) { (map.get(type) || map.set(type, []).get(type)).push(fn); },
    dispatch(type, evt = {}) { (map.get(type) || []).forEach((fn) => fn({ preventDefault() {}, ...evt })); },
  };
}

// --- Install globals BEFORE importing main.js ----------------------------
const win = bus();
let nowMs = 0;
const rafQueue = [];
const store = {};

global.window = Object.assign(win, {
  addEventListener: win.addEventListener,
  AudioContext: undefined,
  webkitAudioContext: undefined,
});
global.document = {
  getElementById: () => ({ getContext: () => makeCtx(), style: {}, width: 0, height: 0 }),
  addEventListener: win.addEventListener,
};
global.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = v; },
};
global.performance = { now: () => nowMs };
global.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };

// --- Boot the game --------------------------------------------------------
await import('../platform/main.js');
win.dispatch('DOMContentLoaded');
assert(rafQueue.length > 0, 'main() scheduled the first animation frame');

function pump(frames, perFrameMs = 16.7) {
  for (let i = 0; i < frames; i++) {
    const cb = rafQueue.shift();
    if (!cb) break;
    nowMs += perFrameMs;
    cb(nowMs);
  }
}

console.log('Browser platform smoke');
let threw = false;
try {
  pump(5);                                   // draw the MENU (attract screen)
  const sawMenu = drawnText.some((t) => t.includes('PAC-MAN') || t.includes('ENTER'));
  assert(sawMenu, 'menu screen rendered');

  win.dispatch('keydown', { code: 'Enter' }); // start the game
  pump(200);                                  // through READY into PLAYING

  // Drive Pacman around a bit.
  const dirs = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'];
  for (let i = 0; i < 30; i++) {
    win.dispatch('keydown', { code: dirs[i % 4] });
    pump(30);
  }

  // Score is drawn as a zero-padded number in the HUD; find the max seen.
  const nums = drawnText.map((t) => Number(t)).filter((n) => Number.isFinite(n));
  const maxScore = Math.max(0, ...nums);
  assert(maxScore > 0, `score advanced during play (max drawn number = ${maxScore})`);

  // Pause toggling shouldn't throw.
  win.dispatch('keydown', { code: 'KeyP' });
  pump(10);
  win.dispatch('keydown', { code: 'KeyP' });
  pump(10);
} catch (e) {
  threw = true;
  console.error('  threw:', e && e.stack ? e.stack : e);
}
assert(!threw, 'platform ran many frames without throwing');
assert(rafQueue.length > 0, 'loop is still scheduling frames (alive)');

console.log(`\n${failed === 0 ? '✓ ALL PASSED' : '✗ FAILURES'}: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
