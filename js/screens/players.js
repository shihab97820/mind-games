// Manage Players: list with Edit / Delete, and the Add / Edit form (name + avatar or own photo).
import { h, fill, btn, ico, iconBtn, avatarEl, topbar, openDialog, confirmDialog, filePicker, resizeImage, toast } from '../core/ui.js';
import { store, AVATARS, PLAYER_COLORS } from '../core/store.js';
import { sound } from '../core/sound.js';
import { router } from '../core/router.js';

let previewV = 0;

/** Opens the add/edit player form. Resolves with the saved player, 'deleted', or null when cancelled. */
export async function openPlayerEditor(existing = null) {
  const count = (await store.players()).length;
  return new Promise((resolve) => {
    // Colour is no longer chosen by hand: existing players keep theirs, new players get the next one.
    const p = existing ? { ...existing } : { name: '', avatar: AVATARS[count % AVATARS.length], color: PLAYER_COLORS[count % PLAYER_COLORS.length] };
    let photo = p.photo || null;
    let photoChanged = false;

    const preview = h('div', { class: 'editor-preview' });
    const avatarRow = h('div', { class: 'avatar-row' });
    const name = h('input', { class: 'name-input', type: 'text', value: p.name, placeholder: 'Name', maxlength: '16', 'aria-label': 'Name', autocomplete: 'off' });

    const picker = filePicker({
      onFiles: async ([f]) => {
        try {
          photo = await resizeImage(f, 320, true);
          photoChanged = true;
          draw();
        } catch { toast('alert', 'Could not use this photo'); }
      },
    });

    function draw() {
      previewV++;
      fill(preview, avatarEl({ ...p, id: 'preview', photo, photoV: previewV }, 96));
      fill(avatarRow,
        AVATARS.map((a) => h('button', {
          type: 'button',
          class: 'av-pick' + (!photo && p.avatar === a ? ' on' : ''),
          'aria-label': 'Avatar',
          onclick: () => { sound.tap(); p.avatar = a; if (photo) { photo = null; photoChanged = true; } draw(); },
        }, a)),
        h('button', {
          type: 'button',
          class: 'av-pick photo-pick' + (photo ? ' on' : ''),
          'aria-label': 'Use my photo',
          title: 'Use my photo',
          onclick: () => { sound.tap(); picker.click(); },
        }, ico('camera')),
        picker);
    }

    async function save() {
      p.name = name.value.trim() || `Player ${count + (existing ? 0 : 1)}`;
      if (photoChanged) { p.photo = photo; p.photoV = (p.photoV || 0) + 1; }
      await store.savePlayer(p);
      d.close(p);
    }

    async function remove() {
      if (await confirmDialog({ icon: 'trash', title: `Delete ${existing.name}?`, yes: 'Delete', yesIcon: 'trash', danger: true })) {
        await store.deletePlayer(existing.id);
        d.close('deleted');
      }
    }

    const d = openDialog(h('div', { class: 'editor' },
      h('h2', { class: 'dialog-title' }, ico(existing ? 'pencil' : 'user-plus'), existing ? 'Edit player' : 'Add player'),
      preview,
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Name'), name),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Avatar'), avatarRow,
        h('span', { class: 'field-hint' }, ico('camera'), 'Tap the camera to use your own photo')),
      h('div', { class: 'confirm-actions' },
        btn('x', 'Cancel', () => d.close(null), 'btn-secondary'),
        btn('check', 'Save', save, 'btn-primary')),
      existing ? btn('trash', 'Delete player', remove, 'btn-danger-outline editor-delete') : null),
    { onClose: (r) => resolve(r || null), dismissable: false });
    draw();
  });
}

/**
 * A player in the "Who is playing?" grid: tap to choose, pencil to edit or delete.
 * badge: text/icon shown in the corner when chosen. onChange: called after an edit or delete.
 */
export function playerTile(p, { on = false, badge = null, onSelect, onChange }) {
  return h('div', { class: 'pt-wrap' },
    h('button', {
      type: 'button',
      class: 'player-tile' + (on ? ' on' : ''),
      style: `--pc:${p.color}`,
      'aria-pressed': String(on),
      onclick: () => { sound.tap(); onSelect(); },
    }, avatarEl(p, 56), h('span', { class: 'pt-name' }, p.name), on && badge != null ? h('span', { class: 'pt-badge' }, ico(badge)) : null),
    p.guest ? null : h('button', {
      type: 'button',
      class: 'pt-edit',
      'aria-label': `Edit ${p.name}`,
      title: `Edit ${p.name}`,
      onclick: async () => { sound.tap(); if (await openPlayerEditor(p)) onChange?.(); },
    }, ico('pencil')));
}

/** "Who is playing?" heading with a Manage button. */
export function whoIsPlayingTitle() {
  return h('div', { class: 'section-head' },
    h('h3', { class: 'section-title' }, ico('users'), 'Who is playing?'),
    btn('pencil', 'Manage', () => router.go('players'), 'btn-secondary btn-sm'));
}

export function playersScreen() {
  const el = h('section', { class: 'screen players-screen' });
  const body = h('div', { class: 'content narrow' });
  el.append(topbar(h('span', { class: 'tb-title' }, ico('users'), 'Manage Players')), body);

  async function render() {
    const players = await store.players();
    fill(body,
      players.length ? null : h('div', { class: 'empty' }, h('span', { class: 'empty-ico' }, ico('users')), h('p', {}, 'Add your family!')),
      h('div', { class: 'card-list' }, players.map((p) => h('div', { class: 'player-row' },
        avatarEl(p, 44),
        h('span', { class: 'row-name' }, p.name),
        iconBtn('pencil', `Edit ${p.name}`, async () => { if (await openPlayerEditor(p)) render(); }),
        iconBtn('trash', `Delete ${p.name}`, async () => {
          if (await confirmDialog({ icon: 'trash', title: `Delete ${p.name}?`, yes: 'Delete', yesIcon: 'trash', danger: true })) {
            await store.deletePlayer(p.id);
            render();
          }
        }, 'danger')))),
      h('div', { class: 'play-row' }, btn('user-plus', 'Add player', async () => { if (await openPlayerEditor()) render(); }, 'btn-primary')),
    );
  }

  return { el, onShow: render };
}
