import { homeScreen } from './home.js';
import { playersScreen } from './players.js';
import { scoresScreen } from './scores.js';

export function registerScreens(router) {
  router.register('home', homeScreen);
  router.register('players', playersScreen);
  router.register('scores', scoresScreen);
}
