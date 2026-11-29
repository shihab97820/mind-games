// Puzzle → Jigsaw mode: a picture cut into pieces (rows × columns chosen to fit the picture's
// shape). Drag each piece onto the board; it snaps into place when dropped near its spot.
import { h, ico } from '../../core/ui.js';
import { sound } from '../../core/sound.js';
import { shuffle, panel, choice, switchRow, numberInput } from '../common/shell.js';
import { picturePanel, fitImage } from '../common/pictures.js';

export const PIECE_CHIPS = [4, 6, 8, 10, 12, 16, 20, 25, 30];
export const PIECES_MIN = 4;
export const PIECES_MAX = 100;
const GOOD = Math.log(1.5) + 1e-9; // pieces may be at most 1.5× wider than tall (or the other way round)

/** Best rows × columns for exactly n pieces on a picture with this width/height ratio. */
function bestGrid(n, aspect) {
  let best = null;
  for (let rows = 2; rows <= n / 2; rows++) {
    if (n % rows) continue;
    const cols = n / rows;
    const score = Math.abs(Math.log((aspect * rows) / cols)); // 0 = square pieces
    if (!best || score < best.score) best = { rows, cols, score };
  }
  return best;
}

/** The piece count to really use: the wanted one, or the nearest one that makes a good grid. */
export function planGrid(want, aspect) {
  want = Math.max(PIECES_MIN, Math.min(PIECES_MAX, Math.round(want)));
  for (let d = 0; d <= PIECES_MAX; d++) {
    for (const n of d ? [want + d, want - d] : [want]) {
      if (n < PIECES_MIN || n > PIECES_MAX) continue;
      const g = bestGrid(n, aspect);
      if (g && g.score <= GOOD) return { n, rows: g.rows, cols: g.cols };
    }
  }
  return { n: 4, rows: 2, cols: 2 };
}

export default {
  label: 'Jigsaw',
  icon: 'm-jigsaw',
  levels: [],
  how: [['move', 'Drag the pieces'], ['image', 'Make the picture'], ['timer', 'Be quick!']],
  defaults: { pieces: 6, picture: 'builtin:farm', ghost: true },
  variant: (cfg) => cfg.used || cfg.pieces,
  record: { kind: 'time', key: (r) => `jigsaw|${r.variant}`, label: (r) => `${r.variant} pieces` },
  next(cfg) {
    const bigger = PIECE_CHIPS.find((n) => n > (cfg.used || cfg.pieces)) || Math.min(PIECES_MAX, (cfg.used || cfg.pieces) + 10);
    return { pieces: bigger };
  },

  async settings({ cfg, set }) {
    const img = await fitImage(cfg.picture);
    const plan = planGrid(cfg.pieces, img.w / img.h);
    return [
      await picturePanel(cfg.picture, (src) => set({ picture: src })),
      panel('g-puzzle', 'Pieces',
        h('div', { class: 'choice-grid nums' }, PIECE_CHIPS.map((p) =>
          choice({ icon: String(p), label: 'pieces', on: cfg.pieces === p, cls: 'num-choice', onClick: () => set({ pieces: p }) }))),
        numberInput({ value: cfg.pieces, min: PIECES_MIN, max: PIECES_MAX, label: 'Number of pieces', onChange: (v) => set({ pieces: v }) }),
        h('p', { class: 'note' }, ico('grid'), plan.n === cfg.pieces
          ? `${plan.n} pieces (${plan.cols} x ${plan.rows})`
          : `Using ${plan.n} pieces (${plan.cols} x ${plan.rows})`)),
      h('div', { class: 'panel switches' },
        switchRow('eye', 'Show faint picture on the board', cfg.ghost, (v) => set({ ghost: v }))),
    ];
  },

  async start(ctx) {
    const img = await fitImage(ctx.cfg.picture);
    const aspect = img.w / img.h;
    const plan = planGrid(ctx.cfg.pieces, aspect);
    ctx.cfg.used = plan.n;
    const { rows, cols } = plan;
    ctx.preview(img.url);
    ctx.info(`${plan.n} pieces`);

    const area = h('div', { class: 'jig-area' });
    const board = h('div', { class: 'jig-board' }, ctx.cfg.ghost ? h('img', { class: 'jig-ghost', src: img.url, alt: '' }) : null);
    area.append(board);
    ctx.stage.append(area);

    let L = null; // current layout
    let z = 10;
    const pieces = shuffle([...Array(plan.n).keys()]).map((i) => {
      const el = h('div', { class: 'jig-piece', style: `background-image:url(${img.url})` });
      const p = { i, r: Math.floor(i / cols), c: i % cols, el, locked: false, fx: null, fy: null };
      el.addEventListener('pointerdown', (e) => grab(p, e));
      area.append(el);
      return p;
    });

    function layout() {
      const W = area.clientWidth, H = area.clientHeight;
      if (!W || !H) return;
      const pad = 10;
      const land = W > H * 1.1;
      // Largest board that still leaves the tray (rest of the screen) room for the loose pieces.
      let Bw = land ? Math.min(W * 0.62, (H - pad * 2) * aspect) : Math.min(W - pad * 2, H * 0.58 * aspect);
      for (let k = 0; k < 40; k++) {
        const Bh = Bw / aspect;
        const trayArea = land ? (W - Bw - pad * 3) * (H - pad * 2) : (W - pad * 2) * (H - Bh - pad * 3);
        if (trayArea >= Bw * Bh * 0.75) break;
        Bw *= 0.96;
      }
      Bw = Math.floor(Bw);
      const Bh = Math.floor(Bw / aspect);
      const pw = Bw / cols, ph = Bh / rows;
      const bx = land ? pad : (W - Bw) / 2;
      const by = land ? (H - Bh) / 2 : pad;
      const tray = land
        ? { x: bx + Bw + pad * 2, y: pad, w: W - Bw - pad * 4, h: H - pad * 2 }
        : { x: pad, y: by + Bh + pad * 2, w: W - pad * 2, h: H - Bh - pad * 4 };
      L = { W, H, Bw, Bh, pw, ph, bx, by };
      Object.assign(board.style, { left: bx + 'px', top: by + 'px', width: Bw + 'px', height: Bh + 'px', backgroundSize: `${pw}px ${ph}px` });
      pieces.forEach((p, k) => {
        Object.assign(p.el.style, { width: pw + 'px', height: ph + 'px', backgroundSize: `${Bw}px ${Bh}px`, backgroundPosition: `${-p.c * pw}px ${-p.r * ph}px` });
        if (p.locked) return setPos(p, bx + p.c * pw, by + p.r * ph);
        if (p.fx == null) { // first layout: spread pieces over the tray
          const tc = Math.max(1, Math.floor(tray.w / (pw * 1.05)));
          const tr = Math.max(1, Math.ceil(pieces.length / tc));
          const col = k % tc, row = Math.floor(k / tc) % tr;
          p.fx = (tray.x + (tc > 1 ? col / (tc - 1) : 0.5) * Math.max(0, tray.w - pw) + (Math.random() - 0.5) * pw * 0.2) / W;
          p.fy = (tray.y + (tr > 1 ? row / (tr - 1) : 0.5) * Math.max(0, tray.h - ph) + (Math.random() - 0.5) * ph * 0.2) / H;
        }
        setPos(p, p.fx * W, p.fy * H);
      });
    }

    function setPos(p, x, y) {
      x = Math.max(0, Math.min(L.W - L.pw, x));
      y = Math.max(0, Math.min(L.H - L.ph, y));
      p.el.style.left = x + 'px';
      p.el.style.top = y + 'px';
      return [x, y];
    }

    function grab(p, e) {
      if (p.locked || ctx.finished || !L) return;
      e.preventDefault();
      const el = p.el;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      el.classList.add('drag');
      el.style.zIndex = ++z;
      sound.flip();
      const rect = area.getBoundingClientRect();
      const ox = e.clientX - rect.left - parseFloat(el.style.left);
      const oy = e.clientY - rect.top - parseFloat(el.style.top);
      const move = (ev) => setPos(p, ev.clientX - rect.left - ox, ev.clientY - rect.top - oy);
      const up = (ev) => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.classList.remove('drag');
        const [x, y] = setPos(p, ev.clientX - rect.left - ox, ev.clientY - rect.top - oy);
        const tx = L.bx + p.c * L.pw, ty = L.by + p.r * L.ph;
        ctx.move();
        if (Math.hypot(x - tx, y - ty) < Math.min(L.pw, L.ph) * 0.38) {
          p.locked = true;
          el.classList.add('locked');
          el.style.zIndex = 1;
          setPos(p, tx, ty);
          sound.match();
          if (pieces.every((q) => q.locked)) {
            board.classList.add('solved');
            ctx.win({ variant: plan.n, pills: [h('span', { class: 'pill' }, ico('g-puzzle'), `${plan.n} pieces`)] });
          }
        } else {
          p.fx = x / L.W;
          p.fy = y / L.H;
        }
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    }

    ctx.onResize(layout);
    return {};
  },
};
