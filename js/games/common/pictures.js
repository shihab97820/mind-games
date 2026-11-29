// Pictures for Puzzle (Jigsaw and Slide): built-in pictures (drawn on a canvas with emoji,
// so they need no image files) plus the family photos already stored by the memory game.
import { h, btn, ico, toast, filePicker, resizeImage, panel, confirmDialog } from '../../core/ui.js';
import { store } from '../../core/store.js';
import { sound } from '../../core/sound.js';

// items: [emoji, x, y, size] as fractions of the picture size
export const BUILTIN = [
  { id: 'farm', label: 'Farm', bg: (g, s) => sky(g, s, '#7dd3fc', '#e0f2fe', '#4ade80', 0.62),
    items: [['☀️', 0.16, 0.16, 0.2], ['☁️', 0.55, 0.15, 0.17], ['🏠', 0.76, 0.46, 0.3], ['🌻', 0.1, 0.54, 0.16], ['🐮', 0.32, 0.74, 0.3], ['🐔', 0.78, 0.84, 0.18]] },
  { id: 'sea', label: 'Sea', bg: (g, s) => sky(g, s, '#38bdf8', '#1e3a8a', '#fde68a', 0.86),
    items: [['🐳', 0.36, 0.3, 0.36], ['🐟', 0.82, 0.18, 0.15], ['🐠', 0.76, 0.58, 0.22], ['🐙', 0.28, 0.72, 0.24], ['🦀', 0.58, 0.91, 0.13], ['🐚', 0.86, 0.92, 0.11]] },
  { id: 'space', label: 'Space', bg: space,
    items: [['🌙', 0.16, 0.16, 0.2], ['🪐', 0.78, 0.24, 0.28], ['🚀', 0.38, 0.6, 0.38], ['⭐', 0.84, 0.66, 0.13], ['👽', 0.8, 0.88, 0.15]] },
  { id: 'garden', label: 'Garden', bg: (g, s) => sky(g, s, '#fbcfe8', '#fdf2f8', '#86efac', 0.66),
    items: [['🌈', 0.3, 0.2, 0.32], ['🐝', 0.86, 0.12, 0.12], ['🦋', 0.72, 0.38, 0.22], ['🌷', 0.15, 0.78, 0.26], ['🌸', 0.5, 0.82, 0.24], ['🌻', 0.85, 0.74, 0.28]] },
  { id: 'fruits', label: 'Fruits', bg: quarters,
    items: [['🍉', 0.25, 0.25, 0.3], ['🍌', 0.75, 0.25, 0.3], ['🍏', 0.25, 0.75, 0.3], ['🍇', 0.75, 0.75, 0.3], ['🍓', 0.5, 0.5, 0.18]] },
  { id: 'jungle', label: 'Jungle', bg: (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s * 0.75); r.addColorStop(0, '#fef08a'); r.addColorStop(1, '#f97316'); g.fillStyle = r; g.fillRect(0, 0, s, s); },
    items: [['☀️', 0.15, 0.14, 0.18], ['🦜', 0.84, 0.16, 0.18], ['🌴', 0.13, 0.7, 0.3], ['🌴', 0.88, 0.7, 0.28], ['🦁', 0.5, 0.58, 0.48]] },
];

function sky(g, s, top, bottom, ground, at) {
  const grad = g.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  g.fillStyle = ground;
  g.beginPath();
  g.moveTo(0, s * at);
  g.quadraticCurveTo(s * 0.5, s * (at - 0.08), s, s * at);
  g.lineTo(s, s);
  g.lineTo(0, s);
  g.fill();
}

function space(g, s) {
  const r = g.createRadialGradient(s * 0.5, s * 0.5, s * 0.05, s * 0.5, s * 0.5, s * 0.8);
  r.addColorStop(0, '#4338ca');
  r.addColorStop(1, '#0f172a');
  g.fillStyle = r;
  g.fillRect(0, 0, s, s);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#fff';
  for (let i = 0; i < 90; i++) {
    g.beginPath();
    g.arc(rnd() * s, rnd() * s, rnd() * s * 0.006 + 1, 0, Math.PI * 2);
    g.fill();
  }
}

function quarters(g, s) {
  [['#fecaca', 0, 0], ['#fef08a', 1, 0], ['#bbf7d0', 0, 1], ['#ddd6fe', 1, 1]].forEach(([c, x, y]) => {
    g.fillStyle = c;
    g.fillRect(x * s / 2, y * s / 2, s / 2, s / 2);
  });
}

const builtinCache = new Map();
export function builtinUrl(id, size = 720) {
  const key = id + '@' + size;
  if (builtinCache.has(key)) return builtinCache.get(key);
  const p = BUILTIN.find((b) => b.id === id) || BUILTIN[0];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  p.bg(g, size);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const [e, x, y, f] of p.items) {
    g.font = `${Math.round(f * size)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.fillText(e, x * size, y * size);
  }
  const url = c.toDataURL('image/png');
  builtinCache.set(key, url);
  return url;
}

/** URL for a picture id: "builtin:<id>" or "photo:<id>" (falls back to the first built-in). */
export async function pictureUrl(src) {
  if (src?.startsWith('photo:')) {
    const id = src.slice(6);
    const p = (await store.photos()).find((x) => x.id === id);
    if (p) return store.blobUrl('photo:' + p.id, p.blob);
  }
  const id = src?.startsWith('builtin:') ? src.slice(8) : BUILTIN[0].id;
  return builtinUrl(id);
}

function loadImg(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('image'));
    img.src = url;
  });
}

const squareCache = new Map();
/** A square (centre-cropped) version of the picture, as a data URL. */
export async function squareUrl(src, size = 720) {
  if (squareCache.has(src)) return squareCache.get(src);
  const img = await loadImg(await pictureUrl(src));
  const m = Math.min(img.naturalWidth, img.naturalHeight);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d').drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, size, size);
  const url = c.toDataURL('image/jpeg', 0.9);
  squareCache.set(src, url);
  return url;
}

const fitCache = new Map();
/** The picture at its own shape (longest side ≤ max), as { url, w, h }. */
export async function fitImage(src, max = 1000) {
  if (fitCache.has(src)) return fitCache.get(src);
  const img = await loadImg(await pictureUrl(src));
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const out = { url: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height };
  fitCache.set(src, out);
  return out;
}

export const DEFAULT_PICTURE = 'builtin:farm';

/** Removes an added photo from the device and points any setting that used it back to a built-in picture. */
async function removeAddedPhoto(id) {
  const src = 'photo:' + id;
  await store.deletePhoto(id);
  squareCache.delete(src);
  fitCache.delete(src);
  const games = { ...(store.settings.games || {}) };
  for (const [k, cfg] of Object.entries(games)) {
    if (cfg && cfg.picture === src) games[k] = { ...cfg, picture: DEFAULT_PICTURE };
  }
  store.save({ games });
}

/** Settings panel to choose a picture (built-in, my photo, or add a new photo). Added photos get an X. */
export async function picturePanel(value, onPick) {
  const photos = await store.photos();
  const picker = filePicker({
    multiple: false,
    onFiles: async ([f]) => {
      try {
        const p = await store.addPhoto(await resizeImage(f, 900));
        toast('check-circle', 'Photo added');
        onPick('photo:' + p.id);
      } catch { toast('alert', 'Could not add photo'); }
    },
  });
  const thumb = (src, url, label, photoId = null) => h('div', { class: 'pic-wrap' },
    h('button', {
      type: 'button',
      class: 'pic-pick' + (value === src ? ' on' : ''),
      'aria-label': label,
      title: label,
      onclick: () => { sound.tap(); onPick(src); },
    }, h('img', { src: url, alt: '' }), value === src ? h('span', { class: 'tick' }, ico('check')) : null),
    photoId ? h('button', {
      type: 'button',
      class: 'photo-x',
      'aria-label': 'Remove photo',
      title: 'Remove photo',
      onclick: async () => {
        sound.tap();
        if (!await confirmDialog({ icon: 'trash', title: 'Remove this photo?', yes: 'Remove', yesIcon: 'trash', danger: true })) return;
        await removeAddedPhoto(photoId);
        toast('check-circle', 'Photo removed');
        onPick(value === src ? DEFAULT_PICTURE : value);
      },
    }, ico('x')) : null);

  return panel('image', 'Picture',
    h('div', { class: 'pic-grid' },
      BUILTIN.map((b) => thumb('builtin:' + b.id, builtinUrl(b.id, 240), b.label)),
      photos.map((p) => thumb('photo:' + p.id, store.blobUrl('photo:' + p.id, p.blob), 'My photo', p.id))),
    h('div', { class: 'row' }, picker, btn('camera', 'Use my photo', () => picker.click(), 'btn-secondary')));
}
