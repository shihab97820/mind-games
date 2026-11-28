// Screen stack + phone Back-button handling.
//
// We keep one extra "guard" history entry. When the phone's Back button pops it,
// we re-arm the guard and move back one screen inside the app instead of leaving.
// Only on the home screen (after a confirm) do we let the browser really go back.
import { closeTopDialog, confirmDialog } from './ui.js';

const factories = {};
const stack = [];
let root = null;
let armed = false;
let exiting = false;
let busy = false;

function arm() {
  if (armed) return;
  armed = true;
  history.pushState({ mg: 'guard' }, '');
}

function mount(entry, dir) {
  root.append(entry.ctrl.el);
  entry.ctrl.el.classList.remove('enter', 'enter-back');
  void entry.ctrl.el.offsetWidth;
  entry.ctrl.el.classList.add(dir === 'back' ? 'enter-back' : 'enter');
  window.scrollTo(0, 0);
  entry.ctrl.onShow?.();
}

function popTop() {
  const top = stack.pop();
  top.ctrl.onLeave?.();
  top.ctrl.el.remove();
  mount(stack[stack.length - 1], 'back');
}

export const router = {
  register(name, factory) { factories[name] = factory; },

  async start(name) {
    root = document.getElementById('app');
    history.replaceState({ mg: 'base' }, '');
    // Arm the guard after the first real user interaction (browsers may skip
    // history entries that were added without one).
    ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, arm, { once: true, capture: true }));
    window.addEventListener('popstate', () => {
      if (exiting) return;
      armed = false;
      arm();
      this.back();
    });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.back(); });
    await this.go(name);
  },

  async go(name, params = {}) {
    if (busy) return;
    busy = true;
    try {
      const ctrl = await factories[name](params);
      const prev = stack[stack.length - 1];
      if (prev) { prev.ctrl.onHide?.(); prev.ctrl.el.remove(); }
      const entry = { name, params, ctrl };
      stack.push(entry);
      mount(entry, 'forward');
    } finally {
      busy = false;
    }
  },

  async back() {
    if (closeTopDialog()) return;
    const top = stack[stack.length - 1];
    if (!top) return;
    if (top.ctrl.onBack) {
      const ok = await top.ctrl.onBack();
      if (ok === false || stack[stack.length - 1] !== top) return;
    }
    if (stack.length > 1) { popTop(); return; }
    const leave = await confirmDialog({ icon: 'logout', title: 'Exit Mind Games?', yes: 'Exit', yesIcon: 'logout', no: 'Stay', noIcon: 'home' });
    if (leave) {
      exiting = true;
      history.go(armed ? -2 : -1);
      setTimeout(() => { exiting = false; }, 1000);
    }
  },

  home() {
    while (stack.length > 1) {
      const top = stack.pop();
      top.ctrl.onLeave?.();
      top.ctrl.el.remove();
    }
    mount(stack[0], 'back');
  },
};
