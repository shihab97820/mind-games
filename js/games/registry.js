// The list of games shown on the home screen and in the ⋮ games menu.
//
// To add a timed single-player game: write js/games/<name>.js (or a folder with index.js) exporting a
// game object (see the comment at the top of js/games/common/shell.js), add it to TIMED_GAMES below,
// and add its files to the ASSETS list in sw.js so it works offline.
import puzzle from './puzzle/index.js';
import colorPath from './colorpath.js';
import oneStroke from './onestroke.js';
import { fmtTime } from './common/shell.js';

export const TIMED_GAMES = [puzzle, colorPath, oneStroke];

/** How a result row is ranked in History and on the home card. */
export function recordFor(game, r) {
  const fromMode = game.modes?.[r.mode]?.record;
  return fromMode || game.record || {
    kind: 'time',
    key: (x) => `${x.mode || ''}|${x.level || ''}|${x.variant || ''}`,
    label: (x) => [game.modes?.[x.mode]?.label, x.level && x.level !== 'none' ? x.level[0].toUpperCase() + x.level.slice(1) : '', x.variant && !/^(numbers|picture)$/.test(x.variant) ? x.variant : '']
      .filter(Boolean).join(' '),
  };
}

/** One short line for the home card: the best record so far and who holds it. */
function bestLine(game, rows, nameOf) {
  if (!rows.length) return 'No games yet';
  let bestTime = null, bestStage = null;
  rows.forEach((r) => {
    const rec = recordFor(game, r);
    if ((rec.kind === 'time' || game.id === 'memory') && r.time && r.won !== false && (!bestTime || r.time < bestTime.time)) bestTime = r;
    if ((rec.kind === 'stage' || rec.kind === 'versus') && r.stage && (!bestStage || r.stage > bestStage.stage)) bestStage = r;
  });
  if (bestStage) return `Top level ${bestStage.stage} · ${nameOf(bestStage)}`;
  if (bestTime) {
    const extra = game.id === 'memory' ? ` (${bestTime.cards} cards)` : '';
    return `Best ${fmtTime(bestTime.time)} · ${nameOf(bestTime)}${extra}`;
  }
  const n = new Set(rows.map((r) => r.date)).size;
  return `${n} game${n === 1 ? '' : 's'} played`;
}

export const GAMES = [
  {
    id: 'memory',
    name: 'Memory Cards',
    icon: 'g-memory',
    colors: ['#f97316', '#f43f5e'],
    screen: 'memory-menu',
    history: { kind: 'memory', ids: ['memory'] },
  },
  ...TIMED_GAMES.map((g) => ({
    id: g.id,
    name: g.name,
    icon: g.icon,
    colors: g.colors,
    screen: `${g.id}-menu`,
    modes: g.modes,
    def: g,
    history: { kind: 'timed', ids: [g.id, ...(g.legacyIds || [])] },
  })),
];

export const gameInfo = (id) => GAMES.find((g) => g.id === id);

export function summaryFor(game, allRows, players) {
  const rows = allRows.filter((r) => game.history.ids.includes(r.game || 'memory'));
  const nameOf = (r) => (r.playerId === 'guest' ? 'Guest' : players.find((p) => p.id === r.playerId)?.name || r.name || 'Player');
  return bestLine(game.def || game, rows.map((r) => ({ ...r, game: game.id })), nameOf);
}
