// Puzzle → Jigsaw mode: a picture cut into square pieces. Drag each piece onto the board;
// it snaps into place when dropped near its spot.
import { h } from '../../core/ui.js';
import { sound } from '../../core/sound.js';
import { shuffle, panel, choice, switchRow } from '../common/shell.js';
import { picturePanel, squareUrl } from '../common/pictures.js';

const LEVEL_PIECES = { easy: 4, medium: 9, hard: 16 };
const PIECE_OPTIONS = [4, 9, 16, 25, 36];

export default {
  label: 'Jigsaw',
  icon: 'm-jigsaw',
  how: [['move', 'Drag the pieces'], ['image', 'Make the picture'], ['timer', 'Be quick!']],
  defaults: { level: 'easy', pieces: 4, picture: 'builtin:farm', ghost: true },
  onLevel: (id) => ({ pieces: LEVEL_PIECES[id] }),
  variant: (cfg) => cfg.pieces,

  async settings({ cfg, set }) {
    return [
      await picturePanel(cfg.picture, (src) => set({ picture: src })),
      panel('g-puzzle', 'Pieces', h('div', { class: 'choice-grid nums' }, PIECE_OPTIONS.map((p) =>
        choice({ icon: String(p), label: 'pieces', on: cfg.pieces === p, cls: 'num-choice', onClick: () => set({ pieces: p }) })))),
      h('div', { class: 'panel switches' },
        switchRow('eye', 'Show faint picture on the board', cfg.ghost, (v) => set({ ghost: v }))),
    ];
  },

  async start(ctx) {
    const n = Math.round(Math.sqrt(ctx.cfg.pieces || LEVEL_PIECES[ctx.level] || 4));
    const url = await squareUrl(ctx.cfg.picture);
    ctx.preview(url);

    const area = h('div', { class: 'jig-area' });
    const board = h('div', { class: 'jig-board' }, ctx.cfg.ghost ? h('img', { class: 'jig-ghost', src: url, alt: '' }) : null);
    area.append(board);
    ctx.stage.append(area);

    let L = null; // current layout
    let z = 10;
    const pieces = shuffle([...Array(n * n).keys()]).map((i) => {
      const el = h('div', { class: 'jig-piece', style: `background-image:url(${url})` });
      const p = { i, r: Math.floor(i / n), c: i % n, el, locked: false, fx: null, fy: null };
      el.addEventListener('pointerdown', (e) => grab(p, e));
      area.append(el);
      return p;
    });

    function layout() {
      const W = area.clientWidth, H = area.clientHeight;
      if (!W || !H) return;
      const pad = 8;
      const land = W > H * 1.1;
      // Board side S chosen so the tray (the rest of the screen) can hold about all the pieces:
      // S² ≈ (long side − S) × short side × k
      const long = land ? W : H, short = land ? H : W, k = 0.6;
      const fit = (-short * k + Math.sqrt(short * short * k * k + 4 * long * short * k)) / 2;
      const S = Math.floor(Math.min(short - pad * 2, fit, long * 0.6));
      const ps = S / n;
      const bx = land ? pad : (W - S) / 2;
      const by = land ? (H - S) / 2 : pad;
      const tray = land
        ? { x: bx + S + pad * 2, y: pad, w: W - S - pad * 4, h: H - pad * 2 }
        : { x: pad, y: by + S + pad * 2, w: W - pad * 2, h: H - S - pad * 4 };
      L = { W, H, S, ps, bx, by, tray };
      Object.assign(board.style, { left: bx + 'px', top: by + 'px', width: S + 'px', height: S + 'px', backgroundSize: `${ps}px ${ps}px` });
      pieces.forEach((p, k) => {
        Object.assign(p.el.style, { width: ps + 'px', height: ps + 'px', backgroundSize: `${S}px ${S}px`, backgroundPosition: `${-p.c * ps}px ${-p.r * ps}px` });
        if (p.locked) return setPos(p, bx + p.c * ps, by + p.r * ps);
        if (p.fx == null) { // first layout: spread pieces over the tray
          const cols = Math.max(1, Math.floor(tray.w / (ps * 1.05)));
          const rows = Math.max(1, Math.ceil(pieces.length / cols));
          const col = k % cols, row = Math.floor(k / cols) % rows;
          p.fx = (tray.x + (cols > 1 ? col / (cols - 1) : 0.5) * Math.max(0, tray.w - ps) + (Math.random() - 0.5) * ps * 0.2) / W;
          p.fy = (tray.y + (rows > 1 ? row / (rows - 1) : 0.5) * Math.max(0, tray.h - ps) + (Math.random() - 0.5) * ps * 0.2) / H;
        }
        setPos(p, p.fx * W, p.fy * H);
      });
    }

    function setPos(p, x, y) {
      x = Math.max(0, Math.min(L.W - L.ps, x));
      y = Math.max(0, Math.min(L.H - L.ps, y));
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
        const tx = L.bx + p.c * L.ps, ty = L.by + p.r * L.ps;
        ctx.move();
        if (Math.hypot(x - tx, y - ty) < L.ps * 0.38) {
          p.locked = true;
          el.classList.add('locked');
          el.style.zIndex = 1;
          setPos(p, tx, ty);
          sound.match();
          if (pieces.every((q) => q.locked)) { board.classList.add('solved'); ctx.win(); }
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
