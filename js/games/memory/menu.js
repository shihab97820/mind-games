// Memory game start screen: mode toggle, who is playing, quick settings summary and the Play button.
import { router } from '../../core/router.js';
import { h, fill, btn, iconBtn, avatarEl, topbar, toast, alertDialog } from '../../core/ui.js';
import { store, GUEST } from '../../core/store.js';
import { sound } from '../../core/sound.js';
import { openPlayerEditor } from '../../screens/players.js';
import { MODES, LEVELS, currentTheme, plannedCards } from './themes.js';

export function modeToggle(onChange) {
  const wrap = h('div', { class: 'seg', role: 'group', 'aria-label': 'Game mode' });
  const paint = () => wrap.replaceChildren(...Object.entries(MODES).map(([id, m]) => h('button', {
    type: 'button',
    class: 'seg-btn' + (store.settings.mode === id ? ' on' : ''),
    'aria-pressed': String(store.settings.mode === id),
    onclick: () => {
      if (store.settings.mode === id) return;
      sound.tap();
      store.save({ mode: id });
      paint();
      onChange?.();
    },
  }, h('span', { class: 'seg-ico' }, m.icon), h('span', { class: 'seg-lbl' }, m.label))));
  paint();
  return wrap;
}

export function memoryMenu() {
  const el = h('section', { class: 'screen menu-screen' });
  let players = [];

  const selected = () => {
    const ids = new Set(['guest', ...players.map((p) => p.id)]);
    return (store.settings.lastPlayers || []).filter((id) => ids.has(id));
  };
  const byId = (id) => (id === 'guest' ? GUEST : players.find((p) => p.id === id));

  function toggle(id) {
    const sel = selected();
    const i = sel.indexOf(id);
    if (i >= 0) sel.splice(i, 1); else sel.push(id);
    store.save({ lastPlayers: sel });
    render();
  }

  async function render() {
    players = await store.players();
    if (!players.length && !selected().length) store.save({ lastPlayers: ['guest'] });
    const sel = selected();
    const s = store.settings;
    const theme = currentTheme();
    const { total } = await plannedCards();
    const lvl = LEVELS[s.level] || LEVELS.easy;
    const openSettings = () => router.go('memory-settings');

    const tile = (p) => {
      const order = sel.indexOf(p.id);
      return h('button', {
        type: 'button',
        class: 'player-tile' + (order >= 0 ? ' on' : ''),
        style: `--pc:${p.color}`,
        'aria-pressed': String(order >= 0),
        onclick: () => { sound.tap(); toggle(p.id); },
      }, avatarEl(p, 72), h('span', { class: 'pt-name' }, p.name),
      order >= 0 ? h('span', { class: 'pt-badge' }, String(order + 1)) : null);
    };

    fill(el, 
      topbar(h('span', {}, '🃏 Memory'), { right: [modeToggle(render), iconBtn('⋮', 'Settings', openSettings, 'menu-dots')] }),
      h('div', { class: 'content' },
        h('h3', { class: 'section-title' }, '👥 Who is playing?'),
        h('div', { class: 'player-grid' },
          players.map(tile),
          tile(GUEST),
          h('button', {
            type: 'button', class: 'player-tile add',
            onclick: async () => {
              sound.tap();
              const p = await openPlayerEditor();
              if (p && p.id) { store.save({ lastPlayers: [...selected(), p.id] }); render(); }
            },
          }, h('span', { class: 'avatar add-av', style: '--s:72px' }, '➕'), h('span', { class: 'pt-name' }, 'New player'))),
        h('h3', { class: 'section-title' }, '⚙️ Game'),
        h('div', { class: 'summary' },
          h('button', { type: 'button', class: 'sum-chip', onclick: openSettings }, h('span', { class: 'ico' }, theme.icon), theme.label),
          h('button', { type: 'button', class: 'sum-chip', onclick: openSettings }, h('span', { class: 'ico' }, '🃏'), `${total} cards`),
          h('button', { type: 'button', class: 'sum-chip', onclick: openSettings }, h('span', { class: 'ico' }, lvl.icon), lvl.label),
          h('button', { type: 'button', class: 'sum-chip' + (s.peek ? '' : ' off'), onclick: openSettings }, h('span', { class: 'ico' }, '👀'), s.peek ? '3 sec look' : 'No look'),
          h('button', { type: 'button', class: 'sum-chip' + (s.timer ? '' : ' off'), onclick: openSettings }, h('span', { class: 'ico' }, '⏱️'), s.timer ? 'Timer on' : 'Timer off')),
        h('div', { class: 'play-row' },
          btn('▶️', 'Play', play, 'btn-green btn-play' + (sel.length ? '' : ' disabled')))),
    );
  }

  async function play() {
    const sel = selected();
    if (!sel.length) { toast('👆', 'Choose who is playing'); return; }
    const s = store.settings;
    if (s.mode === 'pair' && s.pairTheme === 'photos') {
      const count = (await store.photos()).length;
      if (count < 3) {
        const r = await alertDialog({ icon: '🖼️', title: 'Add at least 3 photos first', ok: 'OK', extra: { icon: '➕', label: 'Add photos' } });
        if (r === 'extra') router.go('memory-settings');
        return;
      }
    }
    const { wanted, max, total } = await plannedCards();
    if (wanted > max) toast('🃏', `${total} cards for this theme`);
    router.go('memory-game', { players: sel.map(byId) });
  }

  return { el, onShow: render };
}
