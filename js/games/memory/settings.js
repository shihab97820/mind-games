// Memory Cards settings (gear icon only): theme, number of cards, start preview, timer, sound.
import { h, fill, ico, topbar, choice, switchRow, panel } from '../../core/ui.js';
import { store } from '../../core/store.js';
import { numberInput } from '../common/shell.js';
import { SEQ_THEMES, CARD_CHIPS, CARDS_MIN, CARDS_MAX, PREVIEW_CHIPS, PREVIEW_MIN, PREVIEW_MAX, memorySettings } from './themes.js';
import { MEMORY_COLORS } from './menu.js';

export function memorySettingsScreen() {
  const el = h('section', { class: 'screen settings-screen', style: `--c1:${MEMORY_COLORS[0]};--c2:${MEMORY_COLORS[1]}` });
  const body = h('div', { class: 'content narrow' });
  el.append(topbar(h('span', { class: 'tb-title' }, h('span', { class: 'tb-badge' }, ico('settings')), 'Memory settings')), body);

  const set = (patch) => { store.save(patch); render(); };

  function render() {
    const s = store.settings;
    const m = memorySettings();
    fill(body,
      panel('m-sequence', 'Card faces',
        h('div', { class: 'choice-grid two' }, SEQ_THEMES.map((t) =>
          choice({ icon: t.icon, label: t.label, on: m.theme.id === t.id, onClick: () => set({ seqTheme: t.id }) })))),
      panel('cards', 'Number of cards',
        h('div', { class: 'choice-grid nums' }, CARD_CHIPS.map((n) =>
          choice({ icon: String(n), label: 'cards', on: m.cards === n, cls: 'num-choice', onClick: () => set({ cards: n }) }))),
        numberInput({ value: m.cards, min: CARDS_MIN, max: CARDS_MAX, label: 'Number of cards', onChange: (v) => set({ cards: v }) })),
      h('div', { class: 'panel switches' },
        switchRow('eye', 'Show cards at start', m.peek, (v) => set({ peek: v }))),
      m.peek ? panel('timer', 'Preview time (seconds)',
        h('div', { class: 'choice-grid nums' }, PREVIEW_CHIPS.map((n) =>
          choice({ icon: String(n), label: 'sec', on: m.peekSecs === n, cls: 'num-choice', onClick: () => set({ peekSecs: n }) }))),
        numberInput({ value: m.peekSecs, min: PREVIEW_MIN, max: PREVIEW_MAX, label: 'Preview seconds', onChange: (v) => set({ peekSecs: v }) })) : null,
      h('div', { class: 'panel switches' },
        switchRow('timer', 'Timer challenge (best time)', m.timer, (v) => set({ timer: v })),
        switchRow(s.sound ? 'volume' : 'volume-x', 'Sound', s.sound, (v) => set({ sound: v }))),
    );
  }

  return { el, onShow: render };
}
