// The list of games shown on the home screen and in the ⋮ games menu.
//
// To add a timed single-player game: write js/games/<name>.js (or a folder with index.js) exporting a
// game object (see the comment at the top of js/games/common/shell.js), add it to TIMED_GAMES below,
// and add its files to the ASSETS list in sw.js so it works offline.
import puzzle from './puzzle/index.js';
import colorPath from './colorpath.js';
import oneStroke from './onestroke.js';

export const TIMED_GAMES = [puzzle, colorPath, oneStroke];

export const GAMES = [
  {
    id: 'memory',
    name: 'Memory Cards',
    icon: 'g-memory',
    colors: ['#f97316', '#fb923c'],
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
    history: { kind: 'timed', ids: [g.id, ...(g.legacyIds || [])] },
  })),
];

export const gameInfo = (id) => GAMES.find((g) => g.id === id);
