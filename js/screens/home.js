import { router } from '../core/router.js';
import { h, fill, ico, iconBtn, brandTitle, soundToggle, openDialog, btn } from '../core/ui.js';
import { sound } from '../core/sound.js';
import { GAMES } from '../games/registry.js';

const gameIcon = (g, size = '') => h('span', { class: 'game-badge ' + size, style: `--c1:${g.colors[0]};--c2:${g.colors[1]}` }, ico(g.icon));

/** The ⋮ games menu (top-left of the home screen). */
export function openGamesMenu() {
  const d = openDialog(h('div', { class: 'games-menu' },
    h('h2', { class: 'dialog-title' }, ico('grid'), 'Games'),
    h('div', { class: 'games-menu-list' }, GAMES.map((g) => h('button', {
      type: 'button',
      class: 'gm-tile',
      onclick: () => { sound.tap(); d.close(); router.go(g.screen); },
    }, gameIcon(g, 'lg'), h('span', { class: 'gm-name' }, g.name)))),
    btn('x', 'Close', () => d.close(), 'btn-secondary')), { cls: 'wide' });
}

export function homeScreen() {
  const el = h('section', { class: 'screen home-screen' });

  function render() {
    fill(el,
      h('header', { class: 'home-top' },
        iconBtn('more', 'Games', openGamesMenu),
        h('div', { class: 'home-top-right' },
          iconBtn('users', 'Manage players', () => router.go('players')),
          soundToggle())),
      h('div', { class: 'home-head' },
        h('img', { class: 'home-logo', src: 'icons/icon-192.png', alt: '', width: 72, height: 72 }),
        brandTitle()),
      h('div', { class: 'game-list' },
        GAMES.map((g) => h('button', {
          type: 'button',
          class: 'game-tile',
          onclick: () => { sound.tap(); router.go(g.screen); },
        }, gameIcon(g), h('span', { class: 'game-name' }, g.name), h('span', { class: 'game-go' }, ico('chevron-right')))),
        h('div', { class: 'game-tile soon', 'aria-disabled': 'true' },
          h('span', { class: 'game-badge muted-badge' }, ico('plus')), h('span', { class: 'game-name' }, 'More games soon'))),
    );
  }

  return { el, onShow: render };
}
