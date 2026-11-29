// Color Path: join each pair of same-coloured dots with a line. Lines may not cross each other or
// touch other dots. Star cells must be crossed by their own colour (and no other colour may use them).
// Empty cells are allowed.
//
// Boards are made by first carving long, winding, non-touching solution paths, then putting the dots
// at their ends and stars on cells that force detours. Every board is checked:
//   • the carved paths are a valid solution (so it is always solvable), and
//   • a simple "shortest route, one colour at a time" strategy must NOT solve it in any of many tries
//     (otherwise the board is too easy and is thrown away).
import { h, ico, toast } from '../core/ui.js';
import { store } from '../core/store.js';
import { sound } from '../core/sound.js';
import { rand, shuffle, panel } from './common/shell.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#f97316', '#ec4899', '#06b6d4', '#a3e635'];
const HINT_PENALTY = 15000;

/** Board settings for a difficulty and level number (levels slowly add pairs and stars). */
export function boardFor(level, stage, big = false) {
  const st = Math.max(1, stage) - 1;
  if (level === 'hard') {
    return { n: big ? 10 : 9, pairs: Math.min(9, 7 + Math.floor(st / 2)), stars: Math.min(4, 3 + Math.floor(st / 3)), minLen: 6, minDist: 3 };
  }
  return { n: 7, pairs: Math.min(6, 5 + Math.floor(st / 2)), stars: Math.min(2, 1 + Math.floor(st / 2)), minLen: 5, minDist: 3 };
}

// ---------- generator ----------
function makeGrid(n) {
  const nb = Array.from({ length: n * n }, (_, i) => {
    const r = Math.floor(i / n), c = i % n, out = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  });
  const dist = (a, b) => Math.abs(Math.floor(a / n) - Math.floor(b / n)) + Math.abs((a % n) - (b % n));
  return { n, nb, dist };
}

const turnsOf = (path) => {
  let t = 0;
  for (let i = 2; i < path.length; i++) if (path[i] - path[i - 1] !== path[i - 1] - path[i - 2]) t++;
  return t;
};

/**
 * Covers the board with long winding paths: every cell starts as its own path, then the shortest
 * paths keep joining a neighbouring path end until only `target` paths are left.
 */
function fillPaths(G, target) {
  const N = G.n * G.n;
  const paths = new Map();
  for (let i = 0; i < N; i++) paths.set(i, [i]);
  const ownerOf = new Int32Array(N).map((_, i) => i);
  const isEnd = (p, c) => p[0] === c || p[p.length - 1] === c;
  while (paths.size > target) {
    const list = shuffle([...paths.entries()]).sort((a, b) => a[1].length - b[1].length);
    let merged = false;
    for (const [id, A] of list) {
      const opts = [];
      for (const e of (A.length === 1 ? [A[0]] : [A[0], A[A.length - 1]])) {
        for (const w of G.nb[e]) {
          const bid = ownerOf[w];
          if (bid !== id && isEnd(paths.get(bid), w)) opts.push([e, w, bid]);
        }
      }
      if (!opts.length) continue;
      const [e, w, bid] = opts[rand(opts.length)];
      let a = A, b = paths.get(bid);
      if (a.length > 1 && a[0] === e) a = [...a].reverse();
      if (b.length > 1 && b[b.length - 1] === w) b = [...b].reverse();
      const joined = a.concat(b);
      b.forEach((c) => { ownerOf[c] = id; });
      paths.set(id, joined);
      paths.delete(bid);
      merged = true;
      break;
    }
    if (!merged) break;
  }
  return [...paths.values()];
}

/** A good solution path: long, far-apart ends, several turns (never straight or a simple L). */
const goodPath = (G, p, minLen, minDist) => {
  const a = p[0], b = p[p.length - 1];
  return p.length >= minLen && G.dist(a, b) >= minDist && turnsOf(p) >= 2 && p.length >= G.dist(a, b) + 2;
};

/** Shortest route for one colour through free cells, visiting its stars in the given order. */
function route(G, blocked, a, b, via) {
  const stops = [a, ...via, b];
  const full = [a];
  const taken = new Set([a]);
  for (let k = 0; k < stops.length - 1; k++) {
    const from = stops[k], to = stops[k + 1];
    const prev = new Map([[from, -1]]);
    const q = [from];
    while (q.length) {
      const v = q.shift();
      if (v === to) break;
      for (const w of G.nb[v]) {
        if (prev.has(w) || taken.has(w)) continue;
        if (w !== to && blocked(w)) continue;
        prev.set(w, v);
        q.push(w);
      }
    }
    if (!prev.has(to)) return null;
    const seg = [];
    for (let v = to; v !== from; v = prev.get(v)) seg.push(v);
    seg.reverse().forEach((v) => { full.push(v); taken.add(v); });
  }
  return full;
}

/** How often a simple strategy (shortest route per colour, random order) solves the board. 0 = never. */
export function greedyRate(G, pz, tries = 16) {
  const starOf = new Map(pz.stars.map((st) => [st.cell, st.color]));
  const dotOf = new Map();
  pz.dots.forEach(([a, b], k) => { dotOf.set(a, k); dotOf.set(b, k); });
  let wins = 0;
  for (let t = 0; t < tries; t++) {
    const occupied = new Map();
    let ok = true;
    for (const k of shuffle(pz.dots.map((_, i) => i))) {
      const [a, b] = pz.dots[k];
      const via = shuffle(pz.stars.filter((st) => st.color === k).map((st) => st.cell));
      const blocked = (w) => occupied.has(w) || (dotOf.has(w) && dotOf.get(w) !== k) || (starOf.has(w) && starOf.get(w) !== k);
      const p = route(G, blocked, a, b, via);
      if (!p) { ok = false; break; }
      p.forEach((c) => occupied.set(c, k));
    }
    if (ok) wins++;
  }
  return wins / tries;
}

/** Checks that the lines are a full, valid solution. */
export function isSolution(G, pz, lines) {
  const owner = new Map();
  for (let k = 0; k < pz.dots.length; k++) {
    const ln = lines[k];
    const [a, b] = pz.dots[k];
    if (!ln || ln.length < 2) return false;
    if (!((ln[0] === a && ln[ln.length - 1] === b) || (ln[0] === b && ln[ln.length - 1] === a))) return false;
    for (let i = 0; i < ln.length; i++) {
      if (owner.has(ln[i])) return false;
      owner.set(ln[i], k);
      if (i && !G.nb[ln[i - 1]].includes(ln[i])) return false;
    }
  }
  for (let k = 0; k < pz.dots.length; k++) {
    for (let j = 0; j < pz.dots.length; j++) {
      if (j !== k && pz.dots[j].some((d) => owner.get(d) === k)) return false;
    }
  }
  return pz.stars.every((st) => owner.get(st.cell) === st.color);
}

export function generate({ n, pairs, stars, minLen, minDist }, budgetMs = 450) {
  const G = makeGrid(n);
  const t0 = performance.now();
  let best = null;
  for (let attempt = 0; attempt < 4000; attempt++) {
    if (best && performance.now() - t0 > budgetMs) break;
    if (!best && performance.now() - t0 > budgetMs * 6) break;
    // Cover the board with a few more paths than needed, then keep the best long ones.
    const all = fillPaths(G, pairs + rand(2));
    const good = shuffle(all.filter((p) => goodPath(G, p, minLen, minDist))).sort((a, b) => b.length - a.length);
    if (good.length < pairs) continue;
    const paths = shuffle(good.slice(0, pairs));
    // Stars on the cells that make the biggest detour from each colour's direct route.
    const order = paths.map((p, k) => k).sort((x, y) => paths[y].length - paths[x].length).slice(0, stars);
    const starList = order.map((k) => {
      const p = paths[k];
      const a = p[0], b = p[p.length - 1];
      let cell = p[1], score = -1;
      for (let i = 2; i < p.length - 2; i++) {
        const d = G.dist(a, p[i]) + G.dist(p[i], b) - G.dist(a, b);
        if (d > score) { score = d; cell = p[i]; }
      }
      return { cell, color: k, detour: score };
    });
    const pz = { n, dots: paths.map((p) => [p[0], p[p.length - 1]]), stars: starList, solution: paths };
    if (!isSolution(G, pz, paths)) continue; // never accept a board that is not solvable
    const rate = greedyRate(G, pz);
    const detour = starList.reduce((t, st) => t + st.detour, 0);
    const score = rate * 100 - detour - paths.reduce((t, p) => t + turnsOf(p), 0) * 0.2;
    if (!best || score < best.score) best = { ...pz, score, rate };
    if (rate === 0 && detour >= stars * 2) break; // hard enough
  }
  return best;
}

// ---------- the game ----------
const progressKey = (level) => `cp-${level}`;

async function highestLevels(playerId) {
  const rows = (await store.allResults()).filter((r) => r.game === 'colorpath' && r.playerId === playerId && r.stage);
  const top = {};
  rows.forEach((r) => { top[r.level] = Math.max(top[r.level] || 0, r.stage); });
  return top;
}

export default {
  id: 'colorpath',
  name: 'Color Path',
  icon: 'g-colorpath',
  colors: ['#ec4899', '#8b5cf6'],
  levels: ['medium', 'hard'],
  how: [['hand', 'Join dots of the same colour'], ['star', 'Lines must cross their stars'], ['ban', "Lines can't cross"], ['timer', 'Be quick!']],
  defaults: { level: 'medium', stage: {} },
  record: { kind: 'stage', key: (r) => `cp|${r.level}`, label: (r) => ({ medium: 'Medium', hard: 'Hard' }[r.level] || '') },

  async settings({ cfg, set }) {
    const pid = store.settings.puzzlePlayer || 'guest';
    const top = await highestLevels(pid);
    const maxUnlocked = (top[cfg.level] || 0) + 1;
    const cur = Math.min(cfg.stage?.[pid]?.[progressKey(cfg.level)] || maxUnlocked, maxUnlocked);
    const pick = (n) => set({ stage: { ...(cfg.stage || {}), [pid]: { ...(cfg.stage?.[pid] || {}), [progressKey(cfg.level)]: n } } });
    const first = Math.max(1, maxUnlocked - 9);
    return panel('flag', `Level (highest reached: ${top[cfg.level] || 0})`,
      h('div', { class: 'choice-grid nums' }, Array.from({ length: maxUnlocked - first + 1 }, (_, i) => first + i).map((n) => h('button', {
        type: 'button', class: 'choice num-choice' + (n === cur ? ' on' : ''), onclick: () => { sound.tap(); pick(n); },
      }, h('span', { class: 'choice-ico' }, String(n)), h('span', { class: 'choice-lbl' }, n > (top[cfg.level] || 0) ? 'next' : 'level')))));
  },

  next(cfg, player) {
    const k = progressKey(cfg.level);
    const curStage = cfg.curStage || 1;
    return { stage: { ...(cfg.stage || {}), [player.id]: { ...(cfg.stage?.[player.id] || {}), [k]: curStage + 1 } } };
  },

  async start(ctx) {
    const player = ctx.player;
    const top = await highestLevels(player.id);
    const maxUnlocked = (top[ctx.level] || 0) + 1;
    const stage = Math.min(ctx.cfg.stage?.[player.id]?.[progressKey(ctx.level)] || maxUnlocked, maxUnlocked);
    ctx.cfg.curStage = stage;
    ctx.info(`Level ${stage}`);
    const big = ctx.level === 'hard' && Math.min(window.innerWidth, window.innerHeight - 130) >= 640;
    const pz = generate(boardFor(ctx.level, stage, big));
    const { n } = pz;
    const G = makeGrid(n);
    const dotAt = new Map();
    pz.dots.forEach(([a, b], k) => { dotAt.set(a, k); dotAt.set(b, k); });
    const starAt = new Map(pz.stars.map((st) => [st.cell, st.color]));
    let lines = pz.dots.map(() => []);
    let done = pz.dots.map(() => false);
    let active = null;
    const undoStack = [];
    const snapshot = () => { undoStack.push({ lines: lines.map((l) => [...l]), done: [...done] }); if (undoStack.length > 60) undoStack.shift(); };

    const svg = s('svg', { class: 'cp-board sq-board', viewBox: `0 0 ${n} ${n}` });
    const cellsG = s('g'), starsG = s('g'), linesG = s('g'), dotsG = s('g'), fxG = s('g');
    svg.append(cellsG, starsG, linesG, dotsG, fxG);
    for (let i = 0; i < n * n; i++) {
      cellsG.append(s('rect', { x: (i % n) + 0.05, y: Math.floor(i / n) + 0.05, width: 0.9, height: 0.9, rx: 0.16, class: 'cp-cell' }));
    }
    ctx.stage.append(svg);
    const center = (i) => [(i % n) + 0.5, Math.floor(i / n) + 0.5];
    const starPath = (cx, cy, R) => {
      let d = '';
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? R * 0.45 : R;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(3)} ${(cy + r * Math.sin(a)).toFixed(3)}`;
      }
      return d + 'Z';
    };
    const starHit = (st) => lines[st.color].includes(st.cell);

    function draw() {
      starsG.replaceChildren(...pz.stars.map((st) => {
        const [x, y] = center(st.cell);
        return s('path', { d: starPath(x, y, 0.36), fill: COLORS[st.color], stroke: COLORS[st.color], class: 'cp-star' + (starHit(st) ? ' hit' : '') });
      }));
      linesG.replaceChildren(...lines.map((ln, k) => (ln.length > 1
        ? s('polyline', { points: ln.map((i) => center(i).join(',')).join(' '), stroke: COLORS[k], class: 'cp-line' + (done[k] ? ' done' : '') })
        : null)).filter(Boolean));
      dotsG.replaceChildren(...pz.dots.flatMap(([a, b], k) => [a, b].map((i) => {
        const [x, y] = center(i);
        return s('circle', { cx: x, cy: y, r: done[k] ? 0.36 : 0.32, fill: COLORS[k], class: 'cp-dot' + (done[k] ? ' done' : '') });
      })));
    }

    let lastBlock = -1;
    function block(cell) {
      if (cell === lastBlock) return;
      lastBlock = cell;
      const [x, y] = center(cell);
      const t = s('g', { class: 'cp-x' });
      t.append(s('circle', { cx: x, cy: y, r: 0.3 }), s('path', { d: `M${x - 0.12} ${y - 0.12}L${x + 0.12} ${y + 0.12}M${x + 0.12} ${y - 0.12}L${x - 0.12} ${y + 0.12}` }));
      fxG.append(t);
      setTimeout(() => t.remove(), 800);
      sound.wrong();
    }

    const ownerOther = (cell) => lines.findIndex((ln, k) => k !== active && ln.includes(cell));

    function stepTo(cell) {
      const ln = lines[active];
      const last = ln[ln.length - 1];
      if (cell === last) return true;
      if (ln.length > 1 && cell === ln[ln.length - 2]) { ln.pop(); done[active] = false; return true; }
      const at = ln.indexOf(cell);
      if (at >= 0) { ln.length = at + 1; done[active] = false; return true; }
      if (done[active]) return false;
      if (dotAt.has(cell) && dotAt.get(cell) !== active) { block(cell); return false; }
      if (starAt.has(cell) && starAt.get(cell) !== active) { block(cell); return false; }
      if (ownerOther(cell) >= 0) { block(cell); return false; }
      ln.push(cell);
      lastBlock = -1;
      if (dotAt.get(cell) === active) {
        done[active] = true;
        sound.match();
        ctx.move();
        active = null;
        draw();
        checkWin();
        return false;
      }
      return true;
    }

    function checkWin() {
      if (!done.every(Boolean)) return;
      const missing = pz.stars.filter((st) => !starHit(st));
      if (missing.length) {
        toast('star', 'Every star must be crossed by its own colour');
        svg.classList.remove('nudge'); void svg.getBBox(); svg.classList.add('nudge');
        return;
      }
      if (isSolution(G, pz, lines)) ctx.win({ row: { stage }, title: `Level ${stage} complete!`, pills: [h('span', { class: 'pill' }, ico('flag'), `Level ${stage}`)] });
    }

    function moveTo(target) {
      if (active == null || target < 0) return;
      for (let guard = 0; guard < 60 && active != null; guard++) {
        const ln = lines[active];
        const last = ln[ln.length - 1];
        if (last === target) break;
        const lr = Math.floor(last / n), lc = last % n, tr = Math.floor(target / n), tc = target % n;
        const nextCell = Math.abs(tr - lr) >= Math.abs(tc - lc) ? last + Math.sign(tr - lr) * n : last + Math.sign(tc - lc);
        if (!stepTo(nextCell)) break;
      }
      draw();
    }

    function cellAt(e) {
      const r = svg.getBoundingClientRect();
      const c = Math.floor(((e.clientX - r.left) / r.width) * n);
      const rr = Math.floor(((e.clientY - r.top) / r.height) * n);
      if (c < 0 || rr < 0 || c >= n || rr >= n) return -1;
      return rr * n + c;
    }

    svg.addEventListener('pointerdown', (e) => {
      if (ctx.finished) return;
      const cell = cellAt(e);
      if (cell < 0) return;
      e.preventDefault();
      try { svg.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (dotAt.has(cell)) {
        snapshot();
        active = dotAt.get(cell);
        lines[active] = [cell];
        done[active] = false;
        sound.tap();
      } else {
        const k = lines.findIndex((ln, j) => !done[j] && ln.length && ln[ln.length - 1] === cell);
        if (k < 0) return;
        snapshot();
        active = k;
      }
      lastBlock = -1;
      draw();
    });
    svg.addEventListener('pointermove', (e) => { if (active != null) moveTo(cellAt(e)); });
    const end = () => { active = null; };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);

    ctx.tool('undo', 'Undo', () => {
      if (ctx.finished || !undoStack.length) return;
      const u = undoStack.pop();
      lines = u.lines;
      done = u.done;
      draw();
    });
    ctx.tool('rotate-ccw', 'Restart', () => {
      if (ctx.finished) return;
      snapshot();
      lines = pz.dots.map(() => []);
      done = pz.dots.map(() => false);
      draw();
    });
    ctx.tool('lightbulb', `Hint (+${HINT_PENALTY / 1000} seconds)`, () => {
      if (ctx.finished) return;
      // Show one colour's solution, preferring a colour whose star is not crossed yet.
      const need = pz.dots.map((_, k) => k).filter((k) => !done[k] || pz.stars.some((st) => st.color === k && !starHit(st)));
      const k = need.find((x) => pz.stars.some((st) => st.color === x)) ?? need[0];
      if (k == null) return;
      snapshot();
      const sol = pz.solution[k];
      lines.forEach((ln, j) => {
        if (j === k) return;
        const cut = ln.findIndex((c) => sol.includes(c));
        if (cut >= 0) { ln.length = cut; done[j] = false; }
      });
      lines[k] = [...sol];
      done[k] = true;
      ctx.move();
      ctx.penalty(HINT_PENALTY);
      draw();
      checkWin();
    });

    draw();
    return {};
  },
};
