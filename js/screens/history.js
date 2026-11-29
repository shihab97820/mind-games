// Per-game History: each player's best records, recent games, "New Best!" marks, and Clear history.
import { h, fill, btn, ico, avatarEl, topbar, confirmDialog } from '../core/ui.js';
import { store, GUEST } from '../core/store.js';
import { gameInfo, recordFor } from '../games/registry.js';
import { MODES, themeInfo } from '../games/memory/themes.js';
import { LEVELS, fmtTime } from '../games/common/shell.js';

const when = (t) => {
  const d = new Date(t);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' · '
    + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};
const newBest = () => h('span', { class: 'badge-best' }, ico('star'), 'New Best!');
const pill = (icon, text, cls = '') => h('span', { class: 'pill ' + cls }, ico(icon), text);

export function historyScreen({ gameId }) {
  const game = gameInfo(gameId);
  const el = h('section', { class: 'screen history-screen', style: `--c1:${game.colors[0]};--c2:${game.colors[1]}` });
  const body = h('div', { class: 'content' });
  el.append(topbar(h('span', { class: 'tb-title' }, h('span', { class: 'tb-badge' }, ico(game.icon)), `${game.name} · History`)), body);

  async function render() {
    const players = await store.players();
    const rows = (await store.allResults()).filter((r) => game.history.ids.includes(r.game || 'memory'));
    const person = (id, name) => (id === 'guest' ? GUEST
      : players.find((p) => p.id === id) || { id, name: name || 'Player', avatar: '🙂', color: '#94a3b8' });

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

const groupByDate = (rows) => {
  const m = new Map();
  rows.forEach((r) => { if (!m.has(r.date)) m.set(r.date, []); m.get(r.date).push(r); });
  return [...m.entries()].sort((a, b) => b[0] - a[0]);
};

// ---------- Memory Cards: multiplayer sessions ----------
function memoryHistory(rows, person) {
  const stats = new Map();
  rows.forEach((r) => {
    const s = stats.get(r.playerId) || { id: r.playerId, name: r.name, games: 0, wins: 0, best: {} };
    s.games++;
    if (r.won) s.wins++;
    if (r.won && r.time && r.cards) s.best[r.cards] = Math.min(s.best[r.cards] ?? Infinity, r.time); // only same card count compares
    stats.set(r.playerId, s);
  });
  const table = [...stats.values()].sort((a, b) => b.wins - a.wins || b.games - a.games);

  return [
    h('h3', { class: 'section-title' }, ico('users'), 'Players'),
    h('div', { class: 'card-list' }, table.map((s, i) => h('div', { class: 'stat-row' },
      h('span', { class: 'rank' }, i === 0 && s.wins ? ico('crown') : String(i + 1)),
      avatarEl(person(s.id, s.name), 36),
      h('span', { class: 'row-name' }, person(s.id, s.name).name),
      pill('cards', `${s.games} game${s.games === 1 ? '' : 's'}`),
      pill('trophy', `${s.wins} win${s.wins === 1 ? '' : 's'}`),
      Object.entries(s.best).sort((a, b) => a[0] - b[0]).map(([cards, t]) => pill('timer', `${cards} cards ${fmtTime(t)}`, 'strong'))))),
    h('h3', { class: 'section-title' }, ico('calendar'), 'Recent games'),
    h('div', { class: 'card-list' }, groupByDate(rows).slice(0, 40).map(([date, rs]) => {
      const r0 = rs[0];
      const theme = themeInfo(r0.theme);
      const winners = rs.filter((r) => r.won);
      const result = winners.length === 1
        ? h('span', { class: 'winner' }, ico('crown'), person(winners[0].playerId, winners[0].name).name)
        : winners.length > 1 ? h('span', { class: 'winner' }, 'Draw') : h('span', { class: 'muted' }, 'No winner');
      const time = rs.find((r) => r.time)?.time;
      return h('div', { class: 'hist-item' + (rs.some((r) => r.newBest) ? ' best' : '') },
        h('div', { class: 'hist-top' }, h('span', { class: 'hist-date' }, when(date)), rs.some((r) => r.newBest) ? newBest() : null),
        h('div', { class: 'hist-main' },
          r0.mode === 'pair' ? pill(MODES.pair.icon, MODES.pair.label) : null,
          pill(theme.icon, theme.label),
          pill('cards', `${r0.cards} cards`),
          time ? pill('timer', fmtTime(time), 'strong') : null),
        h('div', { class: 'hist-players' },
          rs.map((r) => h('span', { class: 'hp' + (r.won ? ' won' : '') }, avatarEl(person(r.playerId, r.name), 26), String(r.score))),
          result));
    })),
  ];
}

// ---------- timed games (Puzzle, Color Path, One Stroke) ----------
function valueText(rec, r) {
  if (rec.kind === 'stage' && r.stage) return [ico('flag'), `Level ${r.stage}`];
  if (rec.kind === 'versus') { const n = r.score ?? r.stage ?? 0; return [ico('g-onestroke'), `${n} shape${n === 1 ? '' : 's'}`]; }
  return [ico('timer'), r.time ? fmtTime(r.time) : '–'];
}

function timedHistory(rows, person, game) {
  const def = game.def || game;
  // Best per player for every kind of record (piece count, level, mode …): times only compare like with like.
  const byPlayer = new Map();
  rows.forEach((r) => {
    const rec = recordFor(def, r);
    const s = byPlayer.get(r.playerId) || { id: r.playerId, name: r.name, best: new Map(), wins: 0 };
    const k = rec.key(r);
    const prev = s.best.get(k);
    if (rec.kind === 'time') {
      if (r.time && (!prev || r.time < prev.r.time)) s.best.set(k, { rec, r });
    } else if (rec.kind === 'stage' || rec.kind === 'versus') {
      if (r.stage != null && (!prev || r.stage > prev.r.stage)) s.best.set(k, { rec, r });
      if (rec.kind === 'versus' && r.won) s.wins++;
    }
    byPlayer.set(r.playerId, s);
  });
  const table = [...byPlayer.values()].filter((s) => s.best.size || s.wins);

  const modeOf = (r) => def.modes?.[r.mode];
  return [
    h('h3', { class: 'section-title' }, ico('medal'), 'Best records'),
    h('div', { class: 'card-list' }, table.map((s, i) => h('div', { class: 'stat-row' },
      h('span', { class: 'rank' }, String(i + 1)),
      avatarEl(person(s.id, s.name), 36),
      h('span', { class: 'row-name' }, person(s.id, s.name).name),
      s.wins ? pill('trophy', `${s.wins} win${s.wins === 1 ? '' : 's'}`, 'strong') : null,
      [...s.best.values()].map(({ rec, r }) => h('span', { class: 'pill' }, h('span', { class: 'pill-k' }, rec.label(r)), ...valueText(rec, r)))))),
    h('h3', { class: 'section-title' }, ico('calendar'), 'Recent games'),
    h('div', { class: 'card-list' }, groupByDate(rows).slice(0, 50).map(([date, rs]) => {
      const r0 = rs[0];
      const rec = recordFor(def, r0);
      const head = h('div', { class: 'hist-top' }, h('span', { class: 'hist-date' }, when(date)), rs.some((r) => r.newBest) ? newBest() : null);
      const tags = [
        modeOf(r0) ? pill(modeOf(r0).icon, modeOf(r0).label) : null,
        LEVELS[r0.level] ? pill(LEVELS[r0.level].icon, LEVELS[r0.level].label) : null,
        r0.variant && /^\d+$/.test(r0.variant) ? pill('g-puzzle', `${r0.variant} pieces`) : null,
      ];
      if (rs.length === 1) {
        return h('div', { class: 'hist-item' + (r0.newBest ? ' best' : '') }, head,
          h('div', { class: 'hist-main' },
            avatarEl(person(r0.playerId, r0.name), 30),
            h('span', { class: 'row-name' }, person(r0.playerId, r0.name).name),
            tags,
            h('span', { class: 'pill strong' }, ...valueText(rec, r0)),
            rec.kind === 'stage' && r0.stage && r0.time ? pill('timer', fmtTime(r0.time)) : null));
      }
      const w = rs.find((r) => r.won);
      return h('div', { class: 'hist-item' }, head,
        h('div', { class: 'hist-main' }, tags),
        h('div', { class: 'hist-players' },
          [...rs].sort((a, b) => (b.score || 0) - (a.score || 0)).map((r) => h('span', { class: 'hp' + (r.won ? ' won' : '') },
            avatarEl(person(r.playerId, r.name), 26), `${r.score ?? 0}`)),
          w ? h('span', { class: 'winner' }, ico('crown'), person(w.playerId, w.name).name) : h('span', { class: 'winner' }, 'Draw')));
    })),
  ];
}
