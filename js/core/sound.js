// All sounds are synthesised with the Web Audio API, so they work offline with no audio files.
import { store } from './store.js';

let ctx = null;
let master = null;
let noiseBuf = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

const enabled = () => store.settings.sound && ac();

function curve(param, pts, t0) {
  param.setValueAtTime(pts[0][1], t0 + pts[0][0]);
  for (let i = 1; i < pts.length; i++) param.linearRampToValueAtTime(pts[i][1], t0 + pts[i][0]);
}

function chain(src, { filter, trem }, t0, end) {
  let node = src;
  if (filter) {
    const bq = ctx.createBiquadFilter();
    bq.type = filter.type || 'lowpass';
    bq.Q.value = filter.q ?? 1;
    curve(bq.frequency, Array.isArray(filter.f) ? filter.f : [[0, filter.f]], t0);
    node.connect(bq);
    node = bq;
  }
  if (trem) {
    const tg = ctx.createGain();
    tg.gain.value = 1 - trem.depth;
    lfo(tg.gain, trem, t0, end);
    node.connect(tg);
    node = tg;
  }
  return node;
}

function lfo(param, { rate, depth }, t0, end) {
  const l = ctx.createOscillator();
  l.frequency.value = rate;
  const lg = ctx.createGain();
  lg.gain.value = depth;
  l.connect(lg);
  lg.connect(param);
  l.start(t0);
  l.stop(end);
}

// A single oscillator voice. f / g are [time, value] envelopes.
function voice({ type = 'sawtooth', at = 0, f, g, filter, vib, trem, detune = 0 }) {
  const t0 = ctx.currentTime + 0.01 + at;
  const end = t0 + g[g.length - 1][0] + 0.05;
  const o = ctx.createOscillator();
  o.type = type;
  o.detune.value = detune;
  curve(o.frequency, f, t0);
  const gain = ctx.createGain();
  gain.gain.value = 0;
  curve(gain.gain, g, t0);
  chain(o, { filter, trem }, t0, end).connect(gain);
  gain.connect(master);
  if (vib) lfo(o.frequency, vib, t0, end);
  o.start(t0);
  o.stop(end);
}

function noise({ at = 0, g, filter, trem }) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + 0.01 + at;
  const end = t0 + g[g.length - 1][0] + 0.05;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  curve(gain.gain, g, t0);
  chain(src, { filter, trem }, t0, end).connect(gain);
  gain.connect(master);
  src.start(t0);
  src.stop(end);
}

const note = (freq, at, dur, type = 'triangle', vol = 0.3) =>
  voice({ type, at, f: [[0, freq]], g: [[0, 0], [0.01, vol], [dur * 0.6, vol * 0.7], [dur, 0]] });

// ---------- animal sounds (playful approximations) ----------
const ANIMALS = {
  cow() {
    voice({ f: [[0, 95], [0.25, 125], [0.9, 118], [1.35, 88]], g: [[0, 0], [0.15, 0.55], [1.1, 0.45], [1.4, 0]],
      filter: { f: [[0, 300], [0.3, 950], [1.4, 380]], q: 2 } });
    voice({ f: [[0, 190], [0.25, 250], [0.9, 236], [1.35, 176]], g: [[0, 0], [0.15, 0.15], [1.1, 0.12], [1.4, 0]],
      filter: { f: 700, q: 1 }, detune: 8 });
  },
  cat() {
    voice({ f: [[0, 460], [0.22, 780], [0.5, 720], [0.85, 430]], g: [[0, 0], [0.08, 0.35], [0.6, 0.3], [0.9, 0]],
      filter: { type: 'bandpass', f: [[0, 700], [0.25, 1700], [0.9, 800]], q: 3 } });
    voice({ type: 'triangle', f: [[0, 460], [0.22, 780], [0.5, 720], [0.85, 430]], g: [[0, 0], [0.08, 0.15], [0.9, 0]] });
  },
  dog() {
    [0, 0.32].forEach((at) => {
      voice({ at, f: [[0, 380], [0.04, 440], [0.18, 170]], g: [[0, 0], [0.02, 0.65], [0.2, 0]], filter: { f: [[0, 1900], [0.2, 500]] } });
      noise({ at, g: [[0, 0], [0.01, 0.25], [0.13, 0]], filter: { f: 1500 } });
    });
  },
  rooster() {
    [[0, 0.16, 560, 660], [0.19, 0.16, 820, 860], [0.38, 0.16, 760, 820], [0.58, 0.8, 980, 700]].forEach(([at, d, a, b]) =>
      voice({ at, f: [[0, a], [d * 0.3, b + 40], [d, b]], g: [[0, 0], [0.03, 0.4], [d - 0.05, 0.35], [d, 0]],
        filter: { type: 'bandpass', f: 1800, q: 2 }, vib: { rate: 9, depth: 18 } }));
  },
  duck() {
    [0, 0.28].forEach((at) => {
      voice({ at, f: [[0, 520], [0.18, 380]], g: [[0, 0], [0.02, 0.5], [0.18, 0]], filter: { type: 'bandpass', f: [[0, 1400], [0.18, 900]], q: 6 } });
      voice({ at, type: 'square', f: [[0, 260], [0.18, 190]], g: [[0, 0], [0.02, 0.12], [0.18, 0]], filter: { f: 1200 } });
    });
  },
  sheep() {
    voice({ f: [[0, 380], [0.9, 330]], g: [[0, 0], [0.08, 0.45], [0.8, 0.35], [1, 0]],
      filter: { type: 'bandpass', f: [[0, 900], [1, 1150]], q: 2 }, vib: { rate: 7, depth: 24 }, trem: { rate: 7, depth: 0.3 } });
  },
  frog() {
    [0, 0.36].forEach((at) =>
      voice({ at, type: 'square', f: [[0, 150], [0.24, 105]], g: [[0, 0], [0.02, 0.4], [0.24, 0]], filter: { f: 900 }, trem: { rate: 32, depth: 0.45 } }));
  },
  bird() {
    [0, 0.15, 0.3, 0.55, 0.7].forEach((at) =>
      voice({ at, type: 'sine', f: [[0, 2600], [0.08, 4300]], g: [[0, 0], [0.01, 0.3], [0.09, 0]] }));
  },
  horse() {
    voice({ f: [[0, 700], [0.2, 1350], [1.0, 900], [1.45, 480]], g: [[0, 0], [0.1, 0.4], [1.2, 0.3], [1.5, 0]],
      filter: { type: 'bandpass', f: [[0, 1500], [1.5, 900]], q: 2 }, vib: { rate: 14, depth: 80 } });
  },
  pig() {
    [0, 0.26].forEach((at) => {
      voice({ at, type: 'square', f: [[0, 230], [0.16, 170]], g: [[0, 0], [0.02, 0.4], [0.17, 0]], filter: { f: [[0, 900], [0.17, 450]], q: 4 } });
      noise({ at, g: [[0, 0], [0.02, 0.2], [0.15, 0]], filter: { f: 600 } });
    });
  },
  lion() {
    noise({ g: [[0, 0], [0.3, 0.8], [1.0, 0.6], [1.6, 0]], filter: { f: [[0, 200], [0.4, 750], [1.6, 250]], q: 3 } });
    voice({ f: [[0, 90], [0.4, 140], [1.6, 70]], g: [[0, 0], [0.3, 0.4], [1.0, 0.35], [1.6, 0]], filter: { f: 500 }, trem: { rate: 18, depth: 0.3 } });
  },
  owl() {
    [[0, 0.35], [0.5, 0.25], [0.85, 0.6]].forEach(([at, d]) => {
      voice({ at, type: 'sine', f: [[0, 420], [d, 370]], g: [[0, 0], [0.06, 0.5], [d - 0.05, 0.4], [d, 0]] });
      voice({ at, type: 'triangle', f: [[0, 840], [d, 740]], g: [[0, 0], [0.06, 0.06], [d, 0]] });
    });
  },
  bee() {
    voice({ f: [[0, 220], [0.4, 245], [0.8, 210], [1.2, 235]], g: [[0, 0], [0.1, 0.25], [1.1, 0.25], [1.3, 0]],
      filter: { f: 1300 }, vib: { rate: 5, depth: 12 }, trem: { rate: 40, depth: 0.2 } });
  },
  mouse() {
    [0, 0.16, 0.32].forEach((at) =>
      voice({ at, type: 'sine', f: [[0, 3200], [0.07, 3900], [0.1, 3400]], g: [[0, 0], [0.01, 0.25], [0.1, 0]] }));
  },
  elephant() {
    voice({ f: [[0, 450], [0.2, 820], [0.8, 760], [1.2, 500]], g: [[0, 0], [0.08, 0.5], [1.0, 0.45], [1.25, 0]],
      filter: { type: 'bandpass', f: [[0, 1200], [0.3, 2200], [1.2, 1000]], q: 4 }, vib: { rate: 9, depth: 30 } });
    noise({ g: [[0, 0], [0.1, 0.12], [1.1, 0.1], [1.25, 0]], filter: { type: 'bandpass', f: 2000, q: 2 } });
  },
};

const PENTA = [0, 2, 4, 7, 9];

export const sound = {
  unlock() { if (store.settings.sound) ac(); },
  tap() { if (enabled()) voice({ type: 'sine', f: [[0, 700], [0.05, 500]], g: [[0, 0], [0.005, 0.15], [0.06, 0]] }); },
  flip() { if (enabled()) noise({ g: [[0, 0], [0.005, 0.35], [0.08, 0]], filter: { type: 'bandpass', f: [[0, 1800], [0.08, 3500]], q: 1 } }); },
  tick() { if (enabled()) note(880, 0, 0.12, 'sine', 0.25); },
  /** Quick, higher tick for the last seconds of a countdown. */
  urgentTick() {
    if (enabled()) voice({ type: 'square', f: [[0, 1900], [0.03, 1500]], g: [[0, 0], [0.003, 0.06], [0.04, 0]], filter: { f: 2500 } });
  },
  /** Chime for a correct step; pitch rises with each step. */
  chime(n = 1) {
    if (!enabled()) return;
    const f = 523 * 2 ** (Math.min(n - 1, 30) / 15);
    note(f, 0, 0.35, 'sine', 0.22);
    note(f * 2, 0.02, 0.25, 'sine', 0.06);
  },
  /** Losing a life. */
  lifeLost() {
    if (enabled()) voice({ type: 'triangle', f: [[0, 440], [0.4, 180]], g: [[0, 0], [0.02, 0.3], [0.45, 0]] });
  },
  /** Very quiet clock tick for timed games. */
  softTick() {
    if (enabled()) voice({ type: 'sine', f: [[0, 1500], [0.03, 1100]], g: [[0, 0], [0.003, 0.07], [0.04, 0]] });
  },
  match() {
    if (!enabled()) return;
    note(660, 0, 0.15); note(880, 0.1, 0.15); note(1320, 0.2, 0.35);
  },
  good(n = 1) {
    if (!enabled()) return;
    const i = Math.min(n - 1, 24);
    const semi = 12 * Math.floor(i / 5) + PENTA[i % 5];
    note(392 * 2 ** (semi / 12), 0, 0.25, 'triangle', 0.35);
  },
  wrong() {
    if (enabled()) voice({ type: 'square', f: [[0, 220], [0.35, 130]], g: [[0, 0], [0.02, 0.22], [0.35, 0]], filter: { f: 900 } });
  },
  turn() { if (enabled()) { note(523, 0, 0.12, 'sine'); note(784, 0.1, 0.2, 'sine'); } },
  win() {
    if (!enabled()) return;
    [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.12, 0.25));
    [523, 659, 784, 1047].forEach((f) => note(f, 0.55, 0.9, 'triangle', 0.18));
  },
  animal(name) { if (enabled() && ANIMALS[name]) ANIMALS[name](); },
};
