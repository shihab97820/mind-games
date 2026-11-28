// Player profiles: list + editor (name, photo or avatar, colour).
import { h, fill, btn, avatarEl, topbar, openDialog, confirmDialog, filePicker, resizeImage, toast } from '../core/ui.js';
import { store, AVATARS, PLAYER_COLORS } from '../core/store.js';
import { sound } from '../core/sound.js';

const randomOf = (arr) => arr[Math.floor(Math.random() * arr.length)];
let previewV = 0;

/** Opens the add/edit player dialog. Resolves with the saved player, 'deleted', or null. */
export function openPlayerEditor(existing = null) {
  return new Promise((resolve) => {
    const p = existing ? { ...existing } : { name: '', avatar: randomOf(AVATARS), color: randomOf(PLAYER_COLORS) };
    let photo = p.photo || null;
    let photoChanged = false;

    const preview = h('div', { class: 'editor-preview' });
    const photoBtns = h('div', { class: 'row' });
    const avatarGrid = h('div', { class: 'avatar-grid' });
    const colorRow = h('div', { class: 'color-row' });
    const name = h('input', { class: 'name-input', type: 'text', value: p.name, placeholder: 'Name', maxlength: '16', 'aria-label': 'Name', autocomplete: 'off' });

    const picker = filePicker({
      onFiles: async ([f]) => {
        try {
          photo = await resizeImage(f, 320, true);
          photoChanged = true;
          draw();
        } catch { toast('⚠️', 'Could not use this photo'); }
      },
    });

    function draw() {
      previewV++;
      preview.replaceChildren(avatarEl({ ...p, id: 'preview', photo, photoV: previewV }, 120));
      fill(photoBtns, picker,
        btn('📷', 'Photo', () => picker.click(), 'btn-blue'),
        photo ? btn('❌', 'No photo', () => { photo = null; photoChanged = true; draw(); }, 'btn-grey') : null);
      avatarGrid.replaceChildren(...AVATARS.map((a) => h('button', {
        type: 'button',
        class: 'av-pick' + (!photo && p.avatar === a ? ' on' : ''),
        onclick: () => { sound.tap(); p.avatar = a; if (photo) { photo = null; photoChanged = true; } draw(); },
      }, a)));
      colorRow.replaceChildren(...PLAYER_COLORS.map((c) => h('button', {
        type: 'button',
        class: 'color-pick' + (p.color === c ? ' on' : ''),
        style: `background:${c}`,
        'aria-label': 'Colour',
        onclick: () => { sound.tap(); p.color = c; draw(); },
      })));
    }

    async function save() {
      p.name = name.value.trim() || `Player ${(await store.players()).length + (existing ? 0 : 1)}`;
      if (photoChanged) { p.photo = photo; p.photoV = (p.photoV || 0) + 1; }
      await store.savePlayer(p);
      d.close(p);
    }

    async function remove() {
      if (await confirmDialog({ icon: '🗑️', title: `Delete ${existing.name}?`, yes: 'Delete', yesIcon: '🗑️', danger: true })) {
        await store.deletePlayer(existing.id);
        d.close('deleted');
      }
    }

    const d = openDialog(h('div', { class: 'editor' },
      h('h2', { class: 'dialog-title' }, existing ? '✏️ Edit player' : '➕ New player'),
      preview,
      h('label', { class: 'name-row' }, h('span', { class: 'ico' }, '✏️'), name),
      photoBtns,
      h('div', { class: 'mini-title' }, '😀 Avatar'),
      avatarGrid,
      h('div', { class: 'mini-title' }, '🎨 Colour'),
      colorRow,
      h('div', { class: 'confirm-actions' },
        existing ? btn('🗑️', 'Delete', remove, 'btn-red') : null,
        btn('✖️', 'Cancel', () => d.close(null), 'btn-grey'),
        btn('✔️', 'Save', save, 'btn-green'))),
    { cls: 'wide', onClose: (r) => resolve(r || null), dismissable: false });
    draw();
  });
}

export function playersScreen() {
  const el = h('section', { class: 'screen players-screen' });
  const body = h('div', { class: 'content' });
  el.append(topbar(h('span', {}, '👨‍👩‍👧 Players')), body);

  async function render() {
    const players = await store.players();
    fill(body, 
      players.length ? null : h('p', { class: 'empty' }, h('span', { class: 'big-ico' }, '👋'), 'Add your family!'),
      h('div', { class: 'list' }, players.map((p) => h('div', { class: 'list-row', style: `--pc:${p.color}` },
        avatarEl(p, 64),
        h('span', { class: 'row-name' }, p.name),
        btn('✏️', 'Edit', async () => { if (await openPlayerEditor(p)) render(); }, 'btn-blue btn-sm'),
        btn('🗑️', '', async () => {
          if (await confirmDialog({ icon: '🗑️', title: `Delete ${p.name}?`, yes: 'Delete', yesIcon: '🗑️', danger: true })) {
            await store.deletePlayer(p.id);
            render();
          }
        }, 'btn-red btn-sm')))),
      h('div', { class: 'play-row' }, btn('➕', 'New player', async () => { if (await openPlayerEditor()) render(); }, 'btn-green btn-big')),
    );
  }

  return { el, onShow: render };
}
