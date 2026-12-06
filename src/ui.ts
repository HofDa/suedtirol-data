// Small UI helpers shared by the hub and the story pages: reading progress, toasts and the
// language menu. Storage is a per-browser convenience, so every access tolerates failure.

export type Progress = { step: number; stepId: string; total: number; done: boolean };
const KEY = 'sz-progress';

export function readProgress(): Record<string, Progress> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

export function saveProgress(page: string, entry: Omit<Progress, 'done'>) {
  try {
    const all = readProgress();
    const done = all[page]?.done || entry.step === entry.total - 1;
    all[page] = { ...entry, done };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private mode: progress simply is not remembered */
  }
}

export function flag(name: string, set = false): boolean {
  try {
    if (set) localStorage.setItem(`sz-${name}`, '1');
    return localStorage.getItem(`sz-${name}`) === '1';
  } catch {
    return true;
  }
}

/** Shows a short message at the bottom of the screen; `action` adds one button. */
export function toast(message: string, action?: { label: string; run: () => void }, ms = 3200) {
  document.querySelector('.toast')?.remove();
  const box = document.createElement('div');
  box.className = 'toast';
  box.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = message;
  box.append(text);
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = action.label;
    button.addEventListener('click', () => {
      action.run();
      close();
    });
    box.append(button);
  }
  document.body.append(box);
  requestAnimationFrame(() => box.classList.add('in'));
  const timer = window.setTimeout(close, ms);
  function close() {
    window.clearTimeout(timer);
    box.classList.remove('in');
    window.setTimeout(() => box.remove(), 300);
  }
  return close;
}

/** Closes open <details class="menu"> popovers on outside clicks and Escape. */
export function initMenus() {
  const menus = [...document.querySelectorAll<HTMLDetailsElement>('details.menu')];
  document.addEventListener('click', (event) => {
    for (const menu of menus) if (menu.open && !menu.contains(event.target as Node)) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    for (const menu of menus) {
      if (!menu.open) continue;
      menu.open = false;
      menu.querySelector('summary')?.focus();
    }
  });
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A short burst of paper in the editorial colours, launched from `origin`. */
export function celebrate(origin: Element) {
  if (reducedMotion()) return;
  const box = origin.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  const colours = ['var(--lime)', 'var(--coral)', 'var(--ui-action)', 'var(--accent)', '#ffc2d1'];
  for (let i = 0; i < 36; i++) {
    const piece = document.createElement('i');
    const angle = (Math.random() * 0.9 + 0.05) * Math.PI;
    const force = 120 + Math.random() * 200;
    piece.style.cssText = [
      `left:${box.left + Math.random() * box.width}px`,
      `top:${box.top + box.height / 2}px`,
      `--x:${Math.cos(angle) * force}px`,
      `--y:${-Math.sin(angle) * force}px`,
      `--r:${Math.round(Math.random() * 720 - 360)}deg`,
      `--d:${Math.round(Math.random() * 120)}ms`,
      `background:${colours[i % colours.length]}`,
    ].join(';');
    layer.append(piece);
  }
  document.body.append(layer);
  window.setTimeout(() => layer.remove(), 1800);
}
