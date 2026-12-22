// audio.js — tiny WebAudio synth: engine hum pitched by speed, countdown
// beeps, item chimes, spin whistles and a finish fanfare. No audio files.

let ctx = null, engine = null, engineGain = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
  } catch { ctx = null; }
}

export function setMuted(m) {
  muted = m;
  if (engineGain) engineGain.gain.value = 0;
}
export function isMuted() { return muted; }

export function engineSound(speedRatio, racing) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(55 + speedRatio * 165, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.028 + speedRatio * 0.03 : 0, t, 0.09);
}

function tone(freq, dur, type = 'square', vol = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  countBeep: () => tone(440, 0.16, 'square', 0.14),
  goBeep: () => tone(880, 0.42, 'square', 0.16),
  pickup: () => { tone(990, 0.09, 'sine', 0.14); tone(1320, 0.12, 'sine', 0.14, null, 0.07); },
  itemReady: () => tone(1560, 0.1, 'triangle', 0.12),
  boost: () => tone(300, 0.38, 'sawtooth', 0.1, 980),
  driftTier: tier => tone(tier === 2 ? 1180 : 840, 0.09, 'triangle', 0.1),
  comet: () => tone(1500, 0.3, 'sawtooth', 0.07, 500),
  spin: () => tone(900, 0.5, 'square', 0.11, 220),
  shield: () => tone(660, 0.22, 'sine', 0.12, 990),
  shieldPop: () => tone(1200, 0.18, 'triangle', 0.13, 500),
  star: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.16, 'triangle', 0.12, null, i * 0.09)),
  lap: () => { tone(1046, 0.14, 'triangle', 0.13); tone(1318, 0.2, 'triangle', 0.13, null, 0.12); },
  fanfare: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
    tone(f, 0.24, 'triangle', 0.15, null, i * 0.16)),
};
