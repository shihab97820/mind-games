// The list of games shown on the home screen and in the ⋮ games menu.
//
// To add a puzzle-style game: write js/games/<name>.js exporting a game object (see the
// comment at the top of js/games/common/shell.js), add it to PUZZLE_GAMES below, and add
// the file to the ASSETS list in sw.js so it works offline.
import colorPath from './colorpath.js';
import oneStroke from './onestroke.js';
import jigsaw from './jigsaw.js';
import slide from './slide.js';
import lights from './lights.js';

export const PUZZLE_GAMES = [colorPath, oneStroke, jigsaw, slide, lights];

export const GAMES = [
  {
    id: 'memory',
    name: 'Memory Cards',
    icon: '🃏',
    colors: ['#ff7a59', '#ffb347'],
    screen: 'memory-menu',
  },
  ...PUZZLE_GAMES.map((g) => ({ id: g.id, name: g.name, icon: g.icon, colors: g.colors, screen: `${g.id}-menu` })),
];

export const gameInfo = (id) => GAMES.find((g) => g.id === id);
