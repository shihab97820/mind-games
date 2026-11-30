// Registers the service worker, shows the "Update available" banner when a new version is ready,
// and lets the ⋮ menu check for updates by hand.
let wanted = false;

/** Reloads into a waiting new version. */
export function applyUpdate(worker) {
  wanted = true;
  worker.postMessage('SKIP_WAITING');
}

export function initUpdates() {
  if (!('serviceWorker' in navigator)) return;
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
      applyUpdate(worker);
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

/** The running app version, asked from the service worker (e.g. "1.3.2"). */
export async function currentVersion() {
  const sw = navigator.serviceWorker?.controller || (await navigator.serviceWorker?.getRegistration())?.active;
  const asked = sw ? await new Promise((resolve) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(''), 1500);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve(String(e.data || '')); };
    sw.postMessage('VERSION', [ch.port2]);
  }) : '';
  if (asked) return asked;
  // Fallback: read it from the offline cache name ("mind-games-1.3.2-…").
  const names = (await caches.keys()).map((k) => k.match(/^mind-games-(\d+\.\d+\.\d+)-/)?.[1]).filter(Boolean);
  return names.sort().pop() || '';
}

/** Waits until a newly found version has finished downloading. */
function waitForWaiting(reg, ms = 15000) {
  if (reg.waiting) return Promise.resolve(reg.waiting);
  const w = reg.installing;
  if (!w) return Promise.resolve(null);
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(reg.waiting || null), ms);
    w.addEventListener('statechange', () => {
      if (w.state === 'installed') { clearTimeout(t); resolve(reg.waiting || w); }
      if (w.state === 'redundant') { clearTimeout(t); resolve(null); }
    });
  });
}

/**
 * Checks for a new version now.
 * Resolves with { status: 'update', worker } | { status: 'none', version } | { status: 'offline' }.
 */
export async function checkForUpdates() {
  const minWait = new Promise((r) => setTimeout(r, 700)); // keep the spinner visible for a moment
  const r = await check();
  await minWait;
  return r;
}

async function check() {
  if (!navigator.onLine) return { status: 'offline' };
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return { status: 'none', version: '' };
  try {
    await reg.update();
  } catch {
    return { status: 'offline' };
  }
  const worker = await waitForWaiting(reg);
  if (worker && navigator.serviceWorker.controller) return { status: 'update', worker };
  return { status: 'none', version: await currentVersion() };
}
