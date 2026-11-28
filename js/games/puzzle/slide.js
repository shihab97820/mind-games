// Puzzle → Slide mode: tiles in a grid with one gap. Tap a tile in the gap's row or column to
// slide it. Shuffles are made by random legal moves from the solved board, so they are always solvable.
import { h } from '../../core/ui.js';
import { sound } from '../../core/sound.js';
import { rand, panel, choice } from '../common/shell.js';
import { picturePanel, squareUrl } from '../common/pictures.js';

const SIZES = { easy: 3, medium: 4, hard: 5 };
const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];

export default {
  label: 'Slide',
  icon: 'm-slide',
  how: [['hand', 'Tap a tile next to the gap'], ['m-slide', 'Put the tiles back in order'], ['timer', 'Be quick!']],
  defaults: { level: 'easy', kind: 'numbers', picture: 'builtin:farm' },
  variant: (cfg) => cfg.kind,

  async settings({ cfg, set }) {
    return [
      panel('m-slide', 'Tiles', h('div', { class: 'choice-grid two' },
        choice({ icon: '1️⃣', label: 'Numbers', on: cfg.kind === 'numbers', onClick: () => set({ kind: 'numbers' }) }),
        choice({ icon: 'image', label: 'Picture', on: cfg.kind === 'picture', onClick: () => set({ kind: 'picture' }) }))),
      cfg.kind === 'picture' ? await picturePanel(cfg.picture, (src) => set({ picture: src })) : null,
    ];
  },

  async start(ctx) {
    const n = SIZES[ctx.level] || 3;
    const N = n * n;
    const pic = ctx.cfg.kind === 'picture' ? await squareUrl(ctx.cfg.picture) : null;
    if (pic) ctx.preview(pic);

    // board[pos] = tile number (0..N-2), or -1 for the gap
    const board = [...Array(N).keys()].map((i) => (i === N - 1 ? -1 : i));
    let gap = N - 1;
    const adj = (p) => {
      const r = Math.floor(p / n), c = p % n, out = [];
      if (r > 0) out.push(p - n);
      if (r < n - 1) out.push(p + n);
      if (c > 0) out.push(p - 1);
      if (c < n - 1) out.push(p + 1);
      return out;
    };
    const solved = () => board.every((t, i) => t === (i === N - 1 ? -1 : i));
    do {
      let prev = -1;
      for (let k = 0; k < N * 30; k++) {
        const opts = adj(gap).filter((p) => p !== prev);
        const p = opts[rand(opts.length)];
        board[gap] = board[p];
        board[p] = -1;
        prev = gap;
        gap = p;
      }
    } while (solved());

    const frame = h('div', { class: 'slide-board sq-board', style: `--n:${n}` });
    const tiles = [];
    for (let t = 0; t < N - 1; t++) {
      const r = Math.floor(t / n), c = t % n;
      const inner = pic
        ? h('span', { class: 'tile-in pic', style: `background-image:url(${pic});background-position:${(c / (n - 1)) * 100}% ${(r / (n - 1)) * 100}%` },
          h('span', { class: 'tile-num' }, String(t + 1)))
        : h('span', { class: 'tile-in', style: `color:${COLORS[t % COLORS.length]}` }, String(t + 1));
      tiles[t] = h('button', { type: 'button', class: 'tile', 'aria-label': `Tile ${t + 1}`, onclick: () => tap(t) }, inner);
    }
    frame.append(...tiles);
    ctx.stage.append(frame);

    function place() {
      board.forEach((t, p) => {
        if (t < 0) return;
        tiles[t].style.setProperty('--x', p % n);
        tiles[t].style.setProperty('--y', Math.floor(p / n));
        tiles[t].classList.toggle('home', t === p);
      });
    }

    function tap(t) {
      if (ctx.finished) return;
      const p = board.indexOf(t);
      const sameRow = Math.floor(p / n) === Math.floor(gap / n);
      const sameCol = p % n === gap % n;
      if (!sameRow && !sameCol) { tiles[t].classList.remove('nope'); void tiles[t].offsetWidth; tiles[t].classList.add('nope'); return; }
      const step = sameRow ? (p > gap ? 1 : -1) : (p > gap ? n : -n);
      while (gap !== p) {
        const next = gap + step;
        board[gap] = board[next];
        board[next] = -1;
        gap = next;
      }
      sound.flip();
      ctx.move();
      place();
      if (solved()) {
        const last = h('span', { class: 'tile last', style: `--x:${n - 1};--y:${n - 1}` },
          pic ? h('span', { class: 'tile-in pic', style: `background-image:url(${pic});background-position:100% 100%` })
            : h('span', { class: 'tile-in', style: `color:${COLORS[(N - 1) % COLORS.length]}` }, String(N)));
        frame.append(last);
        frame.classList.add('solved');
        ctx.win();
      }
    }

    place();
    return {};
  },
};
