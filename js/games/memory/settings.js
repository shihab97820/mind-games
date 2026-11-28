// Memory game settings (opened from the ⋮ menu).
import { h, fill, btn, topbar, toast, confirmDialog, filePicker, resizeImage } from '../../core/ui.js';
import { store } from '../../core/store.js';
import { sound } from '../../core/sound.js';
import { MODES, LEVELS, CARD_OPTIONS, themesFor, currentTheme, maxCards, effectiveCards } from './themes.js';

function choice({ icon, label, on, onClick, disabled = false, cls = '' }) {
  return h('button', {
    type: 'button',
    class: `choice ${cls}` + (on ? ' on' : '') + (disabled ? ' disabled' : ''),
    'aria-pressed': String(!!on),
    onclick: () => { if (disabled) { toast('🚫', 'Not for this theme'); return; } sound.tap(); onClick(); },
  }, h('span', { class: 'choice-ico' }, icon), h('span', { class: 'choice-lbl' }, label), on ? h('span', { class: 'tick' }, '✔️') : null);
}

function switchRow(icon, label, value, onChange) {
  return h('button', {
    type: 'button',
    class: 'switch-row' + (value ? ' on' : ''),
    role: 'switch',
    'aria-checked': String(value),
    onclick: () => { sound.tap(); onChange(!value); },
  }, h('span', { class: 'ico' }, icon), h('span', { class: 'sw-lbl' }, label),
  h('span', { class: 'switch' }, h('span', { class: 'knob' }, value ? '✔' : '✖')));
}

export function memorySettings() {
  const el = h('section', { class: 'screen settings-screen' });
  const body = h('div', { class: 'content' });
  el.append(topbar(h('span', {}, '⚙️ Settings')), body);

  const set = (patch) => { store.save(patch); render(); };

  async function photosSection() {
    const photos = await store.photos();
    const picker = filePicker({
      multiple: true,
      onFiles: async (files) => {
        const t = toast('⏳', 'Adding photos…', 0);
        let added = 0;
        for (const f of files) {
          try { await store.addPhoto(await resizeImage(f, 640)); added++; } catch (e) { console.warn(e); }
        }
        t.close();
        toast(added ? '✅' : '⚠️', added ? `${added} photo${added > 1 ? 's' : ''} added` : 'Could not add photo');
        render();
      },
    });
    return h('div', { class: 'panel' },
      h('h3', { class: 'section-title' }, '🖼️ Family photos ', h('span', { class: 'count' }, String(photos.length))),
      photos.length < 3 ? h('p', { class: 'hint' }, '⚠️ Add at least 3 photos') : null,
      h('div', { class: 'photo-grid' }, photos.map((p) => h('div', { class: 'photo-thumb' },
        h('img', { src: store.blobUrl('photo:' + p.id, p.blob), alt: '' }),
        h('button', {
          type: 'button', class: 'thumb-del', 'aria-label': 'Delete photo',
          onclick: async () => {
            if (await confirmDialog({ icon: '🗑️', title: 'Delete this photo?', yes: 'Delete', yesIcon: '🗑️', danger: true })) {
              await store.deletePhoto(p.id);
              render();
            }
          },
        }, '🗑️')))),
      h('div', { class: 'row' },
        picker,
        btn('➕', 'Add photos', () => picker.click(), 'btn-blue'),
        photos.length ? btn('🗑️', 'Delete all', async () => {
          if (await confirmDialog({ icon: '🗑️', title: `Delete all ${photos.length} photos?`, yes: 'Delete all', yesIcon: '🗑️', danger: true })) {
            await store.clearPhotos();
            render();
          }
        }, 'btn-red') : null));
  }

  async function render() {
    const s = store.settings;
    const mode = s.mode;
    const theme = currentTheme();
    const max = await maxCards(mode, theme);
    const themeKey = mode === 'pair' ? 'pairTheme' : 'seqTheme';

    fill(body, 
      h('div', { class: 'panel' },
        h('h3', { class: 'section-title' }, '🎮 Mode'),
        h('div', { class: 'choice-grid two' }, Object.entries(MODES).map(([id, m]) =>
          choice({ icon: m.icon, label: m.label, on: mode === id, onClick: () => set({ mode: id }) })))),
      h('div', { class: 'panel' },
        h('h3', { class: 'section-title' }, '🎨 Theme'),
        h('div', { class: 'choice-grid' }, themesFor(mode).map((t) =>
          choice({ icon: t.icon, label: t.label, on: theme.id === t.id, onClick: () => set({ [themeKey]: t.id }) })))),
      mode === 'pair' && theme.id === 'photos' ? await photosSection() : null,
      h('div', { class: 'panel' },
        h('h3', { class: 'section-title' }, '📶 Level'),
        h('div', { class: 'choice-grid three' }, Object.entries(LEVELS).map(([id, l]) =>
          choice({ icon: l.icon, label: l.label, on: s.level === id, onClick: () => set({ level: id, cards: l.cards }) })))),
      h('div', { class: 'panel' },
        h('h3', { class: 'section-title' }, '🃏 Cards'),
        h('div', { class: 'choice-grid nums' }, CARD_OPTIONS[mode].map((n) =>
          choice({ icon: String(n), label: '🃏', on: effectiveCards(mode, s.cards) === n, disabled: n > max, cls: 'num-choice', onClick: () => set({ cards: n }) }))),
        effectiveCards(mode, s.cards) > max ? h('p', { class: 'hint' }, `⚠️ ${max} cards max for this theme`) : null),
      h('div', { class: 'panel switches' },
        switchRow('👀', 'Show all cards for 3 seconds at start', s.peek, (v) => set({ peek: v })),
        switchRow(s.sound ? '🔊' : '🔇', 'Sound', s.sound, (v) => set({ sound: v })),
        switchRow('⏱️', 'Timer challenge (best time)', s.timer, (v) => set({ timer: v }))),
    );
  }

  return { el, onShow: render };
}
