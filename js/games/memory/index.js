import { memoryMenu } from './menu.js';
import { memorySettings } from './settings.js';
import { memoryGame } from './game.js';

export function register(router) {
  router.register('memory-menu', memoryMenu);
  router.register('memory-settings', memorySettings);
  router.register('memory-game', memoryGame);
}
