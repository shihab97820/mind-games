import * as memory from './memory/index.js';

const GAME_MODULES = [memory];

export function registerGames(router) {
  GAME_MODULES.forEach((g) => g.register(router));
}
