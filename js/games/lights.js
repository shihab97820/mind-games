// Lights Out: tapping a light toggles it and its 4 neighbours. Turn every light off.
// Puzzles are made by pressing random lights on an all-off board, so they are always solvable,
// and the set of presses still needed is tracked for the hint button.
import { h } from '../core/ui.js';
import { sound } from '../core/sound.js';
import { rand } from './common/shell.js';

const SIZES = { easy: 3, medium: 4, hard: 5 };
const PRESSES = { easy: [3, 4], medium: [5, 7], hard: [8, 11] };

export default {
  id: 'lights',
  name: 'Lights Out',
  icon: '💡',
  colors: ['#facc15', '#f97316'],
  how: [['👆', 'Tap a light'], ['💡', 'Turn ALL lights off']],
  defaults: { level: 'easy' },

  start(ctx) {
    const n = SIZES[ctx.level] || 3;
    const N = n * n;
    const neighbours = (i) => {
      const r = Math.floor(i / n), c = i % n;
      const out = [i];
      if (r > 0) out.push(i - n);
      if (r < n - 1) out.push(i + n);
      if (c > 0) out.push(i - 1);
      if (c < n - 1) out.push(i + 1);
      return out;
    };

    let on, need;
    const [lo, hi] = PRESSES[ctx.level] || PRESSES.easy;
    do {
      on = Array(N).fill(false);
      need = Array(N).fill(false);
      const cells = [...Array(N).keys()].sort(() => Math.random() - 0.5).slice(0, lo + rand(hi - lo + 1));
      cells.forEach((i) => { neighbours(i).forEach((j) => { on[j] = !on[j]; }); need[i] = true; });
    } while (on.every((x) => !x));
    const start = { on: [...on], need: [...need] };

    const grid = h('div', { class: 'lights-grid sq-board', style: `--n:${n}` });
    const cells = on.map((_, i) => h('button', { type: 'button', class: 'light', 'aria-label': 'Light', onclick: () => press(i) }));
    grid.append(...cells);
    ctx.stage.append(grid);

    const paint = () => cells.forEach((c, i) => c.classList.toggle('on', on[i]));
    const clearHint = () => cells.forEach((c) => c.classList.remove('hint'));

    function press(i) {
      if (ctx.finished) return;
      neighbours(i).forEach((j) => { on[j] = !on[j]; });
      need[i] = !need[i];
      clearHint();
      sound.flip();
      cells[i].classList.remove('tap'); void cells[i].offsetWidth; cells[i].classList.add('tap');
      ctx.move();
      paint();
      if (on.every((x) => !x)) { grid.classList.add('solved'); ctx.win(); }
    }

    ctx.tool('💡', 'Hint', () => {
      if (ctx.finished) return;
      clearHint();
      const i = need.findIndex(Boolean);
      if (i >= 0) { cells[i].classList.add('hint'); sound.turn(); }
    });
    ctx.tool('🔄', 'Restart', () => {
      if (ctx.finished) return;
      on = [...start.on];
      need = [...start.need];
      clearHint();
      paint();
    });

    paint();
    return {};
  },
};
