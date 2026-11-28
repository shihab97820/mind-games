// Memory game settings (gear icon). Shows only the options for the current mode:
// Pair mode → pair themes (incl. family photos); Sequence mode → Numbers / Dots.
import { h, fill, btn, ico, topbar, toast, confirmDialog, filePicker, resizeImage, choice, switchRow, panel } from '../../core/ui.js';
import { store } from '../../core/store.js';
import { MODES, LEVELS, CARD_OPTIONS, themesFor, currentTheme, maxCards, effectiveCards } from './themes.js';

export function memorySettings() {
  const el = h('section', { class: 'screen settings-screen' });
  const bar = h('div');
  const body = h('div', { class: 'content narrow' });
  el.append(bar, body);

  const set = (patch) => { store.save(patch); render(); };

  async function photosSection() {
    const photos = await store.photos();
    const picker = filePicker({
      multiple: true,
      onFiles: async (files) => {
        const t = toast('loader', 'Adding photos…', 0);
        let added = 0;
        for (const f of files) {
          try { await store.addPhoto(await resizeImage(f, 640)); added++; } catch (e) { console.warn(e); }
        }
        t.close();
        toast(added ? 'check-circle' : 'alert', added ? `${added} photo${added > 1 ? 's' : ''} added` : 'Could not add photo');
        render();
      },
    });
    return panel('image', `Family photos (${photos.length})`,
      photos.length < 3 ? h('p', { class: 'hint' }, ico('alert'), 'Add at least 3 photos') : null,
      h('div', { class: 'photo-grid' }, photos.map((p) => h('div', { class: 'photo-thumb' },
        h('img', { src: store.blobUrl('photo:' + p.id, p.blob), alt: '' }),
        h('button', {
          type: 'button', class: 'thumb-del', 'aria-label': 'Delete photo',
          onclick: async () => {
            if (await confirmDialog({ icon: 'trash', title: 'Delete this photo?', yes: 'Delete', yesIcon: 'trash', danger: true })) {
              await store.deletePhoto(p.id);
              render();
            }
          },
        }, ico('trash'))))),
      h('div', { class: 'row' },
        picker,
        btn('plus', 'Add photos', () => picker.click(), 'btn-secondary'),
        photos.length ? btn('trash', 'Delete all', async () => {
          if (await confirmDialog({ icon: 'trash', title: `Delete all ${photos.length} photos?`, yes: 'Delete all', yesIcon: 'trash', danger: true })) {
            await store.clearPhotos();
            render();
          }
        }, 'btn-danger-outline') : null));
  }

  async function render() {
    const s = store.settings;
    const mode = s.mode;
    const theme = currentTheme();
    const max = await maxCards(mode, theme);
    const themeKey = mode === 'pair' ? 'pairTheme' : 'seqTheme';

    fill(bar, topbar(h('span', { class: 'tb-title' }, ico(MODES[mode].icon), `${MODES[mode].label} settings`)));
    fill(body,
      panel(mode === 'pair' ? 'image' : 'm-sequence', mode === 'pair' ? 'Card pictures' : 'Show as',
        h('div', { class: 'choice-grid' }, themesFor(mode).map((t) =>
          choice({ icon: t.icon, label: t.label, on: theme.id === t.id, onClick: () => set({ [themeKey]: t.id }) })))),
      mode === 'pair' && theme.id === 'photos' ? await photosSection() : null,
      panel('level-2', 'Level',
        h('div', { class: 'choice-grid three' }, Object.entries(LEVELS).map(([id, l]) =>
          choice({ icon: l.icon, label: l.label, on: s.level === id, onClick: () => set({ level: id, cards: l.cards }) })))),
      panel('cards', 'Number of cards',
        h('div', { class: 'choice-grid nums' }, CARD_OPTIONS[mode].map((n) =>
          choice({ icon: String(n), label: 'cards', on: effectiveCards(mode, s.cards) === n, disabled: n > max, cls: 'num-choice', onClick: () => set({ cards: n }) }))),
        effectiveCards(mode, s.cards) > max ? h('p', { class: 'hint' }, ico('alert'), `${max} cards max for this theme`) : null),
      h('div', { class: 'panel switches' },
        switchRow('eye', 'Show all cards for 3 seconds at start', s.peek, (v) => set({ peek: v })),
        switchRow('timer', 'Timer challenge (best time)', s.timer, (v) => set({ timer: v })),
        switchRow(s.sound ? 'volume' : 'volume-x', 'Sound', s.sound, (v) => set({ sound: v }))),
    );
  }

  return { el, onShow: render };
}
