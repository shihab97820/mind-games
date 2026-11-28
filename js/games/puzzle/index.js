// Puzzle: one game with two modes, switched by the toggle at the top right of its start screen.
//   Jigsaw — drag photo pieces into place.   Slide — slide tiles back into order.
// Each mode keeps its own settings and its own best times.
import jigsaw from './jigsaw.js';
import slide from './slide.js';

export default {
  id: 'puzzle',
  name: 'Puzzle',
  icon: 'g-puzzle',
  colors: ['#10b981', '#0ea5e9'],
  legacyIds: ['jigsaw', 'slide'], // results saved before the two games were merged
  modes: { jigsaw, slide },
};
