// Shared frame for the single-player puzzle games (Color Path, One Stroke, Photo Puzzle,
// Slide Puzzle, Lights Out): start screen (player, level, settings, sound), play screen
// (top bar with moves / time / tools), quit confirm, win screen, and saving scores.
//
// A game is a plain object ("def"):
//   { id, name, icon, colors:[c1,c2], how:[[icon,text],…], defaults:{…},
//     settings?({cfg,set}) -> Promise<Element|null>   extra panels on the start screen
//     onLevel?(levelId) -> patch                        settings to apply when a level is picked
//     variant?(cfg) -> string                           splits best-time records (e.g. piece count)
//     next?(cfg) -> patch                               what "Next level" changes (default: harder level)
//     start(ctx) -> {destroy?} | Promise                builds the puzzle into ctx.stage }
import { router } from '../../core/router.js';
import { h, fill, btn, iconBtn, avatarEl, topbar, confirmDialog, soundToggle, openDialog } from '../../core/ui.js';
import { store, GUEST } from '../../core/store.js';
import { sound } from '../../core/sound.js';
import { openPlayerEditor } from '../../screens/players.js';

export const LEVELS = {
  easy: { icon: '🐢', label: 'Easy' },
  medium: { icon: '🐇', label: 'Medium' },
  hard: { icon: '🚀', label: 'Hard' },
};
export const LEVEL_ORDER = ['easy', 'medium', 'hard'];
export const harder = (id) => LEVEL_ORDER[Math.min(LEVEL_ORDER.indexOf(id) + 1, LEVEL_ORDER.length - 1)];

export const fmtTime = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const rand = (n) => Math.floor(Math.random() * n);
export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- per-game settings (store.settings.games[id]) ----------
export function getCfg(def) {
  return { level: 'easy', ...(def.defaults || {}), ...((store.settings.games || {})[def.id] || {}) };
}
export function setCfg(def, patch) {
  const all = { ...(store.settings.games || {}) };
  all[def.id] = { ...getCfg(def), ...patch };
  store.save({ games: all });
}

// ---------- small UI pieces for game settings ----------
export function choice({ icon, label, on, onClick, cls = '' }) {
  return h('button', {
    type: 'button',
    class: `choice ${cls}` + (on ? ' on' : ''),
    'aria-pressed': String(!!on),
    onclick: () => { sound.tap(); onClick(); },
  }, h('span', { class: 'choice-ico' }, icon), h('span', { class: 'choice-lbl' }, label), on ? h('span', { class: 'tick' }, '✔️') : null);
}

export function switchRow(icon, label, value, onChange) {
  return h('button', {
    type: 'button',
    class: 'switch-row' + (value ? ' on' : ''),
    role: 'switch',
    'aria-checked': String(value),
    onclick: () => { sound.tap(); onChange(!value); },
  }, h('span', { class: 'ico' }, icon), h('span', { class: 'sw-lbl' }, label),
  h('span', { class: 'switch' }, h('span', { class: 'knob' }, value ? '✔' : '✖')));
}

export const panel = (title, ...kids) => h('div', { class: 'panel' }, h('h3', { class: 'section-title' }, title), kids);

async function currentPlayer() {
  const id = store.settings.puzzlePlayer || 'guest';
  if (id === 'guest') return GUEST;
  return (await store.players()).find((p) => p.id === id) || GUEST;
}

// ---------- start screen ----------
export function puzzleMenu(def) {
  const el = h('section', { class: 'screen menu-screen puzzle-menu' });

  async function render() {
    const players = await store.players();
    const cfg = getCfg(def);
    const sel = (await currentPlayer()).id;
    const pick = (id) => { store.save({ puzzlePlayer: id }); render(); };
    const tile = (p) => h('button', {
      type: 'button',
      class: 'player-tile' + (p.id === sel ? ' on' : ''),
      style: `--pc:${p.color}`,
      'aria-pressed': String(p.id === sel),
      onclick: () => { sound.tap(); pick(p.id); },
    }, avatarEl(p, 72), h('span', { class: 'pt-name' }, p.name), p.id === sel ? h('span', { class: 'pt-badge' }, '✔') : null);

    const extra = def.settings ? await def.settings({ cfg, set: (patch) => { setCfg(def, patch); render(); } }) : null;

    fill(el,
      topbar(h('span', {}, `${def.icon} ${def.name}`), { right: [soundToggle()] }),
      h('div', { class: 'content' },
        h('div', { class: 'game-hero', style: `--c1:${def.colors[0]};--c2:${def.colors[1]}` },
          h('span', { class: 'hero-ico' }, def.icon),
          h('div', { class: 'how' }, def.how.map(([i, t]) => h('span', { class: 'how-chip' }, h('span', { class: 'ico' }, i), t)))),
        h('h3', { class: 'section-title' }, '👤 Who is playing?'),
        h('div', { class: 'player-grid' },
          players.map(tile),
          tile(GUEST),
          h('button', {
            type: 'button', class: 'player-tile add',
            onclick: async () => {
              sound.tap();
              const p = await openPlayerEditor();
              if (p && p.id) pick(p.id);
            },
          }, h('span', { class: 'avatar add-av', style: '--s:72px' }, '➕'), h('span', { class: 'pt-name' }, 'New player'))),
        panel('📶 Level', h('div', { class: 'choice-grid three' }, LEVEL_ORDER.map((id) => choice({
          icon: LEVELS[id].icon, label: LEVELS[id].label, on: cfg.level === id,
          onClick: () => { setCfg(def, { level: id, ...(def.onLevel?.(id) || {}) }); render(); },
        })))),
        extra,
        h('div', { class: 'panel switches' },
          switchRow(store.settings.sound ? '🔊' : '🔇', 'Sound', store.settings.sound, (v) => { store.save({ sound: v }); render(); })),
        h('div', { class: 'play-row' }, btn('▶️', 'Play', () => router.go(`${def.id}-play`), 'btn-green btn-play'))),
    );
  }

  return { el, onShow: render };
}

// ---------- win overlay ----------
const CONFETTI = ['#ff5757', '#ff9f1c', '#ffd60a', '#2ec4b6', '#3a86ff', '#8338ec', '#ff006e', '#22c55e'];
function confetti() {
  const wrap = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < 80; i++) {
    wrap.append(h('i', {
      style: `left:${Math.random() * 100}%;background:${CONFETTI[i % CONFETTI.length]};` +
        `animation-delay:${(Math.random() * 1.8).toFixed(2)}s;animation-duration:${(2.6 + Math.random() * 2).toFixed(2)}s;` +
        `--r:${Math.round(Math.random() * 360)}deg;--x:${Math.round(Math.random() * 120 - 60)}px`,
    }));
  }
  return wrap;
}

// ---------- play screen ----------
export async function puzzlePlay(def) {
  const player = await currentPlayer();
  let cfg = getCfg(def);
  let game = null, token = 0, moves = 0, startAt = 0, elapsed = 0, timerInt = 0, finished = false, started = false, shown = false;
  const timers = new Set();
  const resizers = new Set();
  const later = (fn, ms) => {
    const t = token;
    const id = setTimeout(() => { timers.delete(id); if (t === token) fn(); }, ms);
    timers.add(id);
    return id;
  };

  const movesText = h('span', {}, '0');
  const timeText = h('span', {}, '0:00');
  const levelIco = h('span', {});
  const tools = h('div', { class: 'tools' });
  const previewSlot = h('div', { class: 'preview-slot' });
  const bar = h('header', { class: 'topbar game-bar puzzle-bar' },
    iconBtn('⬅️', 'Back', () => router.back(), 'back-btn'),
    h('div', { class: 'turn-chips' },
      h('div', { class: 'chip solo', style: `--pc:${player.color}`, title: player.name }, avatarEl(player, 40), h('span', { class: 'chip-name' }, player.name)),
      h('div', { class: 'stat-chip', title: 'Moves' }, '👣', movesText),
      h('div', { class: 'stat-chip', title: 'Time' }, '⏱️', timeText),
      h('div', { class: 'stat-chip', title: 'Level' }, levelIco)),
    previewSlot, tools, soundToggle());
  const stage = h('div', { class: 'puzzle-stage' });
  const layer = h('div', { class: 'game-layer' });
  const el = h('section', { class: 'screen game-screen puzzle-screen' }, bar, stage, layer);
  const ro = new ResizeObserver(() => resizers.forEach((f) => f()));

  const tick = () => {
    if (startAt && !finished) elapsed = performance.now() - startAt;
    timeText.textContent = fmtTime(elapsed);
  };

  function showPreview(url) {
    const d = openDialog(h('div', { class: 'preview-big' }, h('img', { src: url, alt: '' }), btn('👍', 'OK', () => d.close(), 'btn-green')));
  }

  const ctx = {
    def, player, stage,
    get cfg() { return cfg; },
    get level() { return cfg.level; },
    get finished() { return finished; },
    get moves() { return moves; },
    later,
    onResize(fn) { resizers.add(fn); },
    tool(icon, label, fn) { const b = iconBtn(icon, label, fn, 'tool-btn'); tools.append(b); return b; },
    move(n = 1) {
      if (finished) return;
      started = true;
      moves += n;
      movesText.textContent = String(moves);
    },
    preview(url) {
      fill(previewSlot, h('button', { type: 'button', class: 'preview-btn', 'aria-label': 'Show picture', title: 'Picture', onclick: () => { sound.tap(); showPreview(url); } },
        h('img', { src: url, alt: '' })));
    },
    fail() {
      sound.wrong();
      stage.classList.remove('fail-flash');
      void stage.offsetWidth;
      stage.classList.add('fail-flash');
    },
    win: () => win(),
    restart: () => newGame(),
  };

  async function newGame() {
    token++;
    const my = token;
    timers.forEach(clearTimeout);
    timers.clear();
    clearInterval(timerInt);
    game?.destroy?.();
    game = null;
    resizers.clear();
    fill(layer); fill(tools); fill(previewSlot); fill(stage);
    cfg = getCfg(def);
    moves = 0; finished = false; started = false; elapsed = 0; startAt = 0;
    movesText.textContent = '0';
    timeText.textContent = '0:00';
    levelIco.textContent = LEVELS[cfg.level]?.icon || '🐢';
    const g = await def.start(ctx);
    if (my !== token) { g?.destroy?.(); return; }
    game = g;
    startAt = performance.now();
    timerInt = setInterval(tick, 250);
    resizers.forEach((f) => f());
  }

  function nextLevel() {
    const patch = def.next ? def.next(cfg) : (() => { const l = harder(cfg.level); return { level: l, ...(def.onLevel?.(l) || {}) }; })();
    setCfg(def, patch);
    newGame();
  }

  async function win() {
    if (finished) return;
    finished = true;
    clearInterval(timerInt);
    tick();
    const time = Math.round(elapsed);
    const date = Date.now();
    const variant = String(def.variant?.(cfg) ?? '');
    if (!player.guest) {
      await store.addResults([{ playerId: player.id, date, game: def.id, level: cfg.level, variant, score: moves, moves, won: true, time, players: 1 }]);
    }
    const key = `${def.id}:${cfg.level}:${variant}`;
    const prev = player.guest ? null : await store.best(key);
    const record = !player.guest && (!prev || time < prev.time);
    if (record) {
      await store.setBest(key, { time, playerId: player.id, name: player.name, avatar: player.avatar, game: def.id, level: cfg.level, variant, date });
    }
    later(() => showWin(time, record, prev), 700);
  }

  function showWin(time, record, prev) {
    sound.win();
    layer.append(h('div', { class: 'win' }, confetti(), h('div', { class: 'win-card' },
      h('div', { class: 'win-trophy' }, '🏆'),
      h('div', { class: 'win-avatars' }, h('div', { class: 'win-av' }, h('span', { class: 'crown' }, '👑'), avatarEl(player, 92), h('div', { class: 'win-name' }, player.name))),
      h('h2', { class: 'win-title' }, '🎉 Well done!'),
      h('div', { class: 'win-stats' },
        h('span', { class: 'stat-chip big' }, '👣', String(moves)),
        h('span', { class: 'stat-chip big' }, '⏱️', fmtTime(time)),
        h('span', { class: 'stat-chip big' }, LEVELS[cfg.level].icon)),
      record ? h('div', { class: 'win-time record' }, '🥇 New record!')
        : prev ? h('div', { class: 'win-time' }, h('span', { class: 'muted' }, `🥇 ${fmtTime(prev.time)}`)) : null,
      h('div', { class: 'win-actions' },
        h('div', { class: 'row' },
          btn('🔁', 'Play again', () => newGame(), 'btn-green btn-big'),
          btn('⏭️', 'Next level', () => nextLevel(), 'btn-yellow btn-big')),
        h('div', { class: 'row' },
          btn('⚙️', 'Menu', () => router.back(), 'btn-blue'),
          btn('🏠', 'Home', () => router.home(), 'btn-purple'))))));
  }

  return {
    el,
    onShow() {
      ro.observe(stage);
      if (!shown) { shown = true; newGame(); }
    },
    async onBack() {
      if (finished || !started) return true;
      return confirmDialog({ icon: '🚪', title: 'Quit game?', yes: 'Quit', yesIcon: '🚪', no: 'Keep playing', noIcon: '▶️', danger: true });
    },
    onLeave() {
      token++;
      timers.forEach(clearTimeout);
      clearInterval(timerInt);
      game?.destroy?.();
      ro.disconnect();
    },
  };
}

export function registerPuzzle(router, def) {
  router.register(`${def.id}-menu`, () => puzzleMenu(def));
  router.register(`${def.id}-play`, () => puzzlePlay(def));
}
