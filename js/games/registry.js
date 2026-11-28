// The list of games shown on the home screen.
// To add a game: create js/games/<id>/index.js exporting register(router),
// add it to js/games/index.js, add an entry here, and add its files to sw.js.
export const GAMES = [
  {
    id: 'memory',
    name: 'Memory Cards',
    icon: '🃏',
    colors: ['#ff7a59', '#ffb347'],
    screen: 'memory-menu',
  },
];
