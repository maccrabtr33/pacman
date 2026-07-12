// platform/audio.js
// Minimal WebAudio blips for game events (optional; system-design §10).
// Kept tiny and dependency-free; safe to no-op if audio is unavailable.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    return ctx;
  }

  function blip(freq, dur, type = 'square', gain = 0.05) {
    if (muted) return;
    const a = ac();
    if (!a) return;
    if (a.state === 'suspended') a.resume();
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.value = gain;
    osc.connect(g).connect(a.destination);
    const now = a.currentTime;
    osc.start(now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.stop(now + dur);
  }

  let wakaHi = false;
  const SFX = {
    pellet: () => { blip(wakaHi ? 520 : 340, 0.06); wakaHi = !wakaHi; },
    power: () => blip(180, 0.25, 'sawtooth', 0.06),
    eatGhost: () => blip(720, 0.18, 'triangle', 0.07),
    fruit: () => blip(880, 0.2, 'triangle', 0.07),
    death: () => { blip(400, 0.5, 'sawtooth', 0.07); setTimeout(() => blip(120, 0.5, 'sawtooth', 0.07), 200); },
  };

  return {
    play(events) { for (const e of events) SFX[e]?.(); },
    toggleMute() { muted = !muted; return muted; },
  };
}
