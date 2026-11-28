// Per-game History: recent games, each player's best results, "New Best!" marks, and Clear history.
import { h, fill, btn, ico, avatarEl, topbar, confirmDialog } from '../core/ui.js';
import { store, GUEST } from '../core/store.js';
import { gameInfo } from '../games/registry.js';
import { MODES, getTheme } from '../games/memory/themes.js';
import { LEVELS, LEVEL_ORDER, fmtTime } from '../games/common/shell.js';

const when = (t) => {
  const d = new Date(t);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' · '
    + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};
const newBest = () => h('span', { class: 'badge-best' }, ico('star'), 'New Best!');

export function historyScreen({ gameId }) {
  const game = gameInfo(gameId);
  const el = h('section', { class: 'screen history-screen' });
  const body = h('div', { class: 'content' });
  el.append(topbar(h('span', { class: 'tb-title' }, ico(game.icon), `${game.name} · History`)), body);

  async function render() {
    const players = await store.players();
    const rows = (await store.allResults()).filter((r) => game.history.ids.includes(r.game || 'memory'));
    const person = (id, name) => (id === 'guest' ? GUEST
      : players.find((p) => p.id === id) || { id, name: name || 'Player', avatar: '🙂', color: '#cbd5e1' });

    if (!rows.length) {
      fill(body, h('div', { class: 'empty' }, h('span', { class: 'empty-ico' }, ico('trophy')), h('p', {}, 'No games yet. Play one!')));
      return;
    }

    const content = game.history.kind === 'memory' ? memoryHistory(rows, person) : timedHistory(rows, person, game);
    fill(body,
      content,
      h('div', { class: 'play-row' }, btn('trash', 'Clear history', async () => {
        if (await confirmDialog({ icon: 'trash', title: `Clear all ${game.name} history?`, yes: 'Clear', yesIcon: 'trash', danger: true })) {
          await store.clearGameHistory(game.history.ids);
          render();
        }
      }, 'btn-danger-outline')));
  }

  return { el, onShow: render };
}

// ---------- Memory Cards: multiplayer sessions ----------
function memoryHistory(rows, person) {
  const sessions = new Map();
  rows.forEach((r) => {
    if (!sessions.has(r.date)) sessions.set(r.date, []);
    sessions.get(r.date).push(r);
  });
  const recent = [...sessions.entries()].sort((a, b) => b[0] - a[0]).slice(0, 40);

  const stats = new Map();
  rows.forEach((r) => {
    const s = stats.get(r.playerId) || { id: r.playerId, name: r.name, games: 0, wins: 0, best: null };
    s.games++;
    if (r.won) s.wins++;
    if (r.won && r.time && (s.best == null || r.time < s.best)) s.best = r.time;
    stats.set(r.playerId, s);
  });
  const table = [...stats.values()].sort((a, b) => b.wins - a.wins || b.games - a.games);

  return [
    h('h3', { class: 'section-title' }, ico('users'), 'Players'),
    h('div', { class: 'card-list' }, table.map((s, i) => h('div', { class: 'stat-row' },
      h('span', { class: 'rank' }, i === 0 && s.wins ? ico('crown') : String(i + 1)),
      avatarEl(person(s.id, s.name), 36),
      h('span', { class: 'row-name' }, person(s.id, s.name).name),
      h('span', { class: 'pill', title: 'Games' }, ico('cards'), String(s.games)),
      h('span', { class: 'pill', title: 'Wins' }, ico('trophy'), String(s.wins)),
      s.best != null ? h('span', { class: 'pill', title: 'Best time' }, ico('timer'), fmtTime(s.best)) : null))),
    h('h3', { class: 'section-title' }, ico('calendar'), 'Recent games'),
    h('div', { class: 'card-list' }, recent.map(([date, rs]) => {
      const r0 = rs[0];
      const theme = getTheme(r0.mode, r0.theme);
      const winners = rs.filter((r) => r.won);
      const result = winners.length === 1
        ? h('span', { class: 'winner' }, ico('crown'), person(winners[0].playerId, winners[0].name).name)
        : winners.length > 1 ? h('span', { class: 'winner' }, 'Draw') : h('span', { class: 'muted' }, 'No winner');
      const time = rs.find((r) => r.time)?.time;
      return h('div', { class: 'hist-item' },
        h('div', { class: 'hist-top' },
          h('span', { class: 'hist-date' }, when(date)),
          rs.some((r) => r.newBest) ? newBest() : null),
        h('div', { class: 'hist-main' },
          h('span', { class: 'pill', title: MODES[r0.mode]?.label }, ico(MODES[r0.mode]?.icon || 'cards'), MODES[r0.mode]?.label || ''),
          h('span', { class: 'pill', title: theme.label }, ico(theme.icon), `${r0.cards}`),
          r0.level && LEVELS[r0.level] ? h('span', { class: 'pill' }, ico(LEVELS[r0.level].icon), LEVELS[r0.level].label) : null,
          time ? h('span', { class: 'pill' }, ico('timer'), fmtTime(time)) : null),
        h('div', { class: 'hist-players' },
          rs.map((r) => h('span', { class: 'hp' + (r.won ? ' won' : '') }, avatarEl(person(r.playerId, r.name), 26), String(r.score))),
          result));
    })),
  ];
}

// ---------- timed single-player games ----------
function timedHistory(rows, person, game) {
  const recent = [...rows].sort((a, b) => b.date - a.date).slice(0, 50);
  const byPlayer = new Map();
  rows.forEach((r) => {
    if (!r.time) return;
    const s = byPlayer.get(r.playerId) || { id: r.playerId, name: r.name, count: 0, best: {} };
    s.count++;
    const k = `${r.mode || ''}|${r.level}`; // a separate best for every mode + level
    if (s.best[k] == null || r.time < s.best[k]) s.best[k] = r.time;
    byPlayer.set(r.playerId, s);
  });
  const top = (s) => Math.min(...Object.values(s.best));
  const table = [...byPlayer.values()].sort((a, b) => top(a) - top(b));
  const modeOf = (r) => game.modes?.[r.mode];
  const modeIds = game.modes ? Object.keys(game.modes) : [''];
  const bestKeys = modeIds.flatMap((m) => LEVEL_ORDER.map((l) => [m, l]));

  return [
    h('h3', { class: 'section-title' }, ico('medal'), 'Best times'),
    h('div', { class: 'card-list' }, table.map((s, i) => h('div', { class: 'stat-row' },
      h('span', { class: 'rank' }, i === 0 ? ico('crown') : String(i + 1)),
      avatarEl(person(s.id, s.name), 36),
      h('span', { class: 'row-name' }, person(s.id, s.name).name),
      bestKeys.filter(([m, l]) => s.best[`${m}|${l}`] != null).map(([m, l]) => h('span', { class: 'pill', title: `${game.modes?.[m]?.label || ''} ${LEVELS[l].label}`.trim() },
        m ? ico(game.modes[m].icon) : null, ico(LEVELS[l].icon), fmtTime(s.best[`${m}|${l}`])))))),
    h('h3', { class: 'section-title' }, ico('calendar'), 'Recent games'),
    h('div', { class: 'card-list' }, recent.map((r) => h('div', { class: 'hist-item' + (r.newBest ? ' best' : '') },
      h('div', { class: 'hist-top' }, h('span', { class: 'hist-date' }, when(r.date)), r.newBest ? newBest() : null),
      h('div', { class: 'hist-main' },
        avatarEl(person(r.playerId, r.name), 30),
        h('span', { class: 'row-name' }, person(r.playerId, r.name).name),
        modeOf(r) ? h('span', { class: 'pill', title: modeOf(r).label }, ico(modeOf(r).icon), modeOf(r).label) : null,
        LEVELS[r.level] ? h('span', { class: 'pill', title: LEVELS[r.level].label }, ico(LEVELS[r.level].icon), LEVELS[r.level].label) : null,
        r.time ? h('span', { class: 'pill strong' }, ico('timer'), fmtTime(r.time)) : null)))),
  ];
}
