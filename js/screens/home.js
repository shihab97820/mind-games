import { router } from '../core/router.js';
import { h, fill, ico, iconBtn, brandTitle, soundToggle, openDialog, btn } from '../core/ui.js';
import { store } from '../core/store.js';
import { sound } from '../core/sound.js';
import { GAMES, summaryFor } from '../games/registry.js';
import { checkForUpdates, applyUpdate } from '../core/updates.js';

const accent = (g) => `--c1:${g.colors[0]};--c2:${g.colors[1]}`;
const gameIcon = (g, size = '') => h('span', { class: 'game-badge ' + size, style: accent(g) }, ico(g.icon));

/** The ⋮ menu (top-left of the home screen): only "Check for updates". */
export function openAppMenu() {
  const box = h('div', { class: 'app-menu' });
  const d = openDialog(box, { cls: 'narrow-dialog' });
  const close = btn('x', 'Close', () => d.close(), 'btn-secondary');

  const result = (icon, title, text, ...actions) => fill(box,
    h('div', { class: 'confirm' },
      h('div', { class: 'confirm-icon' }, ico(icon)),
      h('h2', { class: 'confirm-title' }, title),
      text ? h('p', { class: 'muted center' }, text) : null,
      h('div', { class: 'confirm-actions' }, ...actions, close)));

  async function check() {
    fill(box, h('div', { class: 'confirm' },
      h('div', { class: 'spinner', role: 'status', 'aria-label': 'Checking' }),
      h('h2', { class: 'confirm-title' }, 'Checking for updates…')));
    const r = await checkForUpdates();
    if (d.closed) return;
    if (r.status === 'update') {
      result('refresh', 'Update available', 'A new version of Mind Games is ready.',
        btn('refresh', 'Update now', (e) => { e.currentTarget.disabled = true; applyUpdate(r.worker); }, 'btn-primary'));
    } else if (r.status === 'offline') {
      result('alert', 'No internet connection – try again later', '');
    } else {
      result('check-circle', "You're up to date", r.version ? `Version ${r.version}` : '');
    }
  }

  fill(box,
    h('h2', { class: 'dialog-title' }, ico('more'), 'Menu'),
    h('button', { type: 'button', class: 'menu-item', onclick: () => { sound.tap(); check(); } },
      ico('refresh'), h('span', {}, 'Check for updates')),
    close);
}

export function homeScreen() {
  const el = h('section', { class: 'screen home-screen' });

  async function render() {
    const [rows, players] = await Promise.all([store.allResults(), store.players()]);
    fill(el,
      h('div', { class: 'home-glow', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
      h('header', { class: 'home-top' },
        iconBtn('more', 'Menu', openAppMenu, 'ghost'),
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
