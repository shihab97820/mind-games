// Shared frame for the timed single-player games (Puzzle, Color Path, One Stroke):
// start screen (mode toggle, History, player, level, mode-specific settings), play screen
// (running timer that pauses when the app is hidden or "Quit game?" is open, soft tick sound),
// big completion time, result screen, and saving each result to the game's History.
//
// A game is a plain object ("def"):
//   { id, name, icon, colors:[c1,c2], legacyIds?:[…],
//     how:[[icon,text],…], defaults:{…}, settings?, onLevel?, variant?, next?, start(ctx)
//     — or, for a game with modes, modes: { <modeId>: { label, icon, how, defaults, settings?, … start(ctx) } } }
//   settings({cfg,set}) -> Promise<Element|Element[]|null>  extra panels on the start screen
//   onLevel(levelId) -> patch      settings to apply when a level is picked
//   variant(cfg) -> string         splits best times (e.g. piece count)
//   next(cfg) -> patch             what "Next level" changes (default: one level harder)
//   start(ctx) -> {destroy?}       builds the puzzle into ctx.stage; calls ctx.win() when solved
import { router } from '../../core/router.js';
import { h, fill, btn, ico, iconBtn, avatarEl, topbar, confirmDialog, openDialog, segToggle, choice, switchRow, panel } from '../../core/ui.js';
import { store, GUEST } from '../../core/store.js';
import { sound } from '../../core/sound.js';
import { openPlayerEditor } from '../../screens/players.js';

export const LEVELS = {
  easy: { icon: 'level-1', label: 'Easy' },
  medium: { icon: 'level-2', label: 'Medium' },
  hard: { icon: 'level-3', label: 'Hard' },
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

export { choice, switchRow, panel };

// ---------- modes + per-game settings (store.settings.games) ----------
const games = () => store.settings.games || {};
export function getMode(def) {
  if (!def.modes) return null;
  const m = games()[def.id]?.mode;
  return def.modes[m] ? m : Object.keys(def.modes)[0];
}
export function setMode(def, mode) {
  const all = { ...games() };
  all[def.id] = { ...(all[def.id] || {}), mode };
  store.save({ games: all });
}
/** The game with its current mode's parts filled in. */
export function resolve(def) {
  if (!def.modes) return { ...def, key: def.id, mode: null };
  const mode = getMode(def);
  const md = def.modes[mode];
  return { ...def, ...md, id: def.id, name: def.name, icon: def.icon, modeIcon: md.icon, modeLabel: md.label, key: `${def.id}:${mode}`, mode };
}
export function getCfg(d) {
  return { level: 'easy', ...(d.defaults || {}), ...(games()[d.key] || {}) };
}
export function setCfg(d, patch) {
  const all = { ...games() };
  all[d.key] = { ...getCfg(d), ...patch };
  store.save({ games: all });
}

async function currentPlayer() {
  const id = store.settings.puzzlePlayer || 'guest';
  if (id === 'guest') return GUEST;
  return (await store.players()).find((p) => p.id === id) || GUEST;
}

// ---------- start screen ----------
export function puzzleMenu(def) {
  const el = h('section', { class: 'screen menu-screen puzzle-menu' });

  async function render() {
    const d = resolve(def);
    const players = await store.players();
    const cfg = getCfg(d);
    const sel = (await currentPlayer()).id;
    const s = store.settings;
    const pick = (id) => { store.save({ puzzlePlayer: id }); render(); };
    const tile = (p) => h('button', {
      type: 'button',
      class: 'player-tile' + (p.id === sel ? ' on' : ''),
      style: `--pc:${p.color}`,
      'aria-pressed': String(p.id === sel),
      onclick: () => { sound.tap(); pick(p.id); },
    }, avatarEl(p, 56), h('span', { class: 'pt-name' }, p.name), p.id === sel ? h('span', { class: 'pt-badge' }, ico('check')) : null);

    const extra = d.settings ? await d.settings({ cfg, set: (patch) => { setCfg(d, patch); render(); } }) : null;

    fill(el,
      topbar(h('span', { class: 'tb-title' }, ico(def.icon), def.name), {
        right: [
          def.modes ? segToggle(Object.entries(def.modes).map(([id, m]) => ({ id, icon: m.icon, label: m.label })), d.mode,
            (m) => { setMode(def, m); render(); }, 'Puzzle type') : null,
          iconBtn('trophy', 'History', () => router.go('history', { gameId: def.id })),
        ],
      }),
      h('div', { class: 'content' },
        h('div', { class: 'how' }, d.how.map(([i, t]) => h('span', { class: 'how-chip' }, ico(i), t))),
        h('h3', { class: 'section-title' }, ico('users'), 'Who is playing?'),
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
          }, h('span', { class: 'avatar add-av', style: '--s:56px' }, ico('plus')), h('span', { class: 'pt-name' }, 'Add player'))),
        panel('level-2', 'Level', h('div', { class: 'choice-grid three' }, LEVEL_ORDER.map((id) => choice({
          icon: LEVELS[id].icon, label: LEVELS[id].label, on: cfg.level === id,
          onClick: () => { setCfg(d, { level: id, ...(d.onLevel?.(id) || {}) }); render(); },
        })))),
        extra,
        h('div', { class: 'panel switches' },
          switchRow(s.tick ? 'tick-on' : 'tick-off', 'Clock tick sound', s.tick, (v) => { store.save({ tick: v }); render(); }),
          switchRow(s.sound ? 'volume' : 'volume-x', 'Sound', s.sound, (v) => { store.save({ sound: v }); render(); })),
        h('div', { class: 'play-row' }, btn('play', 'Play', () => router.go(`${def.id}-play`), 'btn-primary btn-play'))),
    );
  }

  return { el, onShow: render };
}

// ---------- confetti ----------
const CONFETTI = ['#f97316', '#facc15', '#22c55e', '#06b6d4', '#6366f1', '#ec4899'];
function confetti() {
  const wrap = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < 60; i++) {
    wrap.append(h('i', {
      style: `left:${Math.random() * 100}%;background:${CONFETTI[i % CONFETTI.length]};` +
        `animation-delay:${(Math.random() * 1.5).toFixed(2)}s;animation-duration:${(2.6 + Math.random() * 2).toFixed(2)}s;` +
        `--r:${Math.round(Math.random() * 360)}deg;--x:${Math.round(Math.random() * 120 - 60)}px`,
    }));
  }
  return wrap;
}

// ---------- play screen ----------
export async function puzzlePlay(def) {
  const player = await currentPlayer();
  const d = resolve(def);
  let cfg = getCfg(d);
  let game = null, token = 0, moves = 0, finished = false, started = false, shown = false;
  const timers = new Set();
  const resizers = new Set();
  const later = (fn, ms) => {
    const t = token;
    const id = setTimeout(() => { timers.delete(id); if (t === token) fn(); }, ms);
    timers.add(id);
    return id;
  };

  // ----- timer: pauses while the app is hidden or the quit dialog is open -----
  let acc = 0, runAt = 0, running = false, ready = false, lastSec = 0, hiddenPause = false, dialogPause = false, tickInt = 0;
  const elapsed = () => acc + (running ? performance.now() - runAt : 0);
  const run = () => {
    if (running || finished || !ready || hiddenPause || dialogPause) return;
    running = true;
    runAt = performance.now();
    timerChip.classList.remove('paused');
  };
  const halt = () => {
    if (!running) return;
    acc += performance.now() - runAt;
    running = false;
    timerChip.classList.add('paused');
  };
  const onVisibility = () => {
    hiddenPause = document.visibilityState === 'hidden';
    if (hiddenPause) halt(); else run();
  };

  const timeText = h('span', { class: 'time-text' }, '0:00');
  const timerChip = h('div', { class: 'timer-chip', title: 'Time' }, ico('timer'), timeText);
  function tick() {
    const e = elapsed();
    timeText.textContent = fmtTime(e);
    const sec = Math.floor(e / 1000);
    if (running && sec > lastSec) {
      lastSec = sec;
      if (store.settings.tick) sound.softTick();
    }
  }

  const tickBtn = iconBtn('tick-on', 'Clock tick sound', () => {
    store.save({ tick: !store.settings.tick });
    paintTick();
  }, 'tick-toggle');
  const paintTick = () => {
    tickBtn.replaceChildren(ico(store.settings.tick ? 'tick-on' : 'tick-off'));
    tickBtn.classList.toggle('off', !store.settings.tick);
  };
  paintTick();

  const tools = h('div', { class: 'tools' });
  const previewSlot = h('div', { class: 'preview-slot' });
  const bar = h('header', { class: 'topbar game-bar puzzle-bar' },
    iconBtn('arrow-left', 'Back', () => router.back(), 'back-btn'),
    h('div', { class: 'turn-chips' },
      h('div', { class: 'chip solo', style: `--pc:${player.color}`, title: player.name }, avatarEl(player, 32), h('span', { class: 'chip-name' }, player.name)),
      timerChip),
    previewSlot, tools, tickBtn);
  const stage = h('div', { class: 'puzzle-stage' });
  const layer = h('div', { class: 'game-layer' });
  const el = h('section', { class: 'screen game-screen puzzle-screen' }, bar, stage, layer);
  const ro = new ResizeObserver(() => resizers.forEach((f) => f()));

  function showPreview(url) {
    const dlg = openDialog(h('div', { class: 'preview-big' }, h('img', { src: url, alt: '' }), btn('check', 'OK', () => dlg.close(), 'btn-primary')));
  }

  const ctx = {
    def: d, player, stage,
    get cfg() { return cfg; },
    get level() { return cfg.level; },
    get finished() { return finished; },
    get moves() { return moves; },
    later,
    onResize(fn) { resizers.add(fn); },
    tool(icon, label, fn) { const b = iconBtn(icon, label, fn, 'tool-btn'); tools.append(b); return b; },
    move(n = 1) { if (!finished) { started = true; moves += n; } },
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
    game?.destroy?.();
    game = null;
    resizers.clear();
    fill(layer); fill(tools); fill(previewSlot); fill(stage);
    cfg = getCfg(d);
    moves = 0; finished = false; started = false;
    acc = 0; running = false; ready = false; lastSec = 0;
    timeText.textContent = '0:00';
    const g = await d.start(ctx);
    if (my !== token) { g?.destroy?.(); return; }
    game = g;
    ready = true;
    run();
    resizers.forEach((f) => f());
  }

  function nextLevel() {
    const patch = d.next ? d.next(cfg) : (() => { const l = harder(cfg.level); return { level: l, ...(d.onLevel?.(l) || {}) }; })();
    setCfg(d, patch);
    newGame();
  }

  async function win() {
    if (finished) return;
    halt();
    finished = true;
    const time = Math.round(acc);
    timeText.textContent = fmtTime(time);
    const date = Date.now();
    const variant = String(d.variant?.(cfg) ?? '');
    const same = (r) => r.game === def.id && r.playerId === player.id && (r.mode || null) === (d.mode || null)
      && r.level === cfg.level && String(r.variant ?? '') === variant && r.time;
    const prev = (await store.allResults()).filter(same);
    const prevBest = prev.length ? Math.min(...prev.map((r) => r.time)) : null;
    const isBest = prevBest == null || time < prevBest;
    await store.addResults([{
      playerId: player.id, name: player.name, date, game: def.id, mode: d.mode, level: cfg.level, variant,
      score: moves, moves, won: true, time, players: 1, newBest: isBest,
    }]);
    sound.win();
    // 1) the time, big, in the middle of the screen
    const pop = h('div', { class: 'time-pop' }, h('div', { class: 'tp-inner' }, ico('timer'), h('span', { class: 'tp-time' }, fmtTime(time)),
      isBest ? h('span', { class: 'badge-best' }, ico('star'), 'New Best!') : null));
    layer.append(pop);
    later(() => pop.classList.add('out'), 1900);
    // 2) then the result screen
    later(() => { pop.remove(); showResult(time, isBest, prevBest); }, 2400);
  }

  function showResult(time, isBest, prevBest) {
    layer.append(h('div', { class: 'win' }, confetti(), h('div', { class: 'win-card' },
      h('div', { class: 'win-av' }, avatarEl(player, 72), h('div', { class: 'win-name' }, player.name)),
      h('h2', { class: 'win-title' }, 'Completed!'),
      h('div', { class: 'win-bigtime' }, ico('timer'), fmtTime(time)),
      isBest ? h('div', { class: 'badge-best lg' }, ico('star'), 'New Best!')
        : prevBest != null ? h('div', { class: 'muted' }, `Best: ${fmtTime(prevBest)}`) : null,
      h('div', { class: 'win-meta' },
        d.mode ? h('span', { class: 'pill' }, ico(d.modeIcon), d.modeLabel) : null,
        h('span', { class: 'pill' }, ico(LEVELS[cfg.level].icon), LEVELS[cfg.level].label)),
      h('div', { class: 'win-actions' },
        h('div', { class: 'row' },
          btn('refresh', 'Play again', () => newGame(), 'btn-primary btn-lg'),
          btn('next', 'Next level', () => nextLevel(), 'btn-secondary btn-lg')),
        h('div', { class: 'row' },
          btn('trophy', 'History', () => router.go('history', { gameId: def.id }), 'btn-secondary'),
          btn('arrow-left', 'Menu', () => router.back(), 'btn-secondary'),
          btn('home', 'Home', () => router.home(), 'btn-secondary'))))));
  }

  return {
    el,
    onShow() {
      ro.observe(stage);
      document.addEventListener('visibilitychange', onVisibility);
      clearInterval(tickInt);
      tickInt = setInterval(tick, 200);
      if (!shown) { shown = true; newGame(); } else run();
    },
    onHide() { halt(); clearInterval(tickInt); },
    async onBack() {
      if (finished || !started) return true;
      dialogPause = true;
      halt();
      const quit = await confirmDialog({ icon: 'logout', title: 'Quit game?', yes: 'Quit', yesIcon: 'logout', no: 'Keep playing', noIcon: 'play', danger: true });
      dialogPause = false;
      if (!quit) run();
      return quit;
    },
    onLeave() {
      token++;
      timers.forEach(clearTimeout);
      clearInterval(tickInt);
      document.removeEventListener('visibilitychange', onVisibility);
      game?.destroy?.();
      ro.disconnect();
    },
  };
}

export function registerPuzzle(router, def) {
  router.register(`${def.id}-menu`, () => puzzleMenu(def));
  router.register(`${def.id}-play`, () => puzzlePlay(def));
}
