// Small UI helpers shared by the hub and all story pages: reading progress, home municipality,
// light/dark theme toggle, toasts, language menu, tap ripples and confetti celebrations.

export type Progress = { step: number; stepId: string; total: number; done: boolean };
const KEY = 'sz-progress';
const HOME_KEY = 'sz-home-place';
const THEME_KEY = 'sz-theme';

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

export function getHomePlace(): string {
  try {
    return localStorage.getItem(HOME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setHomePlace(id: string) {
  try {
    if (id) localStorage.setItem(HOME_KEY, id);
    else localStorage.removeItem(HOME_KEY);
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new CustomEvent('sz-home-change', { detail: id }));
}

export function flag(name: string, set = false): boolean {
  try {
    if (set) localStorage.setItem(`sz-${name}`, '1');
    return localStorage.getItem(`sz-${name}`) === '1';
  } catch {
    return true;
  }
}

/** Tactile buzz on supporting mobile devices. */
export function buzz(ms = 6) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* unsupported */
  }
}

/** Shows a short message at the top of the screen; `action` adds one button. */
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

/** Light / dark theme switcher, persisted in localStorage, respecting OS preference initially. */
export function initTheme() {
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-theme-toggle]')];

  function effective(): 'light' | 'dark' {
    const attr = root.dataset.theme;
    if (attr === 'light' || attr === 'dark') return attr;
    return media.matches ? 'dark' : 'light';
  }

  function syncButtons() {
    const mode = effective();
    for (const btn of buttons) {
      btn.setAttribute('aria-pressed', String(mode === 'dark'));
      btn.dataset.mode = mode;
      const nextLabel = mode === 'dark' ? btn.dataset.toLight : btn.dataset.toDark;
      if (nextLabel) {
        btn.setAttribute('aria-label', nextLabel);
        btn.title = nextLabel;
      }
    }
    const metaLight = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])')
      ?? document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaLight && root.dataset.theme) {
      metaLight.content = mode === 'dark' ? '#0e1512' : '#f4f2ec';
    }
  }

  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  } catch {
    /* ignore */
  }
  syncButtons();

  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const next = effective() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        /* ignore */
      }
      syncButtons();
      buzz(8);
      window.dispatchEvent(new CustomEvent('sz-theme-change', { detail: next }));
    });
  }

  media.addEventListener('change', () => {
    if (!root.dataset.theme) syncButtons();
  });
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Spawns a soft ripple inside `container` at client coordinates `(x, y)`. */
export function ripple(container: HTMLElement, x: number, y: number, tone: 'next' | 'prev' = 'next') {
  if (reducedMotion()) return;
  const box = container.getBoundingClientRect();
  const dot = document.createElement('span');
  dot.className = `tap-ripple ${tone}`;
  dot.setAttribute('aria-hidden', 'true');
  dot.style.left = `${x - box.left}px`;
  dot.style.top = `${y - box.top}px`;
  container.append(dot);
  window.setTimeout(() => dot.remove(), 550);
}

/** A playful burst of paper & dots in the editorial colours, launched from `origin`. */
export function celebrate(origin: Element) {
  if (reducedMotion()) return;
  const box = origin.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  const colours = ['var(--lime)', 'var(--coral)', 'var(--ui-action)', 'var(--accent)', '#ffc2d1', '#ffd466', '#8ce8ff'];
  for (let i = 0; i < 44; i++) {
    const piece = document.createElement('i');
    const angle = (Math.random() * 0.92 + 0.04) * Math.PI;
    const force = 130 + Math.random() * 230;
    piece.style.cssText = [
      `left:${box.left + Math.random() * box.width}px`,
      `top:${box.top + box.height / 2}px`,
      `--x:${Math.cos(angle) * force}px`,
      `--y:${-Math.sin(angle) * force}px`,
      `--r:${Math.round(Math.random() * 760 - 380)}deg`,
      `--d:${Math.round(Math.random() * 140)}ms`,
      `background:${colours[i % colours.length]}`,
    ].join(';');
    layer.append(piece);
  }
  document.body.append(layer);
  window.setTimeout(() => layer.remove(), 1900);
}
