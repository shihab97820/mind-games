// The memory game board: Pair mode and Sequence mode.
import { router } from '../../core/router.js';
import { h, btn, iconBtn, avatarEl, confirmDialog, soundToggle } from '../../core/ui.js';
import { store } from '../../core/store.js';
import { sound } from '../../core/sound.js';
import { currentTheme, LEVELS, plannedCards, shuffle } from './themes.js';

export const fmtTime = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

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

export async function memoryGame({ players }) {
  const s = store.settings;
  const mode = s.mode;
  const theme = currentTheme();
  const lvl = LEVELS[s.level] || LEVELS.easy;
  const { total } = await plannedCards();
  const ps = players.map((p) => ({ ...p, score: 0, best: 0, mistakes: 0 }));
  const scoreOf = (p) => (mode === 'pair' ? p.score : p.best);
  const cur = () => ps[turn];

  let cards = [], turn = 0, first = null, lock = true, finished = false, next = 1;
  let token = 0, startAt = 0, elapsed = 0, timerInt = 0, started = false;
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
  const timerChip = h('div', { class: 'stat-chip', hidden: !s.timer, title: 'Time' }, '⏱️', timeText);
  const nextText = h('span', {}, '1');
  const nextChip = h('div', { class: 'stat-chip next-chip', hidden: mode !== 'sequence', title: 'Next number' }, '👉', nextText);
  const finishBtn = mode === 'sequence' && ps.length > 1 ? iconBtn('🏁', 'Finish game', finishNow) : null;
  const bar = h('header', { class: 'topbar game-bar' },
    iconBtn('⬅️', 'Back', () => router.back(), 'back-btn'), chips, nextChip, timerChip, finishBtn, soundToggle());
  const board = h('div', { class: 'board' });
  const boardWrap = h('div', { class: 'board-wrap' }, board);
  const layer = h('div', { class: 'game-layer' });
  const el = h('section', { class: 'screen game-screen' }, bar, boardWrap, layer);

  // ---------- layout: biggest cards that fit the screen ----------
  function layout() {
    const n = cards.length;
    const cs = getComputedStyle(boardWrap);
    const W = boardWrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const H = boardWrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (!n || W <= 0 || H <= 0) return;
    const gap = Math.max(5, Math.min(14, Math.min(W, H) * 0.018));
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
    const c = { ...d, open: false, matched: false };
    c.face = h('div', { class: 'card-face' + (d.isSound ? ' sound-face' : ''), html: d.html });
    c.el = h('button', { type: 'button', class: 'card', 'aria-label': 'Card', onclick: () => onCard(c) },
      h('div', { class: 'card-inner' }, h('div', { class: 'card-back' }), c.face));
    return c;
  }
  const setOpen = (c, v) => { c.open = v; c.el.classList.toggle('open', v); };

  function renderChips(bump = false) {
    chips.replaceChildren(...ps.map((p, i) => h('div', {
      class: 'chip' + (i === turn ? ' active' : '') + (bump && i === turn ? ' bump' : ''),
      style: `--pc:${p.color}`,
      title: p.name,
    }, avatarEl(p, 40), ps.length <= 2 ? h('span', { class: 'chip-name' }, p.name) : null,
    h('span', { class: 'chip-score' }, '⭐', String(scoreOf(p))))));
    boardWrap.style.setProperty('--pc', cur().color);
    const active = chips.querySelector('.active');
    if (active && chips.scrollWidth > chips.clientWidth) {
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
    layer.replaceChildren();
    ps.forEach((p) => { p.score = 0; p.best = 0; p.mistakes = 0; });
    turn = 0; first = null; lock = true; finished = false; next = 1; startAt = 0; elapsed = 0; started = false;
    timeText.textContent = '0:00';
    nextText.textContent = '1';
    const defs = mode === 'pair' ? await theme.pairDeck(total / 2) : theme.seqDeck(total);
    if (my !== token) return;
    cards = shuffle(defs).map(makeCard);
    board.replaceChildren(...cards.map((c) => c.el));
    renderChips();
    layout();
    if (s.peek) await peek();
    if (my !== token) return;
    if (ps.length > 1) showTurn(begin); else begin();
  }

  function begin() {
    started = true;
    lock = false;
    startAt = performance.now();
    timerInt = setInterval(tickTime, 250);
  }

  function peek() {
    return new Promise((resolve) => {
      const cd = h('div', { class: 'countdown' }, h('span', { class: 'cd-eye' }, '👀'), h('span', { class: 'cd-num' }, '3'));
      layer.append(cd);
      later(() => { cards.forEach((c) => setOpen(c, true)); sound.flip(); }, 200);
      let n = 3;
      const step = () => {
        if (n === 0) {
          cd.remove();
          cards.forEach((c) => setOpen(c, false));
          sound.flip();
          later(resolve, 550);
          return;
        }
        cd.lastChild.textContent = String(n);
        cd.classList.remove('beat'); void cd.offsetWidth; cd.classList.add('beat');
        sound.tick();
        n--;
        later(step, 1000);
      };
      later(step, 400);
    });
  }

  function showTurn(cb) {
    const p = cur();
    lock = true;
    sound.turn();
    const b = h('div', { class: 'turn-banner', style: `--pc:${p.color}` },
      h('div', { class: 'tb-inner' }, avatarEl(p, 120), h('div', { class: 'tb-name' }, '👉 ', p.name)));
    layer.append(b);
    const done = () => { if (!b.isConnected) return; b.remove(); cb(); };
    b.addEventListener('click', done);
    later(done, 1300);
  }

  function nextTurn() {
    if (ps.length > 1) {
      turn = (turn + 1) % ps.length;
      renderChips();
      showTurn(() => { lock = false; });
    } else {
      lock = false;
    }
  }

  function onCard(c) {
    if (lock || finished || c.open) return;
    if (mode === 'pair') onPairCard(c); else onSeqCard(c);
  }

  function onPairCard(c) {
    setOpen(c, true);
    if (c.sound) sound.animal(c.sound); else sound.flip();
    if (!first) { first = c; return; }
    const a = first, b = c;
    first = null;
    lock = true;
    const wait = c.sound ? 1000 : 450;
    if (a.key === b.key) {
      later(() => {
        [a, b].forEach((x) => {
          x.matched = true;
          x.el.classList.add('matched');
          if (x.matchedHtml) x.face.innerHTML = x.matchedHtml;
        });
        sound.match();
        cur().score++;
        renderChips(true);
        if (cards.every((x) => x.matched)) later(() => endGame(null), 800);
        else lock = false;
      }, wait);
    } else {
      later(() => { sound.wrong(); a.el.classList.add('shake'); b.el.classList.add('shake'); }, wait);
      later(() => {
        [a, b].forEach((x) => { x.el.classList.remove('shake'); setOpen(x, false); });
        cur().mistakes++;
        later(nextTurn, 400);
      }, wait + lvl.flipBack);
    }
  }

  function onSeqCard(c) {
    setOpen(c, true);
    if (c.key === next) {
      c.el.classList.add('good');
      sound.good(next);
      const p = cur();
      p.best = Math.max(p.best, next);
      next++;
      nextText.textContent = next > total ? '✔️' : String(next);
      renderChips(true);
      if (next > total) { lock = true; later(() => endGame(p), 700); }
    } else {
      lock = true;
      c.el.classList.add('bad');
      cur().mistakes++;
      later(() => { sound.wrong(); c.el.classList.add('shake'); }, 300);
      later(() => {
        cards.forEach((x) => { setOpen(x, false); x.el.classList.remove('good', 'bad', 'shake'); });
        next = 1;
        nextText.textContent = '1';
        later(nextTurn, 550);
      }, 400 + lvl.flipBack);
    }
  }

  async function finishNow() {
    if (finished || !started) return;
    const ok = await confirmDialog({ icon: '🏁', title: 'Finish the game now?', yes: 'Finish', yesIcon: '🏁', no: 'Keep playing', noIcon: '▶️' });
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
      const max = Math.max(...ps.map(scoreOf));
      winners = max > 0 ? ps.filter((p) => scoreOf(p) === max) : [];
    }
    const complete = mode === 'pair' ? cards.every((x) => x.matched) : !!finisher;
    const date = Date.now();
    const time = complete ? Math.round(elapsed) : null;
    await store.addResults(ps.filter((p) => !p.guest).map((p) => ({
      playerId: p.id, date, game: 'memory', mode, theme: theme.id, cards: total,
      score: scoreOf(p), won: winners.includes(p), players: ps.length, mistakes: p.mistakes, time,
    })));
    let record = false, prevBest = null;
    if (s.timer && complete) {
      const key = `memory:${mode}:${theme.id}:${total}`;
      prevBest = await store.best(key);
      if (!prevBest || time < prevBest.time) {
        record = true;
        const w = winners[0] || ps[0];
        await store.setBest(key, { time, playerId: w.id, name: w.name, avatar: w.avatar, mode, theme: theme.id, cards: total, date });
      }
    }
    showWin(winners, record, prevBest);
  }

  function showWin(winners, record, prevBest) {
    sound.win();
    const multi = ps.length > 1;
    const draw = winners.length > 1;
    const shown = winners.length ? winners : ps;
    const sorted = [...ps].sort((a, b) => scoreOf(b) - scoreOf(a));
    const title = !winners.length ? '🙂 Good try!' : draw ? '🤝 Draw!' : multi ? '🎉 Winner!' : '🎉 Well done!';
    const win = h('div', { class: 'win' }, confetti(), h('div', { class: 'win-card' },
      h('div', { class: 'win-trophy' }, draw ? '🤝' : '🏆'),
      h('div', { class: 'win-avatars' }, shown.map((p) => h('div', { class: 'win-av' },
        winners.length ? h('span', { class: 'crown' }, '👑') : null, avatarEl(p, 92), h('div', { class: 'win-name' }, p.name)))),
      h('h2', { class: 'win-title' }, title),
      multi
        ? h('ol', { class: 'win-scores' }, sorted.map((p) => h('li', {}, avatarEl(p, 40), h('span', { class: 'nm' }, p.name), h('b', {}, '⭐ ' + scoreOf(p)))))
        : h('div', { class: 'win-stats' },
          h('span', { class: 'stat-chip big' }, '⭐', String(scoreOf(ps[0]))),
          h('span', { class: 'stat-chip big' }, '❌', String(ps[0].mistakes))),
      s.timer ? h('div', { class: 'win-time' + (record ? ' record' : '') },
        '⏱️ ' + fmtTime(elapsed),
        record ? h('span', {}, ' 🥇 New record!') : prevBest ? h('span', { class: 'muted' }, ` · 🥇 ${fmtTime(prevBest.time)}`) : null) : null,
      h('div', { class: 'win-actions' },
        btn('🔁', 'Play again', () => newGame(), 'btn-green btn-big'),
        h('div', { class: 'row' },
          btn('⚙️', 'Menu', () => router.back(), 'btn-blue'),
          btn('🏠', 'Home', () => router.home(), 'btn-purple')))));
    layer.append(win);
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
      return confirmDialog({ icon: '🚪', title: 'Quit game?', yes: 'Quit', yesIcon: '🚪', no: 'Keep playing', noIcon: '▶️', danger: true });
    },
    onLeave() { token++; stopAll(); ro.disconnect(); },
  };
}
