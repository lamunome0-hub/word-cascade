// Word Cascade — every sound is synthesized with WebAudio: no audio files,
// no network, just a few oscillator blips. Silent until the first gesture
// (browsers demand it) and silent in screenshot mode.
let ctx = null;
let enabled = false;

export function enableAudio() {
  enabled = true;
}

function audio() {
  if (!enabled) return null;
  try {
    if (ctx === null) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, seconds, type, gain) {
  const ac = audio();
  if (ac === null) return;
  try {
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + seconds);
    osc.connect(amp).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + seconds);
  } catch {
    // Sound is garnish: a failure here must never break the game.
  }
}

/** A tile joins the trace. */
export function tickSound() {
  tone(620, 0.05, 'sine', 0.06);
}

/** A word scored: a rising two-note pop. */
export function popSound() {
  tone(520, 0.09, 'triangle', 0.12);
  setTimeout(() => tone(780, 0.12, 'triangle', 0.12), 70);
}

/** A word was rejected: a low buzz. */
export function badSound() {
  tone(160, 0.18, 'sawtooth', 0.08);
}

/** The bonus word: a little fanfare. */
export function bonusSound() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.12), i * 90));
}

/** The round ended: a soft chime. */
export function roundSound() {
  tone(392, 0.2, 'sine', 0.1);
  setTimeout(() => tone(523, 0.25, 'sine', 0.1), 150);
}
