// Memory Cards (Sequence): number cards are shuffled every game; flip them in order 1, 2, 3…
// A wrong card closes all cards again (same positions) and passes the turn to the next player.
import { router } from '../../core/router.js';
import { h, fill, btn, ico, iconBtn, avatarEl, confirmDialog, soundToggle } from '../../core/ui.js';
import { store } from '../../core/store.js';
import { sound } from '../../core/sound.js';
import { memorySettings, shuffle } from './themes.js';
import { MEMORY_COLORS } from './menu.js';
import { confetti, fmtTime } from '../common/shell.js';

export { fmtTime };

const WRONG_SHOW = 900; // how long the wrong card stays visible before the wave

export async function memoryGame({ players }) {
  const m = memorySettings();
  const theme = m.theme;
  const total = m.cards;
  const ps = players.map((p) => ({ ...p, best: 0, mistakes: 0 }));
  const cur = () => ps[turn];

  let cards = [], turn = 0, lock = true, finished = false, next = 1, started = false;
  let token = 0, startAt = 0, elapsed = 0, timerInt = 0;
  const timers = new Set();
  const later = (fn, ms) => {
    const t = token;
    const id = setTimeout(() => { timers.delete(id); if (t === token) fn(); }, ms);
    timers.add(id);
  };
  const stopAll = () => { timers.forEach(clearTimeout); timers.clear(); clearInterval(timerInt); };

  // ---------- DOM ----------
  const chips = h('div', { class: 'turn-chips' });
  const timeText = h('span', {}, '0:00');
  const timerChip = h('div', { class: 'stat-chip', hidden: !m.timer, title: 'Time' }, ico('timer'), timeText);
  const finishBtn = ps.length > 1 ? iconBtn('flag', 'Finish game', finishNow) : null;
  const bar = h('header', { class: 'topbar game-bar' },
    iconBtn('arrow-left', 'Back', () => router.back(), 'back-btn'), chips, timerChip, finishBtn, soundToggle());
  const progFill = h('div', { class: 'prog-fill' });
  const progText = h('span', { class: 'prog-text' }, `0 / ${total}`);
  const progress = h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total) },
    h('div', { class: 'prog-track' }, progFill), progText);
  const board = h('div', { class: 'board' });
  const boardWrap = h('div', { class: 'board-wrap' }, board);
  const layer = h('div', { class: 'game-layer' });
  const el = h('section', { class: 'screen game-screen memory-screen', style: `--c1:${MEMORY_COLORS[0]};--c2:${MEMORY_COLORS[1]}` }, bar, progress, boardWrap, layer);

  function setProgress(n) {
    progFill.style.width = `${(n / total) * 100}%`;
    progText.textContent = `${n} / ${total}`;
    progress.setAttribute('aria-valuenow', String(n));
  }

  // ---------- layout: biggest cards that fit the screen ----------
  function layout() {
    const n = cards.length;
    const cs = getComputedStyle(boardWrap);
    const W = boardWrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const H = boardWrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (!n || W <= 0 || H <= 0) return;
    const gap = Math.max(4, Math.min(12, Math.min(W, H) * 0.016));
    let best = { w: 0, cols: 1 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const w = Math.min((W - gap * (cols - 1)) / cols, ((H - gap * (rows - 1)) / rows) * 0.75);
      if (w > best.w) best = { w, cols };
    }
    board.style.setProperty('--cols', best.cols);
    board.style.setProperty('--cw', Math.floor(best.w) + 'px');
    board.style.setProperty('--gap', gap.toFixed(1) + 'px');
  }
  const ro = new ResizeObserver(() => layout());

  // ---------- cards ----------
  function makeCard(d) {
    const c = { ...d, open: false };
    c.face = h('div', { class: 'card-face', html: d.html });
    c.el = h('button', { type: 'button', class: 'card', 'aria-label': 'Card', onclick: () => onCard(c) },
      h('div', { class: 'card-inner' }, h('div', { class: 'card-back' }, h('span', { class: 'cb-emblem' }, ico('g-memory'))), c.face));
    return c;
  }
  const setOpen = (c, v) => { c.open = v; c.el.classList.toggle('open', v); };

  /** Top player bar. The current player's chip glows; `switched` plays a quick highlight on it. */
  function renderChips(bump = false, switched = false) {
    // Same player still playing: just update the scores in place (keeps any highlight animation running).
    if (!switched && chips.children.length === ps.length && chips.querySelector('.chip.active') === chips.children[turn]) {
      ps.forEach((p, i) => {
        const chip = chips.children[i];
        chip.querySelector('.chip-score').lastChild.textContent = String(p.best);
        if (bump && i === turn) { chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump'); }
      });
      return;
    }
    fill(chips, ps.map((p, i) => h('div', {
      class: 'chip' + (i === turn ? ' active' : '') + (bump && i === turn ? ' bump' : '') + (switched && i === turn ? ' turn-in' : ''),
      style: `--pc:${p.color}`,
      title: p.name,
    }, avatarEl(p, 32), ps.length <= 3 ? h('span', { class: 'chip-name' }, p.name) : null,
    h('span', { class: 'chip-score' }, ico('star'), String(p.best)))));
    boardWrap.style.setProperty('--pc', cur().color);
    const active = chips.querySelector('.chip.active');
    if (switched && active && chips.scrollWidth > chips.clientWidth) {
      chips.scrollTo({ left: active.offsetLeft - chips.clientWidth / 2 + active.clientWidth / 2, behavior: 'smooth' });
    }
  }

  const tickTime = () => {
    if (startAt && !finished) elapsed = performance.now() - startAt;
    timeText.textContent = fmtTime(elapsed);
  };

  // ---------- game flow ----------
  async function newGame() {
    token++;
    const my = token;
    stopAll();
    fill(layer);
    ps.forEach((p) => { p.best = 0; p.mistakes = 0; });
    turn = 0; lock = true; finished = false; next = 1; startAt = 0; elapsed = 0; started = false;
    timeText.textContent = '0:00';
    setProgress(0);
    cards = shuffle(theme.seqDeck(total)).map(makeCard);
    fill(board, cards.map((c) => c.el));
    renderChips();
    layout();
    if (m.peek) await preview();
    if (my !== token) return;
    begin();
  }

  function begin() {
    lock = false;
    startAt = performance.now();
    timerInt = setInterval(tickTime, 250);
  }

  /** Show all cards for the chosen number of seconds with a countdown, then flip them face down. */
  function preview() {
    return new Promise((resolve) => {
      const num = h('span', { class: 'cd-num' }, String(m.peekSecs));
      const cd = h('div', { class: 'countdown' }, ico('eye'), num);
      layer.append(cd);
      later(() => { cards.forEach((c) => setOpen(c, true)); sound.flip(); }, 150);
      let left = m.peekSecs;
      const step = () => {
        if (left === 0) {
          cd.remove();
          wave(cards, () => later(resolve, 300));
          return;
        }
        num.textContent = String(left);
        cd.classList.remove('beat'); void cd.offsetWidth; cd.classList.add('beat');
        sound.tick();
        left--;
        later(step, 1000);
      };
      later(step, 350);
    });
  }

  /** Flip the given open cards face down one after another, in board order. */
  function wave(list, done) {
    const open = list.filter((c) => c.open);
    const gap = Math.max(25, Math.min(70, 900 / Math.max(1, open.length)));
    open.forEach((c, i) => later(() => {
      setOpen(c, false);
      c.el.classList.remove('good', 'bad', 'shake');
      if (i % 2 === 0) sound.flip();
    }, i * gap));
    later(done, open.length * gap + 450);
  }

  /** Next player: no popup — only the top-bar highlight moves, and they can play straight away. */
  function nextTurn() {
    if (ps.length > 1) {
      turn = (turn + 1) % ps.length;
      renderChips(false, true);
      sound.turn();
    }
    lock = false;
  }

  function onCard(c) {
    if (lock || finished || c.open) return;
    started = true;
    setOpen(c, true);
    if (c.key === next) {
      c.el.classList.add('good');
      sound.chime(next);
      const p = cur();
      p.best = Math.max(p.best, next);
      setProgress(next);
      next++;
      renderChips(true);
      if (next > total) { lock = true; later(() => endGame(p), 700); }
    } else {
      lock = true;
      c.el.classList.add('bad');
      cur().mistakes++;
      later(() => { sound.wrong(); c.el.classList.add('shake'); }, 250);
      later(() => wave(cards, () => {
        next = 1;
        setProgress(0);
        nextTurn();
      }), WRONG_SHOW);
    }
  }

  async function finishNow() {
    if (finished || !started) return;
    const ok = await confirmDialog({ icon: 'flag', title: 'Finish the game now?', yes: 'Finish', yesIcon: 'flag', no: 'Keep playing', noIcon: 'play' });
    if (ok && !finished) endGame(null);
  }

  async function endGame(finisher) {
    if (finished) return;
    finished = true;
    lock = true;
    clearInterval(timerInt);
    tickTime();
    let winners;
    if (finisher) winners = [finisher];
    else {
      const max = Math.max(...ps.map((p) => p.best));
      winners = max > 0 ? ps.filter((p) => p.best === max) : [];
    }
    const date = Date.now();
    const time = finisher ? Math.round(elapsed) : null;
    // "New Best!" only against the winner's own earlier games with the same number of cards
    let isBest = false, prevBest = null;
    if (finisher) {
      const prev = (await store.allResults()).filter((r) => r.game === 'memory' && r.playerId === finisher.id && r.cards === total && r.won && r.time);
      prevBest = prev.length ? Math.min(...prev.map((r) => r.time)) : null;
      isBest = prevBest == null || time < prevBest;
    }
    await store.addResults(ps.filter((p) => !p.guest).map((p) => ({
      playerId: p.id, name: p.name, date, game: 'memory', mode: 'sequence', theme: theme.id, cards: total,
      score: p.best, won: winners.includes(p), players: ps.length, mistakes: p.mistakes, time,
      newBest: isBest && p === finisher,
    })));
    showWin(winners, isBest, prevBest);
  }

  function showWin(winners, isBest, prevBest) {
    sound.win();
    const multi = ps.length > 1;
    const draw = winners.length > 1;
    const shown = winners.length ? winners : ps;
    const sorted = [...ps].sort((a, b) => b.best - a.best);
    const title = !winners.length ? 'Good try!' : draw ? 'Draw!' : multi ? 'Winner!' : 'Well done!';
    layer.append(h('div', { class: 'win' }, winners.length ? confetti() : null, h('div', { class: 'win-card' },
      h('div', { class: 'win-trophy bounce' }, ico(draw ? 'users' : 'trophy')),
      h('div', { class: 'win-avatars' }, shown.map((p) => h('div', { class: 'win-av' },
        winners.length ? h('span', { class: 'crown' }, ico('crown')) : null, avatarEl(p, 76), h('div', { class: 'win-name' }, p.name)))),
      h('h2', { class: 'win-title' }, title),
      multi
        ? h('ol', { class: 'win-scores' }, sorted.map((p) => h('li', {}, avatarEl(p, 36), h('span', { class: 'nm' }, p.name), h('b', { class: 'score' }, ico('star'), `${p.best} / ${total}`))))
        : h('div', { class: 'win-stats' },
          h('span', { class: 'stat-chip big', title: 'Reached' }, ico('star'), `${ps[0].best} / ${total}`),
          h('span', { class: 'stat-chip big', title: 'Mistakes' }, ico('x-circle'), String(ps[0].mistakes))),
      m.timer && winners.length === 1 && elapsed ? h('div', { class: 'win-time' },
        ico('timer'), fmtTime(elapsed),
        isBest ? h('span', { class: 'badge-best' }, ico('star'), 'New Best!') : prevBest ? h('span', { class: 'muted' }, ` · Best ${fmtTime(prevBest)}`) : null) : null,
      h('div', { class: 'win-meta' }, h('span', { class: 'pill' }, ico('cards'), `${total} cards`)),
      h('div', { class: 'win-actions' },
        btn('refresh', 'Play again', () => newGame(), 'btn-primary btn-lg'),
        h('div', { class: 'row' },
          btn('trophy', 'History', () => router.go('history', { gameId: 'memory' }), 'btn-secondary'),
          btn('arrow-left', 'Menu', () => router.back(), 'btn-secondary'),
          btn('home', 'Home', () => router.home(), 'btn-secondary'))))));
  }

  let shown = false;
  return {
    el,
    onShow() {
      ro.observe(boardWrap);
      if (!shown) { shown = true; newGame(); }
    },
    async onBack() {
      if (finished) return true;
      return confirmDialog({ icon: 'logout', title: 'Quit game?', yes: 'Quit', yesIcon: 'logout', no: 'Keep playing', noIcon: 'play', danger: true });
    },
    onLeave() { token++; stopAll(); ro.disconnect(); },
  };
}
