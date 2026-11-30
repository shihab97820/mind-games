// Shared frame for the timed games (Puzzle, Color Path, One Stroke):
// start screen (mode toggle, History, players, level, settings), play screen (running timer that
// pauses when the app is hidden or "Quit game?" is open, soft tick sound), completion / game-over
// screens, and saving each result to the game's History.
//
// A game is a plain object ("def"). With modes, each mode object supplies the same fields:
//   { id, name, icon, colors:[c1,c2], legacyIds?, modes?: { <id>: { label, icon, ...fields } },
//     how: [[icon, text], …]       short "how to play" chips
//     levels: ['easy',…] | []      level choices shown on the start screen (default all three; [] = none)
//     multi(cfg) -> {min,max}|null  choose several players (e.g. One Stroke Versus)
//     defaults, settings({cfg,set}), onLevel(level), variant(cfg), next(cfg),
//     record: { kind: 'time'|'stage'|'score', key(r), label(r) }   how History ranks results
//     start(ctx) -> {destroy?}      builds the game into ctx.stage }
import { router } from '../../core/router.js';
import { h, fill, btn, ico, iconBtn, avatarEl, topbar, confirmDialog, openDialog, segToggle, choice, switchRow, panel, toast } from '../../core/ui.js';
import { store, GUEST } from '../../core/store.js';
import { sound } from '../../core/sound.js';
import { openPlayerEditor, playerTile, whoIsPlayingTitle } from '../../screens/players.js';

export const LEVELS = {
  easy: { icon: 'level-1', label: 'Easy' },
  medium: { icon: 'level-2', label: 'Medium' },
  hard: { icon: 'level-3', label: 'Hard' },
};
export const LEVEL_ORDER = ['easy', 'medium', 'hard'];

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

/** Number input with − / + that keeps the value between min and max. */
export function numberInput({ value, min, max, onChange, label }) {
  const clamp = (v) => Math.max(min, Math.min(max, Math.round(Number(v) || min)));
  const input = h('input', { type: 'number', class: 'num-input', min: String(min), max: String(max), value: String(value), inputmode: 'numeric', 'aria-label': label });
  const commit = () => { const v = clamp(input.value); input.value = String(v); if (v !== value) onChange(v); };
  input.addEventListener('change', commit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
  return h('div', { class: 'num-field' },
    iconBtn('minus', 'Less', () => { input.value = String(clamp(Number(input.value) - 1)); commit(); }),
    input,
    iconBtn('plus', 'More', () => { input.value = String(clamp(Number(input.value) + 1)); commit(); }),
    h('span', { class: 'num-range' }, `${min}–${max}`));
}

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
export function resolve(def, mode = getMode(def)) {
  const base = { levels: LEVEL_ORDER, ...def };
  if (!def.modes) return { ...base, key: def.id, mode: null };
  const md = def.modes[mode];
  return { ...base, ...md, id: def.id, name: def.name, icon: def.icon, colors: def.colors, modeIcon: md.icon, modeLabel: md.label, key: `${def.id}:${mode}`, mode };
}
export function getCfg(d) {
  const cfg = { level: d.levels[0] || 'none', ...(d.defaults || {}), ...(games()[d.key] || {}) };
  if (d.levels.length && !d.levels.includes(cfg.level)) cfg.level = d.levels[0];
  if (!d.levels.length) cfg.level = 'none';
  return cfg;
}
export function setCfg(d, patch) {
  const all = { ...games() };
  all[d.key] = { ...(all[d.key] || {}), ...patch };
  store.save({ games: all });
}

async function choosePlayers(d, cfg) {
  const players = await store.players();
  const all = [...players, GUEST];
  if (d.multi?.(cfg)) {
    const ids = (store.settings.versusPlayers || []).filter((id) => all.some((p) => p.id === id));
    return ids.map((id) => all.find((p) => p.id === id));
  }
  const id = store.settings.puzzlePlayer || 'guest';
  return [all.find((p) => p.id === id) || GUEST];
}

// ---------- start screen ----------
export function puzzleMenu(def) {
  const el = h('section', { class: 'screen menu-screen puzzle-menu', style: `--c1:${def.colors[0]};--c2:${def.colors[1]}` });

  async function render() {
    const d = resolve(def);
    const players = await store.players();
    const cfg = getCfg(d);
    const multi = d.multi?.(cfg);
    const chosen = (await choosePlayers(d, cfg)).map((p) => p.id);
    const s = store.settings;

    const pick = (id) => {
      if (multi) {
        const sel = chosen.filter((x) => x !== id);
        if (sel.length === chosen.length) {
          if (sel.length >= multi.max) { toast('users', `Up to ${multi.max} players`); return; }
          sel.push(id);
        }
        store.save({ versusPlayers: sel });
      } else {
        store.save({ puzzlePlayer: id });
      }
      render();
    };
    const tile = (p) => {
      const i = chosen.indexOf(p.id);
      return playerTile(p, { on: i >= 0, badge: multi ? String(i + 1) : 'check', onSelect: () => pick(p.id), onChange: render });
    };
    const enough = !multi || chosen.length >= multi.min;
    const extra = d.settings ? await d.settings({ cfg, set: (patch) => { setCfg(d, patch); render(); } }) : null;

    fill(el,
      topbar(h('span', { class: 'tb-title' }, h('span', { class: 'tb-badge' }, ico(def.icon)), def.name), {
        right: [
          def.modes ? segToggle(Object.entries(def.modes).map(([id, m]) => ({ id, icon: m.icon, label: m.label })), d.mode,
            (m) => { setMode(def, m); render(); }, 'Mode') : null,
          iconBtn('trophy', 'History', () => router.go('history', { gameId: def.id })),
        ],
      }),
      h('div', { class: 'content' },
        h('div', { class: 'how' }, d.how.map(([i, t]) => h('span', { class: 'how-chip' }, ico(i), t))),
        whoIsPlayingTitle(multi ? `Who is playing? (${multi.min}–${multi.max})` : 'Who is playing?'),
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
        d.levels.length > 1 ? panel('level-2', 'Level', h('div', { class: `choice-grid ${d.levels.length === 2 ? 'two' : 'three'}` }, d.levels.map((id) => choice({
          icon: LEVELS[id].icon, label: LEVELS[id].label, on: cfg.level === id,
          onClick: () => { setCfg(d, { level: id, ...(d.onLevel?.(id) || {}) }); render(); },
        })))) : null,
        extra,
        h('div', { class: 'panel switches' },
          switchRow(s.tick ? 'tick-on' : 'tick-off', 'Clock tick sound', s.tick, (v) => { store.save({ tick: v }); render(); }),
          switchRow(s.sound ? 'volume' : 'volume-x', 'Sound', s.sound, (v) => { store.save({ sound: v }); render(); })),
        !enough ? h('p', { class: 'hint' }, ico('users'), `Choose at least ${multi.min} players`) : null,
        h('div', { class: 'play-row' }, btn('play', 'Play', () => {
          if (!enough) { toast('users', `Choose at least ${multi.min} players`); return; }
          router.go(`${def.id}-play`);
        }, 'btn-primary btn-play' + (enough ? '' : ' disabled')))),
    );
  }

  return { el, onShow: render };
}

// ---------- confetti ----------
const CONFETTI = ['#f97316', '#facc15', '#22c55e', '#06b6d4', '#a78bfa', '#ec4899'];
export function confetti() {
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
  const d = resolve(def);
  let cfg = getCfg(d);
  const players = await choosePlayers(d, cfg);
  if (!players.length) players.push(GUEST);
  const player = players[0];
  let game = null, token = 0, moves = 0, finished = false, started = false, shown = false, active = 0;
  const timers = new Set();
  const resizers = new Set();
  const later = (fn, ms) => {
    const t = token;
    const id = setTimeout(() => { timers.delete(id); if (t === token) fn(); }, ms);
    timers.add(id);
    return id;
  };

  // ----- clock: pauses while the app is hidden or the quit dialog is open -----
  let acc = 0, runAt = 0, running = false, ready = false, lastStep = 0, urgent = false, hiddenPause = false, dialogPause = false, gamePause = false, tickInt = 0;
  const elapsed = () => acc + (running ? performance.now() - runAt : 0);
  const run = () => {
    if (running || finished || !ready || hiddenPause || dialogPause || gamePause) return;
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
  const infoChip = h('div', { class: 'stat-chip info-chip', hidden: true });
  const tickListeners = new Set();
  function tick() {
    const e = elapsed();
    timeText.textContent = fmtTime(e);
    const step = urgent ? 500 : 1000;
    const idx = Math.floor(e / step);
    if (running && idx > lastStep) {
      lastStep = idx;
      if (store.settings.tick) (urgent ? sound.urgentTick() : sound.softTick());
    }
    tickListeners.forEach((f) => f(e));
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

  const chipsBox = h('div', { class: 'turn-chips' });
  // Top player bar: the current player's chip glows; `switched` plays a quick highlight when the turn changes.
  const paintChips = (switched = false) => fill(chipsBox,
    players.map((p, i) => h('div', { class: 'chip' + (i === active ? ' active' : '') + (switched && i === active ? ' turn-in' : '') + (players.length === 1 ? ' solo' : ''), style: `--pc:${p.color}`, title: p.name },
      avatarEl(p, 32), h('span', { class: 'chip-name' }, p.name))),
    infoChip, timerChip);
  paintChips();

  const tools = h('div', { class: 'tools' });
  const previewSlot = h('div', { class: 'preview-slot' });
  const bar = h('header', { class: 'topbar game-bar puzzle-bar' },
    iconBtn('arrow-left', 'Back', () => router.back(), 'back-btn'), chipsBox, previewSlot, tools, tickBtn);
  const stage = h('div', { class: 'puzzle-stage' });
  const layer = h('div', { class: 'game-layer' });
  const el = h('section', { class: 'screen game-screen puzzle-screen', style: `--c1:${def.colors[0]};--c2:${def.colors[1]}` }, bar, stage, layer);
  const ro = new ResizeObserver(() => resizers.forEach((f) => f()));

  function showPreview(url) {
    const dlg = openDialog(h('div', { class: 'preview-big' }, h('img', { src: url, alt: '' }), btn('check', 'OK', () => dlg.close(), 'btn-primary')));
  }

  const ctx = {
    def: d, player, players, stage, layer,
    get cfg() { return cfg; },
    get level() { return cfg.level; },
    get finished() { return finished; },
    get moves() { return moves; },
    get running() { return running; },
    elapsed,
    later,
    onResize(fn) { resizers.add(fn); },
    onTick(fn) { tickListeners.add(fn); },
    tool(icon, label, fn) { const b = iconBtn(icon, label, fn, 'tool-btn'); tools.append(b); return b; },
    move(n = 1) { if (!finished) { started = true; moves += n; } },
    setActive(i, switched = false) {
      if (i === active) return; // already highlighted (keeps a running highlight animation)
      active = i;
      paintChips(switched);
    },
    info(text) { infoChip.hidden = !text; infoChip.textContent = text || ''; },
    setUrgent(v) { urgent = !!v; lastStep = Math.floor(elapsed() / (urgent ? 500 : 1000)); timerChip.classList.toggle('urgent', urgent); },
    penalty(ms) { acc += ms; toast('timer', `+${Math.round(ms / 1000)} seconds`); tick(); },
    pause: () => { gamePause = true; halt(); },
    resume: () => { gamePause = false; run(); },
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
    win: (extra) => win(extra),
    end: (summary) => end(summary),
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
    tickListeners.clear();
    fill(layer); fill(tools); fill(previewSlot); fill(stage);
    cfg = getCfg(d);
    moves = 0; finished = false; started = false; active = 0;
    acc = 0; running = false; ready = false; lastStep = 0; urgent = false; gamePause = false;
    timerChip.classList.remove('urgent');
    ctx.info('');
    paintChips();
    timeText.textContent = '0:00';
    const g = await d.start(ctx);
    if (my !== token) { g?.destroy?.(); return; }
    game = g;
    ready = true;
    run();
    resizers.forEach((f) => f());
  }

  function nextLevel() {
    const patch = d.next ? d.next(cfg, player) : (() => {
      const i = d.levels.indexOf(cfg.level);
      const l = d.levels[Math.min(i + 1, d.levels.length - 1)];
      return { level: l, ...(d.onLevel?.(l) || {}) };
    })();
    setCfg(d, patch);
    newGame();
  }

  const levelPill = () => (LEVELS[cfg.level] ? h('span', { class: 'pill' }, ico(LEVELS[cfg.level].icon), LEVELS[cfg.level].label) : null);

  /** One puzzle solved by one player: big time, then the result card. */
  async function win(extra = {}) {
    if (finished) return;
    halt();
    finished = true;
    const time = Math.round(acc);
    timeText.textContent = fmtTime(time);
    const date = Date.now();
    const variant = String(extra.variant ?? d.variant?.(cfg) ?? '');
    const same = (r) => r.game === def.id && r.playerId === player.id && (r.mode || null) === (d.mode || null)
      && (!d.levels.length || r.level === cfg.level) && String(r.variant ?? '') === variant && r.time;
    const prev = (await store.allResults()).filter(same);
    const prevBest = prev.length ? Math.min(...prev.map((r) => r.time)) : null;
    const isBest = prevBest == null || time < prevBest;
    await store.addResults([{
      playerId: player.id, name: player.name, date, game: def.id, mode: d.mode, level: cfg.level, variant,
      score: moves, moves, won: true, time, players: 1, newBest: isBest, ...extra.row,
    }]);
    sound.win();
    const pop = h('div', { class: 'time-pop' }, h('div', { class: 'tp-inner' }, ico('timer'), h('span', { class: 'tp-time' }, fmtTime(time)),
      isBest ? h('span', { class: 'badge-best' }, ico('star'), 'New Best!') : null));
    layer.append(pop);
    later(() => pop.classList.add('out'), 1900);
    later(() => {
      pop.remove();
      layer.append(h('div', { class: 'win' }, confetti(), h('div', { class: 'win-card' },
        h('div', { class: 'win-av' }, avatarEl(player, 72), h('div', { class: 'win-name' }, player.name)),
        h('h2', { class: 'win-title' }, extra.title || 'Completed!'),
        h('div', { class: 'win-bigtime' }, ico('timer'), fmtTime(time)),
        isBest ? h('div', { class: 'badge-best lg' }, ico('star'), 'New Best!')
          : prevBest != null ? h('div', { class: 'muted' }, `Best: ${fmtTime(prevBest)}`) : null,
        h('div', { class: 'win-meta' },
          d.mode ? h('span', { class: 'pill' }, ico(d.modeIcon), d.modeLabel) : null,
          levelPill(),
          extra.pills || null),
        actions(true))));
    }, 2400);
  }

  /**
   * End of a multi-round game (One Stroke): saves one row per player and shows a summary.
   * summary = { title, icon, winner?, results: [{ player, row, text }], stats: [[icon, text]] }
   */
  async function end(summary) {
    if (finished) return;
    halt();
    finished = true;
    const date = Date.now();
    await store.addResults(summary.results.map(({ player: p, row }) => ({
      playerId: p.id, name: p.name, date, game: def.id, mode: d.mode, level: cfg.level, players: players.length, ...row,
    })));
    if (summary.winner) sound.win(); else sound.wrong();
    const w = summary.winner;
    layer.append(h('div', { class: 'win' }, w ? confetti() : null, h('div', { class: 'win-card' },
      h('div', { class: 'win-trophy' + (w ? ' bounce' : ' muted-trophy') }, ico(summary.icon || (w ? 'trophy' : 'flag'))),
      w ? h('div', { class: 'win-av' }, h('span', { class: 'crown' }, ico('crown')), avatarEl(w, 72), h('div', { class: 'win-name' }, w.name)) : null,
      h('h2', { class: 'win-title' }, summary.title),
      summary.stats ? h('div', { class: 'win-meta' }, summary.stats.map(([i, t]) => h('span', { class: 'pill lg' }, ico(i), t))) : null,
      summary.results.length > 1 ? h('ol', { class: 'win-scores' }, summary.results.map((r) => h('li', {},
        avatarEl(r.player, 36), h('span', { class: 'nm' }, r.player.name), h('b', {}, r.text)))) : null,
      h('div', { class: 'win-meta' }, d.mode ? h('span', { class: 'pill' }, ico(d.modeIcon), d.modeLabel) : null, levelPill()),
      actions(false))));
  }

  const actions = (withNext) => h('div', { class: 'win-actions' },
    h('div', { class: 'row' },
      btn('refresh', 'Play again', () => newGame(), 'btn-primary btn-lg'),
      withNext && d.next !== false ? btn('next', 'Next level', () => nextLevel(), 'btn-secondary btn-lg') : null),
    h('div', { class: 'row' },
      btn('trophy', 'History', () => router.go('history', { gameId: def.id }), 'btn-secondary'),
      btn('arrow-left', 'Menu', () => router.back(), 'btn-secondary'),
      btn('home', 'Home', () => router.home(), 'btn-secondary')));

  return {
    el,
    onShow() {
      ro.observe(stage);
      document.addEventListener('visibilitychange', onVisibility);
      clearInterval(tickInt);
      tickInt = setInterval(tick, 100);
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
