// Scoreboard, per-player history, best-time records and reset options.
import { h, fill, btn, avatarEl, topbar, confirmDialog } from '../core/ui.js';
import { store } from '../core/store.js';
import { MODES, getTheme } from '../games/memory/themes.js';
import { fmtTime } from '../games/memory/game.js';
import { gameInfo } from '../games/registry.js';
import { LEVELS } from '../games/common/shell.js';

const dateStr = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

const isPuzzle = (r) => r.game && r.game !== 'memory';

function puzzleRow(r) {
  const g = gameInfo(r.game);
  return h('li', { class: 'hist-row' + (r.won ? ' won' : '') },
    h('span', { class: 'hist-date' }, '📅 ' + dateStr(r.date)),
    h('span', { title: g?.name }, g?.icon || '🎮'),
    h('span', { title: LEVELS[r.level]?.label }, LEVELS[r.level]?.icon || ''),
    h('span', {}, '👣' + r.moves),
    r.time ? h('span', {}, '⏱️' + fmtTime(r.time)) : null,
    r.won ? h('span', { class: 'hist-win' }, '🏆') : null);
}

function historyRow(r) {
  if (isPuzzle(r)) return puzzleRow(r);
  const theme = getTheme(r.mode, r.theme);
  return h('li', { class: 'hist-row' + (r.won ? ' won' : '') },
    h('span', { class: 'hist-date' }, '📅 ' + dateStr(r.date)),
    h('span', { title: MODES[r.mode]?.label }, MODES[r.mode]?.icon || '🎮'),
    h('span', { title: theme.label }, theme.icon),
    h('span', {}, '🃏' + r.cards),
    h('span', {}, '⭐' + r.score),
    r.time ? h('span', {}, '⏱️' + fmtTime(r.time)) : null,
    r.won ? h('span', { class: 'hist-win' }, '🏆') : null);
}

export function scoresScreen() {
  const el = h('section', { class: 'screen scores-screen' });
  const body = h('div', { class: 'content' });
  el.append(topbar(h('span', {}, '🏆 Scores')), body);
  const openIds = new Set();

  async function render() {
    const players = await store.players();
    const bests = await store.bests();
    const rows = await Promise.all(players.map(async (p) => ({ p, results: await store.results(p.id) })));
    rows.sort((a, b) => b.results.filter((r) => r.won).length - a.results.filter((r) => r.won).length);

    fill(body, 
      !players.length ? h('p', { class: 'empty' }, h('span', { class: 'big-ico' }, '👨‍👩‍👧'), 'No players yet') : null,
      h('div', { class: 'list' }, rows.map(({ p, results }, i) => {
        const wins = results.filter((r) => r.won).length;
        const times = results.filter((r) => r.time && r.won).map((r) => r.time);
        const open = openIds.has(p.id);
        return h('div', { class: 'score-card', style: `--pc:${p.color}` },
          h('div', { class: 'score-head' },
            h('span', { class: 'rank' }, ['🥇', '🥈', '🥉'][i] || String(i + 1)),
            avatarEl(p, 60),
            h('span', { class: 'row-name' }, p.name),
            h('div', { class: 'score-stats' },
              h('span', { class: 'stat-chip', title: 'Games' }, '🎮', String(results.length)),
              h('span', { class: 'stat-chip', title: 'Wins' }, '🏆', String(wins)),
              times.length ? h('span', { class: 'stat-chip', title: 'Best time' }, '⏱️', fmtTime(Math.min(...times))) : null)),
          h('div', { class: 'row' },
            btn('📜', open ? 'Hide' : 'History', () => { if (open) openIds.delete(p.id); else openIds.add(p.id); render(); }, 'btn-blue btn-sm'),
            btn('🔄', 'Reset', async () => {
              if (await confirmDialog({ icon: '🔄', title: `Reset scores of ${p.name}?`, yes: 'Reset', yesIcon: '🔄', danger: true })) {
                await store.resetPlayer(p.id);
                render();
              }
            }, 'btn-grey btn-sm')),
          open ? (results.length
            ? h('ul', { class: 'hist' }, [...results].sort((a, b) => b.date - a.date).slice(0, 50).map(historyRow))
            : h('p', { class: 'hint' }, '🤷 No games yet')) : null);
      })),
      bests.length ? h('div', { class: 'panel' },
        h('h3', { class: 'section-title' }, '⏱️ Best times'),
        h('ul', { class: 'records' }, bests.sort((a, b) => (a.game || 'memory').localeCompare(b.game || 'memory') || (a.cards || 0) - (b.cards || 0)).map((b) => {
          const p = players.find((x) => x.id === b.playerId) || { name: b.name, avatar: b.avatar || '🙂', color: '#cbd5e1' };
          if (isPuzzle(b)) {
            const g = gameInfo(b.game);
            return h('li', { class: 'record-row' },
              h('span', { title: g?.name }, g?.icon || '🎮'), h('span', {}, LEVELS[b.level]?.icon || ''),
              h('b', {}, '⏱️ ' + fmtTime(b.time)), avatarEl(p, 36), h('span', { class: 'nm' }, p.name));
          }
          const theme = getTheme(b.mode, b.theme);
          return h('li', { class: 'record-row' },
            h('span', {}, MODES[b.mode]?.icon), h('span', {}, theme.icon), h('span', {}, '🃏' + b.cards),
            h('b', {}, '⏱️ ' + fmtTime(b.time)), avatarEl(p, 36), h('span', { class: 'nm' }, p.name));
        }))) : null,
      players.length || bests.length ? h('div', { class: 'play-row' }, btn('🗑️', 'Reset all scores', async () => {
        if (await confirmDialog({ icon: '🗑️', title: 'Reset ALL scores and records?', yes: 'Reset all', yesIcon: '🗑️', danger: true })) {
          await store.resetAll();
          render();
        }
      }, 'btn-red')) : null,
    );
  }

  return { el, onShow: render };
}
