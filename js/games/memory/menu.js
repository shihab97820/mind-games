// Memory game start screen: mode toggle, History and Settings (top right), who is playing,
// a summary of the current settings, and the Play button.
import { router } from '../../core/router.js';
import { h, fill, btn, ico, iconBtn, avatarEl, topbar, toast, alertDialog, segToggle } from '../../core/ui.js';
import { store, GUEST } from '../../core/store.js';
import { sound } from '../../core/sound.js';
import { openPlayerEditor } from '../../screens/players.js';
import { MODES, LEVELS, currentTheme, plannedCards } from './themes.js';

export function modeToggle(onChange) {
  return segToggle(Object.entries(MODES).map(([id, m]) => ({ id, icon: m.icon, label: m.label })),
    store.settings.mode, (id) => { store.save({ mode: id }); onChange?.(); }, 'Game mode');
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
      }, avatarEl(p, 56), h('span', { class: 'pt-name' }, p.name),
      order >= 0 ? h('span', { class: 'pt-badge' }, String(order + 1)) : null);
    };
    const chip = (icon, text, off = false) => h('button', { type: 'button', class: 'sum-chip' + (off ? ' off' : ''), onclick: openSettings }, ico(icon), text);

    fill(el,
      topbar(h('span', { class: 'tb-title' }, ico('g-memory'), 'Memory'), {
        right: [
          modeToggle(render),
          iconBtn('trophy', 'History', () => router.go('history', { gameId: 'memory' })),
          iconBtn('settings', 'Settings', openSettings),
        ],
      }),
      h('div', { class: 'content' },
        h('h3', { class: 'section-title' }, ico('users'), 'Who is playing?'),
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
          }, h('span', { class: 'avatar add-av', style: '--s:56px' }, ico('plus')), h('span', { class: 'pt-name' }, 'Add player'))),
        h('h3', { class: 'section-title' }, ico(MODES[s.mode].icon), `${MODES[s.mode].label} game`),
        h('div', { class: 'summary' },
          chip(theme.icon, theme.label),
          chip('cards', `${total} cards`),
          chip(lvl.icon, lvl.label),
          chip('eye', s.peek ? '3 sec look' : 'No look', !s.peek),
          chip('timer', s.timer ? 'Timer on' : 'Timer off', !s.timer)),
        h('div', { class: 'play-row' },
          btn('play', 'Play', play, 'btn-primary btn-play' + (sel.length ? '' : ' disabled')))),
    );
  }

  async function play() {
    const sel = selected();
    if (!sel.length) { toast('hand', 'Choose who is playing'); return; }
    const s = store.settings;
    if (s.mode === 'pair' && s.pairTheme === 'photos') {
      const count = (await store.photos()).length;
      if (count < 3) {
        const r = await alertDialog({ icon: 'image', title: 'Add at least 3 photos first', ok: 'OK', extra: { icon: 'plus', label: 'Add photos' } });
        if (r === 'extra') router.go('memory-settings');
        return;
      }
    }
    const { wanted, max, total } = await plannedCards();
    if (wanted > max) toast('cards', `${total} cards for this theme`);
    router.go('memory-game', { players: sel.map(byId) });
  }

  return { el, onShow: render };
}
