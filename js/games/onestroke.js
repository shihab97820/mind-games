// One Stroke: draw the whole shape in one line, never going over the same line twice.
// You may lift your finger and carry on from the glowing dot (it is still one line).
//
// A game is a run of shapes. Each shape has a 40-second limit. A mistake (going back over a line,
// getting stuck) or running out of time costs one of 3 lives. Solo ends at Game Over or when every
// shape is done. Versus: 2–4 players take turns on the same shapes, each with their own lives;
// most shapes wins, ties go to the lower total time.
import { h, fill, ico, avatarEl, btn, toast } from '../core/ui.js';
import { sound } from '../core/sound.js';
import { fmtTime } from './common/shell.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const LIMIT = 40000;
const LIVES = 3;
const HIT = 0.42; // how close (in grid units) the finger must come to a dot

const ring = (k, r, a0, cx = 2, cy = 2) => Array.from({ length: k }, (_, i) => {
  const a = ((a0 + (360 / k) * i) * Math.PI) / 180;
  return [+(cx + r * Math.cos(a)).toFixed(3), +(cy + r * Math.sin(a)).toFixed(3)];
});
const cycle = (k, off = 0) => Array.from({ length: k }, (_, i) => [off + i, off + ((i + 1) % k)]);

/**
 * Adds a closed loop that starts and ends at an existing corner and goes through new points.
 * A closed loop adds 2 lines to every corner it touches, so the shape stays drawable in one stroke.
 */
function withLoop(shape, at, newPts) {
  const base = shape.pts.length;
  const pts = [...shape.pts, ...newPts];
  const seq = [at, ...newPts.map((_, i) => base + i), at];
  const edges = [...shape.edges];
  for (let i = 0; i < seq.length - 1; i++) edges.push([seq[i], seq[i + 1]]);
  return { ...shape, pts, edges };
}

// Shapes on a 0..4 grid. pts = corners, edges = pairs of corner indexes.
const house = { name: 'house', pts: [[0.5, 3.7], [3.5, 3.7], [3.5, 1.8], [0.5, 1.8], [2, 0.3]], edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3], [3, 4], [2, 4]] };
const bowtie = { name: 'bow-tie', pts: [[0.3, 0.9], [0.3, 3.1], [2, 2], [3.7, 0.9], [3.7, 3.1]], edges: [[0, 1], [1, 2], [2, 0], [3, 4], [4, 2], [2, 3]] };
const star = { name: 'star', pts: ring(5, 1.9, -90, 2, 2.15), edges: [[0, 2], [2, 4], [4, 1], [1, 3], [3, 0]] };
const boxes = { name: 'two-boxes', pts: [[0.3, 1], [2, 1], [3.7, 1], [3.7, 3], [2, 3], [0.3, 3]], edges: [...cycle(6), [1, 4]] };
const triforce = { name: 'triforce', pts: [[2, 0.3], [3.8, 3.6], [0.2, 3.6], [2.9, 1.95], [2, 3.6], [1.1, 1.95]],
  edges: [[0, 3], [3, 1], [1, 4], [4, 2], [2, 5], [5, 0], [3, 4], [4, 5], [5, 3]] };
const hexline = { name: 'hexagon', pts: [...ring(6, 1.9, 0), [2, 2]], edges: [...cycle(6), [0, 6], [6, 3]] };
const envelope = { name: 'envelope', pts: [[0.3, 1.4], [3.7, 1.4], [3.7, 3.7], [0.3, 3.7], [2, 2.55], [2, 0.2]],
  edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4], [0, 5], [5, 1]] };
const gem = { name: 'gem', pts: [[1, 1.2], [3, 1.2], [3, 2.8], [1, 2.8], [2, 2], [2, 0.1], [2, 3.9]],
  edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4], [0, 5], [5, 1], [2, 6], [6, 3]] };
const fish = { name: 'fish', pts: [[1.2, 2], [2.6, 0.8], [3.9, 2], [2.6, 3.2], [0.1, 1], [0.1, 3]],
  edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [4, 5], [5, 0], [0, 2]] };
const pentastar = { name: 'pentagon-star', pts: ring(5, 1.9, -90, 2, 2.15), edges: [...cycle(5), [0, 2], [2, 4], [4, 1], [1, 3], [3, 0]] };
const hexagram = { name: 'hexagram', pts: [...ring(6, 1.95, -90), ...ring(6, 1.95 / Math.sqrt(3), -60)],
  edges: [...Array.from({ length: 6 }, (_, k) => [[k, 6 + k], [k, 6 + ((k + 5) % 6)]]).flat(), ...cycle(6, 6)] };

const ALL_SHAPES = {
  medium: [
    withLoop(house, 4, [[1.35, -0.25], [2.65, -0.25]]),
    withLoop(withLoop(bowtie, 2, [[1.4, 0.2], [2.6, 0.2]]), 2, [[2.6, 3.8], [1.4, 3.8]]),
    // star + a triangle from the top point through the centre to the right point
    { name: 'star-plus', pts: [...star.pts, [2, 2.15]], edges: [...star.edges, [0, 5], [5, 1], [1, 0]] },
    withLoop(boxes, 1, [[1.0, 2.4], [3.0, 2.4]]),
    withLoop(triforce, 0, [[1.3, -0.25], [2.7, -0.25]]),
    withLoop(hexline, 6, [[1.3, 3.0], [2.7, 3.0]]),
  ],
  hard: [
    withLoop(envelope, 4, [[1.4, 4.25], [2.6, 4.25]]),
    withLoop(gem, 4, [[0.2, 1.6], [0.2, 2.4]]),
    withLoop(fish, 2, [[2.6, 1.5], [2.6, 2.5]]),
    withLoop(pentastar, 0, [[1.35, -0.3], [2.65, -0.3]]),
    hexagram,
  ],
};

// ---------- checks: every shape must be drawable in one stroke and easy to trace ----------
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}
export const oddCorners = (sh) => {
  const deg = sh.pts.map(() => 0);
  sh.edges.forEach(([a, b]) => { deg[a]++; deg[b]++; });
  return deg.map((d, i) => (d % 2 ? i : -1)).filter((i) => i >= 0);
};
export function checkShape(sh) {
  const problems = [];
  const odd = oddCorners(sh).length;
  if (odd !== 0 && odd !== 2) problems.push(`${odd} odd corners`);
  // connected
  const seen = new Set([0]);
  const q = [0];
  while (q.length) { const v = q.pop(); sh.edges.forEach(([a, b]) => { const w = a === v ? b : b === v ? a : -1; if (w >= 0 && !seen.has(w)) { seen.add(w); q.push(w); } }); }
  if (seen.size !== sh.pts.length) problems.push('not connected');
  // no repeated lines, dots not too close, no line passing over a dot
  const keys = new Set(sh.edges.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
  if (keys.size !== sh.edges.length) problems.push('repeated line');
  sh.pts.forEach((p, i) => sh.pts.forEach((q2, j) => { if (j > i && dist(p, q2) < 0.6) problems.push(`dots ${i},${j} too close`); }));
  sh.edges.forEach(([a, b]) => sh.pts.forEach((p, w) => {
    if (w === a || w === b) return;
    if (segDist(p, sh.pts[a], sh.pts[b]) < HIT + 0.03) problems.push(`line ${a}-${b} passes dot ${w}`);
  }));
  return problems;
}
export const SHAPES = {};
for (const [lvl, list] of Object.entries(ALL_SHAPES)) {
  SHAPES[lvl] = list.filter((sh) => {
    const p = checkShape(sh);
    if (p.length) console.warn('One Stroke: shape skipped:', sh.name, p.join('; '));
    return !p.length;
  });
}

// ---------- one shape on the board ----------
function drawBoard(host, sh, { level, onEdge, onMistake, onStuck, onDone }) {
  const odd = oddCorners(sh);
  const used = new Set();
  let path = [], order = [], drawing = false, lastBad = -1, locked = false;
  const svg = s('svg', { class: 'os-board', viewBox: '-0.45 -0.45 4.9 4.9' });
  const baseG = s('g'), live = s('line', { class: 'os-live', visibility: 'hidden' }), dotsG = s('g');
  svg.append(baseG, live, dotsG);
  const edgeEls = sh.edges.map(([a, b]) => {
    const l = s('line', { x1: sh.pts[a][0], y1: sh.pts[a][1], x2: sh.pts[b][0], y2: sh.pts[b][1], class: 'os-edge' });
    baseG.append(l);
    return l;
  });
  const dotEls = sh.pts.map(([x, y]) => { const c = s('circle', { cx: x, cy: y, r: 0.2, class: 'os-dot' }); dotsG.append(c); return c; });
  host.append(svg);

  const cur = () => path[path.length - 1];
  const paint = () => {
    edgeEls.forEach((l, i) => l.classList.toggle('used', used.has(i)));
    dotEls.forEach((c, i) => c.classList.toggle('current', i === cur()));
  };
  const toSvg = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return [p.x, p.y];
  };
  const near = (p) => {
    let best = -1, bd = HIT;
    sh.pts.forEach((q, i) => { const d = dist(p, q); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const edgeBetween = (a, b, free) => sh.edges.findIndex(([x, y], i) => ((x === a && y === b) || (x === b && y === a)) && (!free || !used.has(i)));
  const flash = (el, cls) => { el.classList.remove(cls); void el.getBBox(); el.classList.add(cls); };

  function reset() {
    used.clear(); path = []; order = []; drawing = false; lastBad = -1;
    live.setAttribute('visibility', 'hidden');
    paint();
  }

  function goTo(v) {
    const a = cur();
    const e = edgeBetween(a, v, true);
    if (e < 0) {
      const usedEdge = edgeBetween(a, v, false);
      if (usedEdge >= 0 && lastBad !== v) { // trying to go over a line again
        lastBad = v;
        flash(edgeEls[usedEdge], 'bad');
        drawing = false;
        live.setAttribute('visibility', 'hidden');
        onMistake();
      }
      return;
    }
    lastBad = -1;
    used.add(e);
    order.push(e);
    path.push(v);
    sound.good(used.size);
    onEdge();
    paint();
    if (used.size === sh.edges.length) {
      drawing = false;
      locked = true;
      live.setAttribute('visibility', 'hidden');
      svg.classList.add('solved');
      onDone();
    } else if (!sh.edges.some(([x, y], i) => !used.has(i) && (x === v || y === v))) {
      drawing = false;
      live.setAttribute('visibility', 'hidden');
      svg.classList.add('stuck');
      onStuck();
    }
  }

  svg.addEventListener('pointerdown', (e) => {
    if (locked || svg.classList.contains('stuck')) return;
    e.preventDefault();
    const v = near(toSvg(e));
    if (!path.length || !used.size) {
      if (v < 0) return;
      path = [v];
    } else if (v !== cur()) {
      flash(dotEls[cur()], 'hint');
      return;
    }
    try { svg.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    drawing = true;
    sound.tap();
    paint();
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = toSvg(e);
    const [x, y] = sh.pts[cur()];
    live.setAttribute('x1', x); live.setAttribute('y1', y);
    live.setAttribute('x2', p[0]); live.setAttribute('y2', p[1]);
    live.setAttribute('visibility', 'visible');
    const v = near(p);
    if (v >= 0 && v !== cur()) goTo(v);
  });
  const up = () => { drawing = false; live.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);

  /** A safe next line (Fleury's rule): never cut off the lines that are still left. */
  function hintEdge() {
    const free = sh.edges.map((_, i) => i).filter((i) => !used.has(i));
    const startAt = path.length && used.size ? cur() : (odd.length ? odd[0] : 0);
    const reach = (from, skip) => {
      const seen = new Set([from]); const q = [from];
      while (q.length) { const v = q.pop(); free.forEach((i) => { if (i === skip) return; const [a, b] = sh.edges[i]; const w = a === v ? b : b === v ? a : -1; if (w >= 0 && !seen.has(w)) { seen.add(w); q.push(w); } }); }
      return seen;
    };
    const mine = free.filter((i) => sh.edges[i].includes(startAt));
    const ok = mine.find((i) => {
      const [a, b] = sh.edges[i];
      const other = a === startAt ? b : a;
      const left = free.filter((j) => j !== i);
      if (!left.length) return true;
      const r = reach(other, i);
      return left.every((j) => r.has(sh.edges[j][0]) && r.has(sh.edges[j][1]));
    }) ?? mine[0];
    return { from: startAt, edge: ok };
  }

  return {
    reset() { svg.classList.remove('stuck'); locked = false; reset(); },
    undo() {
      if (locked || !order.length) return;
      used.delete(order.pop());
      path.pop();
      if (!order.length && path.length === 1) path = [];
      paint();
    },
    lock() { locked = true; drawing = false; live.setAttribute('visibility', 'hidden'); },
    hint() {
      const { from, edge } = hintEdge();
      if (!path.length || !used.size) { path = [from]; paint(); }
      if (edge != null) flash(edgeEls[edge], 'hinted');
      flash(dotEls[from], 'hint');
    },
    remove() { svg.remove(); },
  };
}

// ---------- the run (Solo or Versus) ----------
function runGame(ctx, versus) {
  const shapes = SHAPES[ctx.level] || SHAPES.medium;
  const ps = ctx.players.map((p) => ({ p, lives: LIVES, idx: 0, done: 0, time: 0, out: false }));
  let turn = 0, board = null, attemptAt = 0, busy = false;

  const livesEl = h('div', { class: 'os-lives', 'aria-label': 'Lives' });
  const countEl = h('div', { class: 'os-count' }, '40');
  const shapeEl = h('div', { class: 'os-shape' });
  const whoEl = h('div', { class: 'os-who' });
  const hud = h('div', { class: 'os-hud' }, whoEl, livesEl, countEl, shapeEl);
  const host = h('div', { class: 'os-host' });
  ctx.stage.append(h('div', { class: 'os-wrap' }, hud, host));

  const P = () => ps[turn];
  function paintHud(lost = false) {
    const pl = P();
    fill(livesEl, Array.from({ length: LIVES }, (_, i) => h('span', { class: 'life' + (i < pl.lives ? '' : ' gone') + (lost && i === pl.lives ? ' losing' : '') }, ico('heart'))));
    shapeEl.textContent = `Shape ${Math.min(pl.idx + 1, shapes.length)} / ${shapes.length}`;
    fill(whoEl, versus ? [avatarEl(pl.p, 28), h('span', {}, pl.p.name)] : null);
    whoEl.hidden = !versus;
    ctx.setActive(turn);
    ctx.info(versus ? `${pl.done} done` : `Level ${pl.done + 1}`);
  }

  function startAttempt() {
    board?.remove();
    const pl = P();
    busy = false;
    board = drawBoard(host, shapes[pl.idx], {
      level: ctx.level,
      onEdge: () => ctx.move(),
      onMistake: () => loseLife('Oops! That line is already drawn'),
      onStuck: () => loseLife('Stuck! No line left from this dot'),
      onDone: () => completed(),
    });
    attemptAt = ctx.elapsed();
    ctx.setUrgent(false);
    countEl.classList.remove('urgent');
    paintHud();
  }

  ctx.onTick((e) => {
    if (busy || ctx.finished || !board) return;
    const left = Math.max(0, LIMIT - (e - attemptAt));
    countEl.textContent = String(Math.ceil(left / 1000));
    const urgentNow = left <= 10000;
    if (urgentNow !== countEl.classList.contains('urgent')) { countEl.classList.toggle('urgent', urgentNow); ctx.setUrgent(urgentNow); }
    if (left <= 0) loseLife("Time's up!");
  });

  const spent = () => Math.min(LIMIT, ctx.elapsed() - attemptAt);

  function completed() {
    if (busy) return;
    busy = true;
    const pl = P();
    pl.done++;
    pl.idx++;
    pl.time += spent();
    sound.match();
    ctx.setUrgent(false);
    countEl.classList.remove('urgent');
    ctx.later(() => afterTurn(true), 900);
  }

  function loseLife(why) {
    if (busy) return;
    busy = true;
    const pl = P();
    board?.lock();
    pl.lives--;
    pl.time += spent();
    sound.lifeLost();
    ctx.fail();
    toast('heart', why);
    paintHud(true);
    ctx.setUrgent(false);
    countEl.classList.remove('urgent');
    if (pl.lives <= 0) pl.out = true;
    ctx.later(() => afterTurn(false), 1300);
  }

  function afterTurn() {
    const pl = P();
    if (pl.idx >= shapes.length) pl.out = true; // every shape done
    const alive = ps.filter((x) => !x.out);
    if (!alive.length) return finish();
    if (!versus) { startAttempt(); return; }
    // Versus: next player who is still in the game
    let n = turn;
    do { n = (n + 1) % ps.length; } while (ps[n].out);
    turn = n;
    scoreboard(() => startAttempt());
  }

  function scoreboard(then) {
    board?.remove();
    board = null;
    ctx.pause();
    const nextP = P();
    const close = () => { if (!sb.isConnected) return; sb.remove(); ctx.resume(); then(); };
    const sb = h('div', { class: 'win scoreboard' }, h('div', { class: 'win-card' },
      h('h2', { class: 'win-title' }, 'Scores'),
      h('ol', { class: 'win-scores' }, ps.map((x) => h('li', { class: x === nextP ? 'next' : '' },
        avatarEl(x.p, 34), h('span', { class: 'nm' }, x.p.name),
        h('span', { class: 'mini-lives' }, Array.from({ length: LIVES }, (_, i) => h('i', { class: i < x.lives ? '' : 'gone' }))),
        h('b', {}, `${x.done}`)))),
      h('div', { class: 'next-up' }, ico('arrow-right'), 'Next:', avatarEl(nextP.p, 30), h('b', {}, nextP.p.name)),
      btn('play', 'Go!', close, 'btn-primary btn-lg')));
    ctx.layer.append(sb);
  }

  function finish() {
    board?.lock();
    const ranked = [...ps].sort((a, b) => b.done - a.done || a.time - b.time);
    const total = ps.reduce((t, x) => t + x.time, 0);
    if (!versus) {
      const pl = ps[0];
      const all = pl.done >= shapes.length;
      ctx.end({
        title: all ? 'All shapes done!' : 'Game Over',
        icon: all ? 'trophy' : 'flag',
        winner: all ? pl.p : null,
        stats: [['flag', `Level ${pl.done}`], ['timer', fmtTime(pl.time)], ['heart', `${pl.lives} left`]],
        results: [{ player: pl.p, row: { stage: pl.done, score: pl.done, time: Math.round(pl.time), won: all } }],
      });
      return;
    }
    const top = ranked[0];
    const tie = ranked[1] && ranked[1].done === top.done && Math.round(ranked[1].time / 1000) === Math.round(top.time / 1000);
    const winner = tie ? null : top;
    ctx.end({
      title: winner ? `${winner.p.name} wins!` : 'Draw!',
      icon: winner ? 'trophy' : 'users',
      winner: winner ? winner.p : null,
      stats: [['g-onestroke', `${shapes.length} shapes`], ['timer', fmtTime(total)]],
      results: ranked.map((x) => ({
        player: x.p,
        row: { stage: x.done, score: x.done, time: Math.round(x.time), won: x === winner },
        text: `${x.done} shape${x.done === 1 ? '' : 's'} · ${fmtTime(x.time)}`,
      })),
    });
  }

  ctx.tool('undo', 'Undo', () => { if (!busy) board?.undo(); });
  ctx.tool('rotate-ccw', 'Restart shape', () => { if (!busy) board?.reset(); });
  if (!versus) {
    ctx.tool('lightbulb', 'Hint (costs 1 life)', () => {
      if (busy || !board) return;
      const pl = P();
      if (pl.lives <= 1) { toast('heart', 'Not enough lives for a hint'); return; }
      pl.lives--;
      sound.lifeLost();
      paintHud(true);
      board.hint();
    });
  }

  if (versus) scoreboard(() => startAttempt()); else startAttempt();
  return {};
}

const how = [['hand', 'Draw the shape in one line'], ['ban', 'No line twice'], ['timer', '40 seconds per shape'], ['heart', '3 lives']];
const levelLabel = (r) => ({ medium: 'Medium', hard: 'Hard' }[r.level] || '');

export default {
  id: 'onestroke',
  name: 'One Stroke',
  icon: 'g-onestroke',
  colors: ['#f59e0b', '#ef4444'],
  modes: {
    solo: {
      label: 'Solo',
      icon: 'user',
      levels: ['medium', 'hard'],
      how,
      defaults: { level: 'medium' },
      next: false,
      record: { kind: 'stage', key: (r) => `os-solo|${r.level}`, label: (r) => `Solo ${levelLabel(r)}` },
      start: (ctx) => runGame(ctx, false),
    },
    versus: {
      label: 'Versus',
      icon: 'swords',
      levels: ['medium', 'hard'],
      how: [...how.slice(0, 2), ['users', '2–4 players take turns'], ['trophy', 'Most shapes wins']],
      defaults: { level: 'medium' },
      multi: () => ({ min: 2, max: 4 }),
      next: false,
      record: { kind: 'versus', key: (r) => `os-versus|${r.level}`, label: (r) => `Versus ${levelLabel(r)}` },
      start: (ctx) => runGame(ctx, true),
    },
  },
};
