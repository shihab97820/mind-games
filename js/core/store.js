// App data: settings (localStorage) + players, photos, results, records (IndexedDB).
import * as db from './db.js';

const SETTINGS_KEY = 'mg.settings.v1';

const DEFAULTS = {
  mode: 'pair',          // 'pair' | 'sequence'
  pairTheme: 'animals',
  seqTheme: 'numbers',
  level: 'easy',         // 'easy' | 'medium' | 'hard'
  cards: 10,
  peek: true,            // show all cards for 3 seconds at start
  sound: true,
  timer: false,
  lastPlayers: ['guest'],
};

export const GUEST = { id: 'guest', name: 'Guest', avatar: '🙂', color: '#94a3b8', guest: true };

export const AVATARS = ['🦁', '🐯', '🐼', '🐨', '🐸', '🐵', '🦊', '🐻', '🐰', '🐱', '🐶', '🐷',
  '🐮', '🦄', '🐔', '🐧', '👦', '👧', '👨', '👩', '👴', '👵', '👶', '🧔'];
export const PLAYER_COLORS = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#2dd4bf', '#60a5fa', '#a78bfa', '#f472b6'];

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const urlCache = new Map(); // key -> object URL

function persistStorage() {
  try { navigator.storage?.persist?.(); } catch { /* ignore */ }
}

export const store = {
  settings: { ...DEFAULTS },

  async init() {
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch { /* ignore */ }
    await db.open();
  },

  save(patch) {
    Object.assign(this.settings, patch);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
  },

  // ---------- players ----------
  async players() {
    const list = await db.getAll('players');
    return list.sort((a, b) => a.created - b.created);
  },
  async savePlayer(p) {
    if (!p.id) { p.id = uid(); p.created = Date.now(); }
    await db.put('players', p);
    if (p.photo) persistStorage();
    return p;
  },
  async deletePlayer(id) {
    await db.del('players', id);
    await this.resetPlayer(id);
    const bests = await db.getAll('bests');
    await db.delMany('bests', bests.filter((b) => b.playerId === id).map((b) => b.key));
    this.revoke('player:' + id);
  },

  // ---------- family photos ----------
  async photos() {
    const list = await db.getAll('photos');
    return list.sort((a, b) => a.created - b.created);
  },
  async addPhoto(blob) {
    const p = { id: uid(), blob, created: Date.now() };
    await db.put('photos', p);
    persistStorage();
    return p;
  },
  async deletePhoto(id) {
    await db.del('photos', id);
    this.revoke('photo:' + id);
  },
  async clearPhotos() {
    const list = await db.getAll('photos');
    list.forEach((p) => this.revoke('photo:' + p.id));
    await db.clear('photos');
  },

  // ---------- results / history ----------
  async addResults(rows) { if (rows.length) await db.putMany('results', rows); },
  results(playerId) { return db.getAllByIndex('results', 'playerId', playerId); },
  async resetPlayer(playerId) {
    const rows = await this.results(playerId);
    await db.delMany('results', rows.map((r) => r.id));
  },
  async resetAll() {
    await db.clear('results');
    await db.clear('bests');
  },

  // ---------- best-time records ----------
  best(key) { return db.get('bests', key); },
  setBest(key, value) { return db.put('bests', { key, ...value }); },
  bests() { return db.getAll('bests'); },

  // ---------- object URLs for stored images ----------
  blobUrl(key, blob, version = 0) {
    const full = key + '#' + version;
    if (urlCache.has(full)) return urlCache.get(full);
    this.revoke(key);
    const url = URL.createObjectURL(blob);
    urlCache.set(full, url);
    return url;
  },
  revoke(key) {
    for (const [k, url] of urlCache) {
      if (k.startsWith(key + '#')) { URL.revokeObjectURL(url); urlCache.delete(k); }
    }
  },
};
