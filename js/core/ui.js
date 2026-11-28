// Small DOM helpers and shared UI pieces (buttons, dialogs, toasts, avatars).
import { sound } from './sound.js';
import { store } from './store.js';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Like el.replaceChildren but skips null/false and flattens arrays. */
export function fill(el, ...kids) {
  el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  return el;
}

/** Big button with an icon and a short label. */
export function btn(icon, label, onClick, cls = '') {
  return h('button', {
    type: 'button',
    class: 'btn ' + cls,
    onclick: (e) => { sound.tap(); onClick?.(e); },
  }, h('span', { class: 'ico', 'aria-hidden': 'true' }, icon), label ? h('span', { class: 'lbl' }, label) : null);
}

/** Round icon-only button (label used for screen readers / tooltip). */
export function iconBtn(icon, label, onClick, cls = '') {
  return h('button', {
    type: 'button',
    class: 'icon-btn ' + cls,
    'aria-label': label,
    title: label,
    onclick: (e) => { sound.tap(); onClick?.(e); },
  }, h('span', { 'aria-hidden': 'true' }, icon));
}

export function soundToggle() {
  const b = iconBtn('', 'Sound', () => {
    store.save({ sound: !store.settings.sound });
    paint();
    if (store.settings.sound) sound.tap();
  }, 'sound-toggle');
  const paint = () => {
    b.firstChild.textContent = store.settings.sound ? '🔊' : '🔇';
    b.classList.toggle('off', !store.settings.sound);
  };
  paint();
  return b;
}

export function avatarEl(p, size = 56) {
  const style = `--s:${size}px;--c:${p.color || '#cbd5e1'}`;
  if (p.photo) {
    const url = store.blobUrl('player:' + p.id, p.photo, p.photoV || 0);
    return h('span', { class: 'avatar', style }, h('img', { src: url, alt: '' }));
  }
  return h('span', { class: 'avatar', style }, h('span', { class: 'av-emoji' }, p.avatar || '🙂'));
}

export function brandTitle(cls = '') {
  const colors = ['#ff5757', '#ff9f1c', '#ffd60a', '#2ec4b6', '#3a86ff', '#8338ec', '#ff006e'];
  return h('h1', { class: 'brand ' + cls, 'aria-label': 'Mind Games' },
    [...'Mind Games'].map((ch, i) => (ch === ' '
      ? h('span', { class: 'sp' }, ' ')
      : h('span', { style: `color:${colors[i % colors.length]};--i:${i}` }, ch))));
}

export function topbar(title, { back = true, right = [] } = {}) {
  return h('header', { class: 'topbar' },
    back ? iconBtn('⬅️', 'Back', () => import('./router.js').then((m) => m.router.back()), 'back-btn') : null,
    h('h2', { class: 'topbar-title' }, title),
    h('div', { class: 'topbar-right' }, right));
}

// ---------- dialogs ----------
const dialogStack = [];

export function openDialog(content, { cls = '', onClose, dismissable = true } = {}) {
  const backdrop = h('div', { class: 'dialog-backdrop' });
  const box = h('div', { class: 'dialog ' + cls, role: 'dialog', 'aria-modal': 'true' }, content);
  backdrop.append(box);
  document.getElementById('overlays').append(backdrop);
  const d = {
    closed: false,
    el: box,
    close(result) {
      if (d.closed) return;
      d.closed = true;
      dialogStack.splice(dialogStack.indexOf(d), 1);
      backdrop.classList.add('closing');
      setTimeout(() => backdrop.remove(), 200);
      onClose?.(result);
    },
  };
  if (dismissable) backdrop.addEventListener('click', (e) => { if (e.target === backdrop) d.close(); });
  dialogStack.push(d);
  return d;
}

export function closeTopDialog() {
  const d = dialogStack[dialogStack.length - 1];
  if (!d) return false;
  d.close();
  return true;
}

export function confirmDialog({ icon = '❓', title, yes = 'Yes', yesIcon = '✔️', no = 'No', noIcon = '✖️', danger = false }) {
  return new Promise((resolve) => {
    const d = openDialog(h('div', { class: 'confirm' },
      h('div', { class: 'confirm-icon' }, icon),
      h('h2', { class: 'confirm-title' }, title),
      h('div', { class: 'confirm-actions' },
        btn(noIcon, no, () => d.close(false), 'btn-grey'),
        btn(yesIcon, yes, () => d.close(true), danger ? 'btn-red' : 'btn-green'))),
    { onClose: (r) => resolve(!!r) });
  });
}

export function alertDialog({ icon = 'ℹ️', title, okIcon = '👍', ok = 'OK', extra = null }) {
  return new Promise((resolve) => {
    const d = openDialog(h('div', { class: 'confirm' },
      h('div', { class: 'confirm-icon' }, icon),
      h('h2', { class: 'confirm-title' }, title),
      h('div', { class: 'confirm-actions' },
        extra ? btn(extra.icon, extra.label, () => d.close('extra'), 'btn-blue') : null,
        btn(okIcon, ok, () => d.close(true), 'btn-green'))),
    { onClose: (r) => resolve(r) });
  });
}

// ---------- toast ----------
export function toast(icon, text, ms = 2200) {
  const t = h('div', { class: 'toast', role: 'status' }, h('span', { class: 'ico' }, icon), h('span', {}, text));
  document.getElementById('overlays').append(t);
  const close = () => { t.classList.add('closing'); setTimeout(() => t.remove(), 250); };
  if (ms) setTimeout(close, ms);
  return { close };
}

// ---------- images ----------
function loadImage(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Bad image')); };
    img.src = url;
  });
}

/** Shrinks a picture (optionally square-cropped) so it is small to store. */
export async function resizeImage(file, max = 640, square = false) {
  const img = await loadImage(file);
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (square) {
    const m = Math.min(sw, sh);
    sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m;
  }
  const scale = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.round(sw * scale);
  c.height = Math.round(sh * scale);
  c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
}

export function filePicker({ multiple = false, onFiles }) {
  const input = h('input', { type: 'file', accept: 'image/*', multiple, class: 'hidden-input' });
  input.addEventListener('change', () => {
    const files = [...input.files];
    input.value = '';
    if (files.length) onFiles(files);
  });
  return input;
}
