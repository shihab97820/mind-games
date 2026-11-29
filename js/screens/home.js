import { router } from '../core/router.js';
import { h, fill, ico, iconBtn, brandTitle, soundToggle, openDialog, btn } from '../core/ui.js';
import { store } from '../core/store.js';
import { sound } from '../core/sound.js';
import { GAMES, summaryFor } from '../games/registry.js';

const accent = (g) => `--c1:${g.colors[0]};--c2:${g.colors[1]}`;
const gameIcon = (g, size = '') => h('span', { class: 'game-badge ' + size, style: accent(g) }, ico(g.icon));

/** The ⋮ games menu (top-left of the home screen). */
export function openGamesMenu() {
  const d = openDialog(h('div', { class: 'games-menu' },
    h('h2', { class: 'dialog-title' }, ico('grid'), 'Games'),
    h('div', { class: 'games-menu-list' }, GAMES.map((g) => h('button', {
      type: 'button',
      class: 'gm-tile',
      style: accent(g),
      onclick: () => { sound.tap(); d.close(); router.go(g.screen); },
    }, gameIcon(g, 'lg'), h('span', { class: 'gm-name' }, g.name)))),
    btn('x', 'Close', () => d.close(), 'btn-secondary')), { cls: 'wide' });
}

export function homeScreen() {
  const el = h('section', { class: 'screen home-screen' });

  async function render() {
    const [rows, players] = await Promise.all([store.allResults(), store.players()]);
    fill(el,
      h('div', { class: 'home-glow', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
      h('header', { class: 'home-top' },
        iconBtn('more', 'Games', openGamesMenu, 'ghost'),
        h('div', { class: 'home-brand' },
          h('img', { class: 'home-logo', src: 'icons/icon-192.png', alt: '', width: 48, height: 48 }),
          brandTitle()),
        h('div', { class: 'home-top-right' },
          iconBtn('users', 'Manage players', () => router.go('players'), 'ghost'),
          soundToggle())),
      h('div', { class: 'home-intro' },
        h('h2', {}, 'Choose a game'),
        h('p', {}, 'Train your brain, together.')),
      h('div', { class: 'game-list' },
        GAMES.map((g) => h('button', {
          type: 'button',
          class: 'game-card',
          style: accent(g),
          onclick: () => { sound.tap(); router.go(g.screen); },
        },
        h('span', { class: 'gc-glow', 'aria-hidden': 'true' }),
        gameIcon(g, 'xl'),
        h('span', { class: 'gc-text' },
          h('span', { class: 'game-name' }, g.name),
          h('span', { class: 'game-best' }, ico('trophy'), summaryFor(g, rows, players))),
        h('span', { class: 'game-go' }, ico('chevron-right'))))),
    );
  }

  return { el, onShow: render };
}
