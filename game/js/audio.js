// audio.js — hand-rolled WebAudio synth: every sound is generated, no files.
let audioCtx = null;
let muted = false;

export function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() { return muted; }

function tone(freqA, freqB, dur, type, gain, delay) {
  const ctx = ensureAudio();
  if (!ctx || muted) return;
  const t = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freqA, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t + dur);
  g.gain.setValueAtTime(gain || 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, filterFreq, gain, delay, type) {
  const ctx = ensureAudio();
  if (!ctx || muted) return;
  const t = ctx.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type || "lowpass";
  f.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain || 0.15, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

export function playChop() { noiseBurst(0.09, 900, 0.22); tone(140, 70, 0.08, "triangle", 0.1); }
export function playMine() { noiseBurst(0.06, 2600, 0.14, 0, "highpass"); tone(520, 300, 0.06, "square", 0.05); }
export function playPickup() { tone(660, 660, 0.07, "sine", 0.1); tone(990, 990, 0.09, "sine", 0.1, 0.06); }
export function playCraft() { noiseBurst(0.07, 1200, 0.16); noiseBurst(0.07, 1200, 0.16, 0.12); tone(440, 660, 0.14, "triangle", 0.08, 0.22); }
export function playBuild() { noiseBurst(0.1, 700, 0.2); noiseBurst(0.1, 700, 0.18, 0.14); tone(220, 330, 0.16, "triangle", 0.09, 0.28); }
export function playHit() { noiseBurst(0.08, 1500, 0.2); tone(200, 90, 0.1, "sawtooth", 0.08); }
export function playHurt() { tone(300, 140, 0.18, "sawtooth", 0.14); noiseBurst(0.1, 800, 0.12); }
export function playEat() { tone(300, 200, 0.08, "sine", 0.1); tone(280, 190, 0.08, "sine", 0.1, 0.12); tone(500, 700, 0.12, "sine", 0.08, 0.26); }
export function playDrink() { tone(400, 900, 0.22, "sine", 0.09); tone(700, 1100, 0.14, "sine", 0.06, 0.1); }
export function playWolfGrowl() { tone(90, 60, 0.5, "sawtooth", 0.13); tone(95, 65, 0.5, "square", 0.05, 0.05); }
export function playBoarSnort() { noiseBurst(0.14, 500, 0.2); tone(120, 70, 0.16, "square", 0.09); }
export function playThunder() { noiseBurst(1.4, 220, 0.3); noiseBurst(0.5, 900, 0.16, 0.05); }
export function playFireWhoosh() { noiseBurst(0.4, 600, 0.14); }
export function playNightSting() { tone(196, 196, 0.4, "triangle", 0.1); tone(147, 147, 0.6, "triangle", 0.1, 0.3); }
export function playDawnChime() { tone(523, 523, 0.16, "sine", 0.09); tone(659, 659, 0.16, "sine", 0.09, 0.14); tone(784, 784, 0.26, "sine", 0.09, 0.28); }
export function playWinJingle() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.3, "triangle", 0.12, i * 0.16)); }
export function playLoseTone() { tone(392, 392, 0.3, "triangle", 0.12); tone(330, 330, 0.3, "triangle", 0.12, 0.28); tone(262, 196, 0.7, "triangle", 0.12, 0.56); }
