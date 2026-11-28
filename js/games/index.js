import * as memory from './memory/index.js';
import { TIMED_GAMES } from './registry.js';
import { registerPuzzle } from './common/shell.js';

export function registerGames(router) {
  memory.register(router);
  TIMED_GAMES.forEach((def) => registerPuzzle(router, def));
}
