// Registers the service worker and shows the "Update available" banner when a new version is ready.
export function initUpdates() {
  if (!('serviceWorker' in navigator)) return;
  let wanted = false;
  let reloading = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!wanted || reloading) return;
    reloading = true;
    location.reload();
  });

  const offer = (worker) => {
    const banner = document.getElementById('update-banner');
    const button = banner.querySelector('button');
    banner.hidden = false;
    button.disabled = false;
    button.onclick = () => {
      button.disabled = true;
      wanted = true;
      worker.postMessage('SKIP_WAITING');
    };
  };

  navigator.serviceWorker.register('./sw.js').then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
    setInterval(check, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  }).catch((err) => console.warn('Service worker not registered:', err));
}
