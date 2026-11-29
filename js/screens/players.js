// Manage Players: list with Edit / Delete, and the Add / Edit form (name + avatar or own photo).
import { h, fill, btn, ico, iconBtn, avatarEl, topbar, openDialog, confirmDialog, filePicker, toast } from '../core/ui.js';
import { store, AVATARS, PLAYER_COLORS } from '../core/store.js';
import { sound } from '../core/sound.js';
import { router } from '../core/router.js';

let previewV = 0;

/**
 * Simple circular crop: drag to move, slider / pinch / mouse wheel to zoom.
 * Resolves with a square JPEG Blob (shown as a circle), or null when cancelled.
 */
export function cropPhoto(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); toast('alert', 'Could not use this photo'); resolve(null); };
    img.onload = () => {
      const S = Math.min(260, window.innerWidth - 96);
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const base = S / Math.min(iw, ih);
      let z = 1, x = 0, y = 0;
      const scale = () => base * z;
      const clampPos = () => {
        x = Math.min(0, Math.max(S - iw * scale(), x));
        y = Math.min(0, Math.max(S - ih * scale(), y));
      };
      const pic = h('img', { src: url, alt: '', class: 'crop-img', draggable: 'false' });
      const view = h('div', { class: 'crop-view', style: `width:${S}px;height:${S}px` }, pic);
      const slider = h('input', { type: 'range', min: '1', max: '4', step: '0.01', value: '1', class: 'crop-zoom', 'aria-label': 'Zoom' });
      const paint = () => { clampPos(); pic.style.transform = `translate(${x}px, ${y}px) scale(${scale()})`; };
      const zoomTo = (nz, cx = S / 2, cy = S / 2) => {
        nz = Math.max(1, Math.min(4, nz));
        const k = nz / z;
        x = cx - (cx - x) * k;
        y = cy - (cy - y) * k;
        z = nz;
        slider.value = String(z);
        paint();
      };
      x = (S - iw * scale()) / 2;
      y = (S - ih * scale()) / 2;
      slider.addEventListener('input', () => zoomTo(Number(slider.value)));

      const pts = new Map();
      let last = null, pinch = null;
      view.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { view.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        last = [e.clientX, e.clientY];
        if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z }; }
      });
      view.addEventListener('pointermove', (e) => {
        if (!pts.has(e.pointerId)) return;
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 2 && pinch) {
          const [a, b] = [...pts.values()];
          const r = view.getBoundingClientRect();
          zoomTo(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
        } else if (last) {
          x += e.clientX - last[0];
          y += e.clientY - last[1];
          last = [e.clientX, e.clientY];
          paint();
        }
      });
      const up = (e) => { pts.delete(e.pointerId); pinch = null; last = pts.size ? [...pts.values()][0] : null; };
      view.addEventListener('pointerup', up);
      view.addEventListener('pointercancel', up);
      view.addEventListener('wheel', (e) => {
        e.preventDefault();
        const r = view.getBoundingClientRect();
        zoomTo(z * (e.deltaY < 0 ? 1.1 : 0.9), e.clientX - r.left, e.clientY - r.top);
      }, { passive: false });

      const finish = (ok) => {
        let blobP = Promise.resolve(null);
        if (ok) {
          const c = document.createElement('canvas');
          c.width = c.height = 320;
          const sc = scale();
          c.getContext('2d').drawImage(img, -x / sc, -y / sc, S / sc, S / sc, 0, 0, 320, 320);
          blobP = new Promise((res) => c.toBlob(res, 'image/jpeg', 0.88));
        }
        blobP.then((b) => { URL.revokeObjectURL(url); d.close(b); });
      };
      const d = openDialog(h('div', { class: 'editor crop' },
        h('h2', { class: 'dialog-title' }, ico('crop'), 'Fit your photo'),
        view,
        h('label', { class: 'crop-zoom-row' }, ico('minus'), slider, ico('plus')),
        h('p', { class: 'field-hint center' }, ico('move'), 'Drag to move, zoom to fit'),
        h('div', { class: 'confirm-actions' },
          btn('x', 'Cancel', () => finish(false), 'btn-secondary'),
          btn('check', 'Use photo', () => finish(true), 'btn-primary'))),
      { onClose: (b) => resolve(b || null), dismissable: false });
      paint();
    };
    img.src = url;
  });
}

/** Opens the add/edit player form. Resolves with the saved player, 'deleted', or null when cancelled. */
export async function openPlayerEditor(existing = null) {
  const count = (await store.players()).length;
  return new Promise((resolve) => {
    // Colour is no longer chosen by hand: existing players keep theirs, new players get the next one.
    const p = existing ? { ...existing } : { name: '', avatar: AVATARS[count % AVATARS.length], color: PLAYER_COLORS[count % PLAYER_COLORS.length] };
    let photo = p.photo || null;
    let photoChanged = false;
    let removedNow = false; // a removed photo is gone right away, even if the form is cancelled

    const preview = h('div', { class: 'editor-preview' });
    const avatarRow = h('div', { class: 'avatar-row' });
    const name = h('input', { class: 'name-input', type: 'text', value: p.name, placeholder: 'Name', maxlength: '16', 'aria-label': 'Name', autocomplete: 'off' });

    const picker = filePicker({
      onFiles: async ([f]) => {
        const cropped = await cropPhoto(f);
        if (!cropped) return;
        photo = cropped;
        photoChanged = true;
        draw();
      },
    });

    /** X on an added photo: remove it now (also from device storage) and fall back to the avatar. */
    async function removePhoto() {
      if (!await confirmDialog({ icon: 'trash', title: 'Remove this photo?', yes: 'Remove', yesIcon: 'trash', danger: true })) return;
      photo = null;
      if (existing && existing.photo) {
        p.photo = null;
        p.photoV = (p.photoV || 0) + 1;
        await store.savePlayer({ ...existing, photo: null, photoV: p.photoV });
        store.revoke('player:' + existing.id);
        existing.photo = null;
        photoChanged = false;
        removedNow = true;
      } else {
        photoChanged = true;
      }
      draw();
    }

    function draw() {
      previewV++;
      fill(preview, h('div', { class: 'photo-wrap' },
        avatarEl({ ...p, id: 'preview', photo, photoV: previewV }, 96),
        photo ? h('button', { type: 'button', class: 'photo-x', 'aria-label': 'Remove photo', title: 'Remove photo', onclick: () => { sound.tap(); removePhoto(); } }, ico('x')) : null));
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
        }, ico('camera'), h('span', { class: 'photo-pick-lbl' }, 'My photo')),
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
        h('span', { class: 'field-hint' }, ico('camera'), 'Use my photo: choose one from the gallery')),
      h('div', { class: 'confirm-actions' },
        btn('x', 'Cancel', () => d.close(null), 'btn-secondary'),
        btn('check', 'Save', save, 'btn-primary')),
      existing ? btn('trash', 'Delete player', remove, 'btn-danger-outline editor-delete') : null),
    { onClose: (r) => resolve(r || (removedNow ? 'changed' : null)), dismissable: false });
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
export function whoIsPlayingTitle(title = 'Who is playing?') {
  return h('div', { class: 'section-head' },
    h('h3', { class: 'section-title' }, ico('users'), title),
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
