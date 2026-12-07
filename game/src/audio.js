// audio.js — all sound is synthesised with WebAudio, no audio files.
// A kick is a filtered thump, the whistle is a square-wave trill, a goal is
// a noise swell (the crowd) plus a rising horn. Everything is guarded so the
// game still runs where audio is unavailable.

let ctx = null;
let muted = false;

function audioContext() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

/** Call from the first user gesture so the browser unlocks audio. */
export function unlockAudio() {
  const ac = audioContext();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}

export function setMuted(value) {
  muted = !!value;
}

export function isMuted() {
  return muted;
}

function envelope(gainNode, t0, peak, seconds) {
  gainNode.gain.setValueAtTime(0.0001, t0);
  gainNode.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
}

function tone({ type = 'sine', from = 440, to = null, seconds = 0.2, peak = 0.2, when = 0 }) {
  if (muted) return;
  const ac = audioContext();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
  envelope(gain, t0, peak, seconds);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

function noise({ seconds = 0.5, peak = 0.25, lowpass = 1200, when = 0 }) {
  if (muted) return;
  const ac = audioContext();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const len = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = ac.createGain();
  envelope(gain, t0, peak, seconds);
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(t0);
  source.stop(t0 + seconds + 0.05);
}

/** Short thump when a foot meets the ball; harder kicks thump lower. */
export function playKick(power = 0.5) {
  tone({ type: 'sine', from: 150 - power * 60, to: 55, seconds: 0.12, peak: 0.22 + power * 0.2 });
  noise({ seconds: 0.05, peak: 0.08, lowpass: 900 });
}

/** A soft tick for a pass. */
export function playPass() {
  tone({ type: 'triangle', from: 340, to: 210, seconds: 0.08, peak: 0.12 });
}

/** Referee whistle: one blast, or two short + one long for full time. */
export function playWhistle(kind = 'kickoff') {
  if (kind === 'fulltime') {
    tone({ type: 'square', from: 2350, seconds: 0.22, peak: 0.07 });
    tone({ type: 'square', from: 2350, seconds: 0.22, peak: 0.07, when: 0.28 });
    tone({ type: 'square', from: 2350, seconds: 0.7, peak: 0.08, when: 0.56 });
  } else if (kind === 'goal') {
    tone({ type: 'square', from: 2350, seconds: 0.5, peak: 0.07 });
  } else {
    tone({ type: 'square', from: 2350, seconds: 0.35, peak: 0.07 });
  }
}

/** Crowd roar + horn when the ball crosses the line. */
export function playGoalCheer() {
  noise({ seconds: 1.8, peak: 0.3, lowpass: 1600 });
  tone({ type: 'sawtooth', from: 220, to: 440, seconds: 0.9, peak: 0.06 });
  tone({ type: 'sawtooth', from: 277, to: 554, seconds: 0.9, peak: 0.05, when: 0.08 });
}

/** A disappointed "ooh" from the stands when a shot misses. */
export function playCrowdOoh() {
  noise({ seconds: 0.7, peak: 0.14, lowpass: 800 });
}

/** UI click on menus and buttons. */
export function playClick() {
  tone({ type: 'triangle', from: 660, to: 520, seconds: 0.06, peak: 0.1 });
}
