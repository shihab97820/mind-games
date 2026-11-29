import { memoryMenu } from './menu.js';
import { memorySettingsScreen } from './settings.js';
import { memoryGame } from './game.js';

export function register(router) {
  router.register('memory-menu', memoryMenu);
  router.register('memory-settings', memorySettingsScreen);
  router.register('memory-game', memoryGame);
}
