// Card themes for the memory game. To add a theme, add an object to PAIR_THEMES or SEQ_THEMES.
//   Pair theme:     { id, icon, label, maxPairs(): Promise<number>, pairDeck(pairs): Promise<Card[]> }
//   Sequence theme: { id, icon, label, max, seqDeck(n): Card[] }
//   Card: { key, html, sound?, isSound?, matchedHtml? } — two cards match when their keys are equal.
import { store } from '../../core/store.js';

export const MODES = {
  pair: { icon: 'm-pair', label: 'Pairs' },
  sequence: { icon: 'm-sequence', label: 'Sequence' },
};

export const LEVELS = {
  easy: { icon: 'level-1', label: 'Easy', flipBack: 1600, cards: 10 },
  medium: { icon: 'level-2', label: 'Medium', flipBack: 1000, cards: 20 },
  hard: { icon: 'level-3', label: 'Hard', flipBack: 600, cards: 30 },
};

export const CARD_OPTIONS = {
  pair: [6, 10, 16, 20, 30, 40],
  sequence: [6, 10, 15, 20, 30, 40],
};

/** Pair games need an even number of cards. */
export const effectiveCards = (mode, n) => (mode === 'pair' && n % 2 ? n + 1 : n);

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
const pick = (arr, n) => shuffle([...arr]).slice(0, n);
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

const PALETTE = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#e11d48'];

const ANIMALS = ['🐶', '🐱', '🐮', '🐷', '🐸', '🐵', '🦁', '🐯', '🐰', '🐻', '🐼', '🐨', '🐔', '🦆', '🐴', '🐘', '🦒', '🐢', '🐟', '🦋'];
const FRUITS = ['🍎', '🍌', '🍇', '🍉', '🍓', '🍒', '🍍', '🥭', '🍑', '🍐', '🍋', '🥝', '🍊', '🥥', '🍈', '🍏', '🥑', '🍅', '🥕', '🌽'];
const FACES = ['😀', '😂', '😍', '😎', '😢', '😡', '😱', '😴', '🤔', '😜', '🥳', '😇', '🤢', '🤠', '😭', '😘', '🙄', '😮', '🤗', '😬'];
const COLOURS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#92400e', '#111827', '#f8fafc',
  '#9ca3af', '#7dd3fc', '#a3e635', '#166534', '#1e3a8a', '#7f1d1d', '#fbcfe8', '#14b8a6', '#d6b98c', '#c026d3'];
export const SOUND_ANIMALS = [['cow', '🐮'], ['cat', '🐱'], ['dog', '🐶'], ['rooster', '🐓'], ['duck', '🦆'], ['sheep', '🐑'],
  ['frog', '🐸'], ['bird', '🐦'], ['horse', '🐴'], ['pig', '🐷'], ['lion', '🦁'], ['owl', '🦉'], ['bee', '🐝'], ['mouse', '🐭'], ['elephant', '🐘']];

const emojiHtml = (e) => `<span class="emoji">${e}</span>`;
const numberHtml = (n) => `<span class="num ${n > 9 ? 'd2' : ''}" style="color:${PALETTE[(n - 1) % PALETTE.length]}">${n}</span>`;
const colourHtml = (c) => `<span class="blob" style="background:${c}"></span>`;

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
    const gapRows = (r) => Math.floor(r / 2) * cell * 0.35; // little gap after every ten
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

const simpleTheme = (id, icon, label, items) => ({
  id, icon, label,
  async maxPairs() { return items.length; },
  async pairDeck(pairs) { return pick(items, pairs).flatMap((it) => [{ ...it }, { ...it }]); },
});

export const PAIR_THEMES = [
  simpleTheme('animals', '🐶', 'Animals', ANIMALS.map((e) => ({ key: e, html: emojiHtml(e) }))),
  simpleTheme('fruits', '🍎', 'Fruits', FRUITS.map((e) => ({ key: e, html: emojiHtml(e) }))),
  simpleTheme('faces', '😀', 'Faces', FACES.map((e) => ({ key: e, html: emojiHtml(e) }))),
  simpleTheme('colours', '🎨', 'Colours', COLOURS.map((c) => ({ key: c, html: colourHtml(c) }))),
  simpleTheme('numbers', '1️⃣', 'Numbers', range(20).map((n) => ({ key: n, html: numberHtml(n) }))),
  simpleTheme('dots', '🎲', 'Dots', range(20).map((n) => ({ key: n, html: dotsHtml(n) }))),
  {
    id: 'sounds', icon: '🔊', label: 'Picture + sound',
    async maxPairs() { return SOUND_ANIMALS.length; },
    async pairDeck(pairs) {
      return pick(SOUND_ANIMALS, pairs).flatMap(([snd, e]) => [
        { key: snd, sound: snd, html: emojiHtml(e) },
        { key: snd, sound: snd, isSound: true, html: '<span class="snd">🔊</span>',
          matchedHtml: `<span class="snd">🔊</span><span class="snd-mini">${e}</span>` },
      ]);
    },
  },
  {
    id: 'photos', icon: '🖼️', label: 'Family photos',
    async maxPairs() { return (await store.photos()).length; },
    async pairDeck(pairs) {
      const photos = pick(await store.photos(), pairs);
      return photos.flatMap((p) => {
        const card = { key: p.id, html: `<img class="photo" src="${store.blobUrl('photo:' + p.id, p.blob)}" alt="">` };
        return [card, { ...card }];
      });
    },
  },
];

export const SEQ_THEMES = [
  { id: 'numbers', icon: '1️⃣', label: 'Numbers', max: 40, seqDeck: (n) => range(n).map((i) => ({ key: i, html: numberHtml(i) })) },
  { id: 'dots', icon: '🎲', label: 'Dots', max: 40, seqDeck: (n) => range(n).map((i) => ({ key: i, html: dotsHtml(i) })) },
];

export const themesFor = (mode) => (mode === 'pair' ? PAIR_THEMES : SEQ_THEMES);

export function getTheme(mode, id) {
  const list = themesFor(mode);
  return list.find((t) => t.id === id) || list[0];
}

export function currentTheme() {
  const s = store.settings;
  return getTheme(s.mode, s.mode === 'pair' ? s.pairTheme : s.seqTheme);
}

export async function maxCards(mode, theme) {
  return mode === 'pair' ? (await theme.maxPairs()) * 2 : theme.max;
}

/** Number of cards the next game will really use (after theme limits). */
export async function plannedCards() {
  const s = store.settings;
  const theme = currentTheme();
  const max = await maxCards(s.mode, theme);
  return { wanted: effectiveCards(s.mode, s.cards), max, total: Math.min(effectiveCards(s.mode, s.cards), max) };
}
