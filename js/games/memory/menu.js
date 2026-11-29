// Memory Cards start screen: History + Settings (top right), who is playing, a read-only summary
// of the current settings, and the Play button. Settings open only from the gear icon.
import { router } from '../../core/router.js';
import { h, fill, btn, ico, iconBtn, topbar, toast } from '../../core/ui.js';
import { store, GUEST } from '../../core/store.js';
import { sound } from '../../core/sound.js';
import { openPlayerEditor, playerTile, whoIsPlayingTitle } from '../../screens/players.js';
import { memorySettings } from './themes.js';

export const MEMORY_COLORS = ['#f97316', '#f43f5e'];

export function memoryMenu() {
  const el = h('section', { class: 'screen menu-screen', style: `--c1:${MEMORY_COLORS[0]};--c2:${MEMORY_COLORS[1]}` });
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
    const m = memorySettings();

    const tile = (p) => {
      const order = sel.indexOf(p.id);
      return playerTile(p, { on: order >= 0, badge: String(order + 1), onSelect: () => toggle(p.id), onChange: render });
    };
    const item = (icon, text, off = false) => h('span', { class: 'sum-item' + (off ? ' off' : '') }, ico(icon), text);

    fill(el,
      topbar(h('span', { class: 'tb-title' }, h('span', { class: 'tb-badge' }, ico('g-memory')), 'Memory Cards'), {
        right: [
          iconBtn('trophy', 'History', () => router.go('history', { gameId: 'memory' })),
          iconBtn('settings', 'Settings', () => router.go('memory-settings')),
        ],
      }),
      h('div', { class: 'content' },
        h('div', { class: 'how' },
          h('span', { class: 'how-chip' }, ico('m-sequence'), 'Flip the cards in order: 1, 2, 3…'),
          h('span', { class: 'how-chip' }, ico('x-circle'), 'Wrong card? Next player')),
        whoIsPlayingTitle(),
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
        h('div', { class: 'summary-line', 'aria-label': 'Current settings' },
          item(m.theme.icon, m.theme.label),
          item('cards', `${m.cards} cards`),
          item('eye', m.peek ? `Preview ${m.peekSecs}s` : 'No preview', !m.peek),
          item('timer', m.timer ? 'Timer on' : 'Timer off', !m.timer)),
        h('div', { class: 'play-row' },
          btn('play', 'Play', play, 'btn-primary btn-play' + (sel.length ? '' : ' disabled')))),
    );
  }

  function play() {
    const sel = selected();
    if (!sel.length) { toast('hand', 'Choose who is playing'); return; }
    router.go('memory-game', { players: sel.map(byId) });
  }

  return { el, onShow: render };
}
