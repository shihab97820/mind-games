import * as memory from './memory/index.js';
import { PUZZLE_GAMES } from './registry.js';
import { registerPuzzle } from './common/shell.js';

export function registerGames(router) {
  memory.register(router);
  PUZZLE_GAMES.forEach((def) => registerPuzzle(router, def));
}
