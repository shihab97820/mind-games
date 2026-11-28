import { router } from '../core/router.js';
import { h, fill, btn, iconBtn, brandTitle, soundToggle, openDialog } from '../core/ui.js';
import { sound } from '../core/sound.js';
import { GAMES } from '../games/registry.js';

/** The ⋮ games menu (top-left of the home screen). */
export function openGamesMenu() {
  const d = openDialog(h('div', { class: 'games-menu' },
    h('h2', { class: 'dialog-title' }, '🎮 Games'),
    h('div', { class: 'games-menu-list' }, GAMES.map((g) => h('button', {
      type: 'button',
      class: 'gm-tile',
      style: `--c1:${g.colors[0]};--c2:${g.colors[1]}`,
      onclick: () => { sound.tap(); d.close(); router.go(g.screen); },
    }, h('span', { class: 'gm-ico' }, g.icon), h('span', { class: 'gm-name' }, g.name)))),
    btn('✖️', 'Close', () => d.close(), 'btn-grey')), { cls: 'wide' });
}

export function homeScreen() {
  const el = h('section', { class: 'screen home-screen' });

  function render() {
    fill(el,
      h('div', { class: 'home-top' }, iconBtn('⋮', 'Games', openGamesMenu, 'menu-dots'), soundToggle()),
      h('header', { class: 'home-head' },
        h('img', { class: 'home-logo', src: 'icons/icon-192.png', alt: '', width: 96, height: 96 }),
        brandTitle()),
      h('div', { class: 'game-list' },
        GAMES.map((g) => h('button', {
          type: 'button',
          class: 'game-tile',
          style: `--c1:${g.colors[0]};--c2:${g.colors[1]}`,
          onclick: () => { sound.tap(); router.go(g.screen); },
        }, h('span', { class: 'game-ico' }, g.icon), h('span', { class: 'game-name' }, g.name), h('span', { class: 'game-play' }, '▶️'))),
        h('div', { class: 'game-tile soon', 'aria-disabled': 'true' },
          h('span', { class: 'game-ico' }, '🚧'), h('span', { class: 'game-name' }, 'More games soon'))),
      h('nav', { class: 'home-nav' },
        btn('👨‍👩‍👧', 'Players', () => router.go('players'), 'btn-blue'),
        btn('🏆', 'Scores', () => router.go('scores'), 'btn-yellow')),
    );
  }

  return { el, onShow: render };
}
