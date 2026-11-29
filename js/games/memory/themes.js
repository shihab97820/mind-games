// Memory Cards (Sequence): card faces, options and limits.
// To add a theme, add an object to SEQ_THEMES: { id, icon, label, seqDeck(n) -> [{ key, html }] }.
import { store } from '../../core/store.js';

export const CARD_CHIPS = [6, 10, 15, 20, 30, 40];
export const CARDS_MIN = 3;
export const CARDS_MAX = 60;
export const PREVIEW_CHIPS = [1, 2, 3, 5, 10];
export const PREVIEW_MIN = 1;
export const PREVIEW_MAX = 60;

export const clampCards = (n) => Math.max(CARDS_MIN, Math.min(CARDS_MAX, Math.round(Number(n) || 10)));
export const clampPreview = (n) => Math.max(PREVIEW_MIN, Math.min(PREVIEW_MAX, Math.round(Number(n) || 3)));

// Only used to label old results in History (Pair mode was removed).
export const MODES = {
  pair: { icon: 'm-pair', label: 'Pairs' },
  sequence: { icon: 'm-sequence', label: 'Sequence' },
};

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

const PALETTE = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#e11d48'];
const numberHtml = (n) => `<span class="num ${n > 99 ? 'd3' : n > 9 ? 'd2' : ''}" style="color:${PALETTE[(n - 1) % PALETTE.length]}">${n}</span>`;

const DICE = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

/** Dots drawn as SVG. 1–6 like dice; more are laid out in rows of five, coloured in groups of ten. */
export function dotsHtml(n) {
  const W = 100, H = 133;
  let dots = '';
  if (n <= 6) {
    const col = PALETTE[(n - 1) % PALETTE.length];
    DICE[n].forEach((i) => {
      const x = 22 + (i % 3) * 28, y = H / 2 - 28 + Math.floor(i / 3) * 28;
      dots += `<circle cx="${x}" cy="${y}" r="11" fill="${col}"/>`;
    });
  } else {
    const cols = 5, rows = Math.ceil(n / cols);
    const cell = Math.min((W - 8) / cols, (H - 8) / (rows + (rows > 2 ? Math.floor((rows - 1) / 2) * 0.35 : 0)));
    const gapRows = (r) => Math.floor(r / 2) * cell * 0.35;
    const totalH = rows * cell + gapRows(rows - 1);
    const y0 = (H - totalH) / 2 + cell / 2;
    const x0 = (W - cols * cell) / 2 + cell / 2;
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      const col = PALETTE[Math.floor(i / 10) % PALETTE.length];
      dots += `<circle cx="${(x0 + c * cell).toFixed(1)}" cy="${(y0 + r * cell + gapRows(r)).toFixed(1)}" r="${(cell * 0.38).toFixed(1)}" fill="${col}"/>`;
    }
  }
  return `<svg class="dots" viewBox="0 0 ${W} ${H}" aria-hidden="true">${dots}</svg>`;
}

export const SEQ_THEMES = [
  { id: 'numbers', icon: '1️⃣', label: 'Numbers', seqDeck: (n) => range(n).map((i) => ({ key: i, html: numberHtml(i) })) },
  { id: 'dots', icon: '🎲', label: 'Dots', seqDeck: (n) => range(n).map((i) => ({ key: i, html: dotsHtml(i) })) },
];

export const getTheme = (id) => SEQ_THEMES.find((t) => t.id === id) || SEQ_THEMES[0];
export const currentTheme = () => getTheme(store.settings.seqTheme);

// Labels for old Pair-mode themes that may still appear in History.
const OLD_THEMES = { animals: ['🐶', 'Animals'], fruits: ['🍎', 'Fruits'], faces: ['😀', 'Faces'], colours: ['🎨', 'Colours'], sounds: ['🔊', 'Picture + sound'], photos: ['🖼️', 'Family photos'] };
export function themeInfo(id) {
  const t = SEQ_THEMES.find((x) => x.id === id);
  if (t) return { icon: t.icon, label: t.label };
  const o = OLD_THEMES[id];
  return o ? { icon: o[0], label: o[1] } : { icon: 'cards', label: 'Cards' };
}

/** Memory Cards settings with safe values. */
export function memorySettings() {
  const s = store.settings;
  return {
    theme: getTheme(s.seqTheme),
    cards: clampCards(s.cards),
    peek: s.peek !== false,
    peekSecs: clampPreview(s.peekSecs ?? 3),
    timer: !!s.timer,
  };
}
