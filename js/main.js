import { store } from './core/store.js';
import { router } from './core/router.js';
import { sound } from './core/sound.js';
import { initUpdates } from './core/updates.js';
import { registerScreens } from './screens/index.js';
import { registerGames } from './games/index.js';

async function boot() {
  await store.init();
  registerScreens(router);
  registerGames(router);
  window.addEventListener('pointerdown', () => sound.unlock(), { passive: true, capture: true });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.card')) e.preventDefault(); });
  await router.start('home');

  const splash = document.getElementById('splash');
  const wait = Math.max(0, 1100 - performance.now());
  setTimeout(() => {
    splash.classList.add('hide');
    setTimeout(() => splash.remove(), 600);
  }, wait);

  initUpdates();
}

boot().catch((err) => {
  console.error(err);
  document.getElementById('splash')?.remove();
  document.getElementById('app').textContent = '⚠️ ' + err.message;
});
