// One Stroke: draw the whole shape in one line, never going over the same line twice.
// You may lift your finger and carry on from the glowing dot, which still makes one line.
import { sound } from '../core/sound.js';
import { harder } from './common/shell.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

const ring = (k, r, a0, cx = 2, cy = 2) => Array.from({ length: k }, (_, i) => {
  const a = ((a0 + (360 / k) * i) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const cycle = (k, off = 0) => Array.from({ length: k }, (_, i) => [off + i, off + ((i + 1) % k)]);

// Shapes on a 0..4 grid. pts = corners, edges = pairs of corner indexes.
const SHAPES = {
  easy: [
    { name: 'triangle', pts: [[2, 0.4], [3.8, 3.6], [0.2, 3.6]], edges: cycle(3) },
    { name: 'square', pts: [[0.5, 0.5], [3.5, 0.5], [3.5, 3.5], [0.5, 3.5]], edges: cycle(4) },
    { name: 'zigzag', pts: [[0.2, 0.8], [1.1, 3.4], [2, 0.8], [2.9, 3.4], [3.8, 0.8]], edges: [[0, 1], [1, 2], [2, 3], [3, 4]] },
    { name: 'pentagon-house', pts: [[0.5, 1.8], [2, 0.3], [3.5, 1.8], [3.5, 3.7], [0.5, 3.7]], edges: cycle(5) },
    { name: 'square-diagonal', pts: [[0.5, 0.5], [3.5, 0.5], [3.5, 3.5], [0.5, 3.5]], edges: [...cycle(4), [0, 2]] },
    { name: 'diamond', pts: [[2, 0.2], [3.8, 2], [2, 3.8], [0.2, 2]], edges: [...cycle(4), [0, 2]] },
  ],
  medium: [
    { name: 'house', pts: [[0.5, 3.7], [3.5, 3.7], [3.5, 1.8], [0.5, 1.8], [2, 0.3]], edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3], [3, 4], [2, 4]] },
    { name: 'bow-tie', pts: [[0.3, 0.6], [0.3, 3.4], [2, 2], [3.7, 0.6], [3.7, 3.4]], edges: [[0, 1], [1, 2], [2, 0], [3, 4], [4, 2], [2, 3]] },
    { name: 'star', pts: ring(5, 1.9, -90, 2, 2.15), edges: [[0, 2], [2, 4], [4, 1], [1, 3], [3, 0]] },
    { name: 'two-boxes', pts: [[0.3, 1], [2, 1], [3.7, 1], [3.7, 3], [2, 3], [0.3, 3]], edges: [...cycle(6), [1, 4]] },
    { name: 'triforce', pts: [[2, 0.3], [3.8, 3.6], [0.2, 3.6], [2.9, 1.95], [2, 3.6], [1.1, 1.95]],
      edges: [[0, 3], [3, 1], [1, 4], [4, 2], [2, 5], [5, 0], [3, 4], [4, 5], [5, 3]] },
    { name: 'hexagon-line', pts: [...ring(6, 1.9, 0), [2, 2]], edges: [...cycle(6), [0, 6], [6, 3]] },
  ],
  hard: [
    { name: 'envelope', pts: [[0.3, 1.4], [3.7, 1.4], [3.7, 3.7], [0.3, 3.7], [2, 2.55], [2, 0.2]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4], [0, 5], [5, 1]] },
    { name: 'gem', pts: [[1, 1.2], [3, 1.2], [3, 2.8], [1, 2.8], [2, 2], [2, 0.1], [2, 3.9]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4], [0, 5], [5, 1], [2, 6], [6, 3]] },
    { name: 'fish', pts: [[1.2, 2], [2.6, 0.8], [3.9, 2], [2.6, 3.2], [0.1, 1], [0.1, 3]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [4, 5], [5, 0], [0, 2]] },
    { name: 'pentagon-star', pts: ring(5, 1.9, -90, 2, 2.15), edges: [...cycle(5), [0, 2], [2, 4], [4, 1], [1, 3], [3, 0]] },
    { name: 'hexagram', pts: [...ring(6, 1.95, -90), ...ring(6, 1.95 / Math.sqrt(3), -60)],
      edges: [...Array.from({ length: 6 }, (_, k) => [[k, 6 + k], [k, 6 + ((k + 5) % 6)]]).flat(), ...cycle(6, 6).map(([a, b]) => [a, b > 11 ? b - 6 : b])] },
  ],
};

// Keep only shapes that can really be drawn in one stroke (0 or 2 odd corners).
const oddCorners = (sh) => {
  const deg = sh.pts.map(() => 0);
  sh.edges.forEach(([a, b]) => { deg[a]++; deg[b]++; });
  return deg.map((d, i) => (d % 2 ? i : -1)).filter((i) => i >= 0);
};
for (const lvl of Object.keys(SHAPES)) {
  SHAPES[lvl] = SHAPES[lvl].filter((sh) => {
    const ok = oddCorners(sh).length === 0 || oddCorners(sh).length === 2;
    if (!ok) console.warn('One Stroke: shape cannot be drawn in one stroke:', sh.name);
    return ok;
  });
}

export default {
  id: 'onestroke',
  name: 'One Stroke',
  icon: 'g-onestroke',
  colors: ['#f59e0b', '#ef4444'],
  how: [['hand', 'Draw the shape in one line'], ['ban', 'No line twice'], ['timer', 'Be quick!']],
  defaults: { level: 'easy', shape: { easy: 0, medium: 0, hard: 0 } },
  next(cfg) {
    const idx = { easy: 0, medium: 0, hard: 0, ...(cfg.shape || {}) };
    const i = idx[cfg.level] + 1;
    if (i < SHAPES[cfg.level].length || cfg.level === 'hard') {
      idx[cfg.level] = i % SHAPES[cfg.level].length;
      return { shape: idx };
    }
    idx[cfg.level] = 0;
    return { level: harder(cfg.level), shape: idx };
  },

  start(ctx) {
    const list = SHAPES[ctx.level] || SHAPES.easy;
    const sh = list[(ctx.cfg.shape?.[ctx.level] || 0) % list.length];
    const odd = oddCorners(sh);
    const used = new Set();
    let path = []; // corner indexes visited
    let order = []; // edge indexes in drawing order
    let drawing = false;
    let lastBad = -1;

    const svg = s('svg', { class: 'os-board sq-board', viewBox: '-0.4 -0.4 4.8 4.8' });
    const baseG = s('g'), doneG = s('g'), live = s('line', { class: 'os-live' }), dotsG = s('g');
    svg.append(baseG, doneG, live, dotsG);
    const edgeEls = sh.edges.map(([a, b]) => {
      const l = s('line', { x1: sh.pts[a][0], y1: sh.pts[a][1], x2: sh.pts[b][0], y2: sh.pts[b][1], class: 'os-edge' });
      baseG.append(l);
      return l;
    });
    const dotEls = sh.pts.map(([x, y], i) => {
      const c = s('circle', { cx: x, cy: y, r: 0.2, class: 'os-dot' + (ctx.level === 'easy' && odd.includes(i) ? ' start' : '') });
      dotsG.append(c);
      return c;
    });
    ctx.stage.append(svg);

    const cur = () => path[path.length - 1];
    function paint() {
      edgeEls.forEach((l, i) => l.classList.toggle('used', used.has(i)));
      dotEls.forEach((c, i) => c.classList.toggle('current', i === cur()));
      doneG.replaceChildren();
    }

    function toSvg(e) {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      return [p.x, p.y];
    }
    const near = ([x, y]) => {
      let best = -1, bd = 0.42;
      sh.pts.forEach(([px, py], i) => { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    const edgeBetween = (a, b, free) => sh.edges.findIndex(([x, y], i) => ((x === a && y === b) || (x === b && y === a)) && (free ? !used.has(i) : true));

    function stuck() {
      ctx.fail();
      svg.classList.add('stuck');
      ctx.later(() => { svg.classList.remove('stuck'); reset(); }, 1200);
    }

    function reset() {
      used.clear(); path = []; order = []; drawing = false;
      live.setAttribute('visibility', 'hidden');
      paint();
    }

    function goTo(v) {
      const a = cur();
      const e = edgeBetween(a, v, true);
      if (e < 0) {
        if (edgeBetween(a, v, false) >= 0 && lastBad !== v) { // that line is already drawn
          lastBad = v;
          ctx.fail();
          const l = edgeEls[edgeBetween(a, v, false)];
          l.classList.remove('bad'); void l.getBBox(); l.classList.add('bad');
        }
        return;
      }
      lastBad = -1;
      used.add(e);
      order.push(e);
      path.push(v);
      ctx.move();
      sound.good(used.size);
      paint();
      if (used.size === sh.edges.length) {
        drawing = false;
        live.setAttribute('visibility', 'hidden');
        svg.classList.add('solved');
        ctx.win();
      } else if (!sh.edges.some(([x, y], i) => !used.has(i) && (x === v || y === v))) {
        drawing = false;
        live.setAttribute('visibility', 'hidden');
        stuck();
      }
    }

    svg.addEventListener('pointerdown', (e) => {
      if (ctx.finished || svg.classList.contains('stuck')) return;
      e.preventDefault();
      const v = near(toSvg(e));
      if (!path.length || !used.size) {
        if (v < 0) return;
        path = [v];
      } else if (v !== cur()) {
        const c = dotEls[cur()];
        c.classList.remove('hint'); void c.getBBox(); c.classList.add('hint');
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

    ctx.tool('undo', 'Undo', () => {
      if (ctx.finished || !order.length) return;
      used.delete(order.pop());
      path.pop();
      if (!order.length && path.length === 1) path = [];
      paint();
    });
    ctx.tool('rotate-ccw', 'Restart', () => { if (!ctx.finished) reset(); });

    live.setAttribute('visibility', 'hidden');
    paint();
    return {};
  },
};
