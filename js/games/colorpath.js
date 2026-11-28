// Color Path: join each pair of same-coloured dots with a line. Lines may not touch other dots,
// rocks or other lines. Boards are made by carving random non-touching paths, so every board
// has at least one solution.
import { sound } from '../core/sound.js';
import { rand } from './common/shell.js';

const LEVELS = {
  easy: { n: 5, pairs: 3, rocks: 0 },
  medium: { n: 6, pairs: 5, rocks: 2 },
  hard: { n: 7, pairs: 7, rocks: 4 },
};
const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#f97316', '#ec4899', '#14b8a6'];
const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

export function generate(n, pairs, rocks) {
  const nbrs = (i) => {
    const r = Math.floor(i / n), c = i % n, out = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  };
  const dist = (a, b) => Math.abs(Math.floor(a / n) - Math.floor(b / n)) + Math.abs((a % n) - (b % n));
  for (let attempt = 0; attempt < 400; attempt++) {
    const grid = Array(n * n).fill(-1);
    const paths = [];
    for (let k = 0; k < pairs; k++) {
      let ok = false;
      for (let tries = 0; tries < 60 && !ok; tries++) {
        const free = grid.map((v, i) => (v < 0 ? i : -1)).filter((i) => i >= 0);
        if (!free.length) break;
        const path = [free[rand(free.length)]];
        const want = 3 + rand(n);
        let dir = null;
        while (path.length < want) {
          const last = path[path.length - 1];
          const opts = nbrs(last).filter((j) => grid[j] < 0 && !path.includes(j)
            && nbrs(j).every((q) => q === last || !path.includes(q))); // keep the path from touching itself
          if (!opts.length) break;
          const straight = dir != null && opts.includes(last + dir) && Math.random() < 0.5 ? last + dir : null;
          const next = straight ?? opts[rand(opts.length)];
          dir = next - last;
          path.push(next);
        }
        if (path.length >= 3 && dist(path[0], path[path.length - 1]) >= 2) {
          path.forEach((i) => { grid[i] = k; });
          paths.push(path);
          ok = true;
        }
      }
      if (!ok) break;
    }
    if (paths.length < pairs) continue;
    const free = grid.map((v, i) => (v < 0 ? i : -1)).filter((i) => i >= 0).sort(() => Math.random() - 0.5);
    return { dots: paths.map((p) => [p[0], p[p.length - 1]]), rocks: free.slice(0, rocks), paths };
  }
  return null;
}

export default {
  id: 'colorpath',
  name: 'Color Path',
  icon: 'g-colorpath',
  colors: ['#ec4899', '#8b5cf6'],
  how: [['hand', 'Draw from a dot'], ['link', 'to the same colour'], ['ban', "Don't cross lines"], ['timer', 'Be quick!']],
  defaults: { level: 'easy' },

  start(ctx) {
    const cfg = LEVELS[ctx.level] || LEVELS.easy;
    let pz = null;
    for (let p = cfg.pairs; !pz && p >= 2; p--) pz = generate(cfg.n, p, cfg.rocks);
    const { n } = cfg;
    const dotAt = new Map(); // cell -> colour
    pz.dots.forEach(([a, b], k) => { dotAt.set(a, k); dotAt.set(b, k); });
    const rockSet = new Set(pz.rocks);
    let lines = pz.dots.map(() => []);
    let done = pz.dots.map(() => false);
    let active = null;

    const svg = s('svg', { class: 'cp-board sq-board', viewBox: `0 0 ${n} ${n}` });
    const cellsG = s('g'), linesG = s('g'), dotsG = s('g'), fxG = s('g');
    svg.append(cellsG, linesG, dotsG, fxG);
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = Math.floor(i / n);
      cellsG.append(s('rect', { x: x + 0.04, y: y + 0.04, width: 0.92, height: 0.92, rx: 0.16, class: 'cp-cell' }));
      if (rockSet.has(i)) {
        // rock / blocked cell
        cellsG.append(s('rect', { x: x + 0.14, y: y + 0.14, width: 0.72, height: 0.72, rx: 0.18, class: 'cp-rock' }));
        cellsG.append(s('path', { d: `M${x + 0.3} ${y + 0.3}L${x + 0.7} ${y + 0.7}M${x + 0.7} ${y + 0.3}L${x + 0.3} ${y + 0.7}`, class: 'cp-rock-x' }));
      }
    }
    ctx.stage.append(svg);
    const center = (i) => [(i % n) + 0.5, Math.floor(i / n) + 0.5];

    function draw() {
      linesG.replaceChildren(...lines.map((ln, k) => (ln.length > 1
        ? s('polyline', { points: ln.map((i) => center(i).join(',')).join(' '), stroke: COLORS[k], class: 'cp-line' + (done[k] ? ' done' : '') })
        : null)).filter(Boolean));
      dotsG.replaceChildren(...pz.dots.flatMap(([a, b], k) => [a, b].map((i) => {
        const [x, y] = center(i);
        return s('circle', { cx: x, cy: y, r: done[k] ? 0.36 : 0.32, fill: COLORS[k], class: 'cp-dot' + (done[k] ? ' done' : '') });
      })));
    }

    const owner = (cell) => lines.findIndex((ln, k) => k !== active && ln.includes(cell));

    function fail(cell) {
      const [x, y] = center(cell);
      const t = s('g', { class: 'cp-x' });
      t.append(s('circle', { cx: x, cy: y, r: 0.34 }), s('path', { d: `M${x - 0.14} ${y - 0.14}L${x + 0.14} ${y + 0.14}M${x + 0.14} ${y - 0.14}L${x - 0.14} ${y + 0.14}` }));
      fxG.append(t);
      setTimeout(() => t.remove(), 900);
      lines[active] = [];
      done[active] = false;
      active = null;
      ctx.fail();
      ctx.move();
      draw();
    }

    function cellAt(e) {
      const r = svg.getBoundingClientRect();
      const c = Math.floor(((e.clientX - r.left) / r.width) * n);
      const rr = Math.floor(((e.clientY - r.top) / r.height) * n);
      if (c < 0 || rr < 0 || c >= n || rr >= n) return -1;
      return rr * n + c;
    }

    function stepTo(cell) {
      const ln = lines[active];
      const last = ln[ln.length - 1];
      if (cell === last) return true;
      if (ln.length > 1 && cell === ln[ln.length - 2]) { ln.pop(); done[active] = false; return true; }
      const at = ln.indexOf(cell);
      if (at >= 0) { ln.length = at + 1; done[active] = false; return true; }
      if (done[active]) return false; // finished line: only backtracking allowed
      if (rockSet.has(cell)) { fail(cell); return false; }
      if (dotAt.has(cell)) {
        if (dotAt.get(cell) !== active) { fail(cell); return false; }
        ln.push(cell);
        done[active] = true;
        sound.match();
        ctx.move();
        active = null;
        draw();
        if (done.every(Boolean)) ctx.win();
        return false;
      }
      if (owner(cell) >= 0) { fail(cell); return false; }
      ln.push(cell);
      return true;
    }

    function moveTo(target) {
      if (active == null || target < 0) return;
      // walk one cell at a time so fast moves don't skip cells
      for (let guard = 0; guard < 50 && active != null; guard++) {
        const ln = lines[active];
        const last = ln[ln.length - 1];
        if (last === target) break;
        const lr = Math.floor(last / n), lc = last % n, tr = Math.floor(target / n), tc = target % n;
        const next = Math.abs(tr - lr) >= Math.abs(tc - lc) ? last + Math.sign(tr - lr) * n : last + Math.sign(tc - lc);
        if (!stepTo(next)) break;
      }
      draw();
    }

    svg.addEventListener('pointerdown', (e) => {
      if (ctx.finished) return;
      const cell = cellAt(e);
      if (cell < 0) return;
      e.preventDefault();
      try { svg.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (dotAt.has(cell)) {
        active = dotAt.get(cell);
        lines[active] = [cell];
        done[active] = false;
        sound.tap();
      } else {
        const k = lines.findIndex((ln, j) => !done[j] && ln.length && ln[ln.length - 1] === cell);
        if (k < 0) return;
        active = k;
      }
      draw();
    });
    svg.addEventListener('pointermove', (e) => { if (active != null) moveTo(cellAt(e)); });
    const end = () => { active = null; };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);

    ctx.tool('rotate-ccw', 'Clear lines', () => {
      if (ctx.finished) return;
      lines = pz.dots.map(() => []);
      done = pz.dots.map(() => false);
      draw();
    });

    draw();
    return {};
  },
};
