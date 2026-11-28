import { homeScreen } from './home.js';
import { playersScreen } from './players.js';
import { historyScreen } from './history.js';

export function registerScreens(router) {
  router.register('home', homeScreen);
  router.register('players', playersScreen);
  router.register('history', historyScreen);
}
