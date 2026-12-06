import { createSoundtrack } from './soundtrack';
import { createReadout } from './readout';
import { celebrate, flag, initMenus, readProgress, reducedMotion, saveProgress, toast } from './ui';
// Shared story engine: step navigation (buttons, taps, swipes that follow the finger, keys),
// progress (also remembered per browser for resuming), count-up headline numbers, the
// story/explore views and deep links (#<step-id>, #<exploreKey>[-<param>]).
export type View = 'story' | 'explore';

interface Options {
  /** Hash prefix of the explore view, e.g. "erkunden". */
  exploreKey: string;
  /** Called whenever a step becomes active; the stage's `data-layer` is already set. */
  onStep: (step: HTMLElement) => void;
  /** Called when the explore view opens; `param` comes from the hash (empty when opened via UI). */
  onExplore: (param: string) => void;
  /** Called before the story view is shown again. */
  onStory?: () => void;
}

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const $$ = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];

export function createStory(options: Options) {
  document.documentElement.classList.add('js');
  const story = $<HTMLElement>('#story');
  const explore = $<HTMLElement>('#explore');
  const stage = $<HTMLElement>('#stage');
  const steps = $$<HTMLElement>('.step');
  const progress = $$<HTMLElement>('.progress i');
  const music = createSoundtrack($<HTMLButtonElement>('#music'), document.body.dataset.page!);
  const stepCount = $<HTMLElement>('#step-count');
  const prevButton = $<HTMLButtonElement>('#prev');
  const nextButton = $<HTMLButtonElement>('#next');
  const viewTabs = $$<HTMLButtonElement>('[role=tab][data-view]');
  const shareButton = $<HTMLButtonElement>('#share');
  const track = $<HTMLElement>('.caption-track');
  const coach = $<HTMLElement>('.coach');
  const langLinks = $$<HTMLAnchorElement>('.lang-menu a[data-base]');
  const page = document.body.dataset.page!;
  const state = { view: 'story' as View, step: 0 };
  let celebrated = false;
  const readout = createReadout(stage);
  const readHint = $<HTMLElement>('.read-hint');
  let hintTimer = 0;
  initMenus();

  function goToStep(target: number, { instant = false } = {}) {
    const index = Math.max(0, Math.min(steps.length - 1, target));
    story.dataset.direction = index >= state.step ? 'forward' : 'back';
    state.step = index;
    const step = steps[index];
    steps.forEach((element, i) => {
      element.classList.toggle('active', i === index);
      element.classList.toggle('past', i < index);
      element.inert = i !== index;
    });
    progress.forEach((bar, i) => {
      bar.classList.toggle('done', i <= index);
      bar.classList.toggle('current', i === index);
    });
    if (!instant && index > 0) document.body.classList.add('moved');
    stepCount.textContent = `${index + 1} / ${steps.length}`;
    prevButton.disabled = index === 0;
    nextButton.disabled = index === steps.length - 1;
    stage.dataset.layer = step.dataset.layer;
    for (const layer of stage.querySelectorAll('.layer')) layer.classList.toggle('active', layer.classList.contains(`layer-${step.dataset.layer}`));
    stage.dataset.step = step.dataset.step;
    stage.dataset.tone = step.dataset.tone ?? '';
    // Annotations on the stage name the steps they belong to: data-on="step-a step-b".
    for (const note of stage.querySelectorAll<HTMLElement | SVGElement>('[data-on]')) {
      note.classList.toggle('on', note.dataset.on!.split(' ').includes(step.dataset.step!));
    }
    if (!instant) history.replaceState(null, '', `${location.pathname}${location.search}${index ? `#${step.dataset.step}` : ''}`);
    // Switching language keeps the reader on the same step.
    for (const link of langLinks) link.href = `${link.dataset.base}${index ? `#${step.dataset.step}` : ''}`;
    options.onStep(step);
    music.step(step.dataset.step!);
    readout.hide();
    showReadHint();
    if (!instant) countUp(step);
    saveProgress(page, { step: index, stepId: step.dataset.step!, total: steps.length });
    const last = index === steps.length - 1;
    document.body.classList.toggle('at-end', last);
    if (last && !instant && !celebrated) {
      celebrated = true;
      window.setTimeout(() => celebrate(step.querySelector('.big') ?? step), 250);
      toast(document.body.dataset.done!, undefined, 2200);
    }
  }

  // Headline numbers count up from zero when their step appears ("1,8 Mio.", "-35 %", "128 Arten").
  const locale = document.documentElement.lang === 'it' ? 'it-IT' : 'de-IT';
  let counting = 0;
  function countUp(step: HTMLElement) {
    cancelAnimationFrame(counting);
    const big = step.querySelector<HTMLElement>('.big');
    if (!big || reducedMotion()) return;
    big.dataset.final ??= big.textContent ?? '';
    const final = big.dataset.final;
    const match = final.match(/[-−–]?\d[\d.\u202f\u00a0 ]*(?:,\d+)?/);
    if (!match) return;
    const token = match[0].trim();
    const negative = /^[-−–]/.test(token);
    const digits = token.replace(/^[-−–]/, '');
    const decimals = digits.includes(',') ? digits.split(',')[1].length : 0;
    const grouped = /[.\u202f\u00a0 ]\d{3}/.test(digits);
    const value = Number(digits.replace(/[.\u202f\u00a0 ]/g, '').replace(',', '.'));
    // Years read as labels, not quantities.
    if (!Number.isFinite(value) || (!grouped && !decimals && value >= 1800 && value <= 2100)) return;
    const format = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: grouped });
    const [before, after] = [final.slice(0, match.index), final.slice(match.index! + match[0].length)];
    const sign = negative ? token[0] : '';
    const space = match[0].slice(match[0].trimEnd().length);
    const start = performance.now();
    const duration = Math.min(1100, 500 + String(Math.round(value)).length * 80);
    big.classList.add('counting');
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      big.textContent = t < 1 ? `${before}${sign}${format.format(value * eased)}${space}${after}` : final;
      if (t < 1) counting = requestAnimationFrame(frame);
      else big.classList.remove('counting');
    };
    counting = requestAnimationFrame(frame);
  }

  function setExploreParam(param: string) {
    history.replaceState(null, '', `${location.pathname}${location.search}#${options.exploreKey}${param ? `-${param}` : ''}`);
  }

  function setView(view: View, { param = '', updateUrl = true } = {}) {
    state.view = view;
    music.view(view === 'story');
    document.body.dataset.view = view;
    story.hidden = view !== 'story';
    explore.hidden = view !== 'explore';
    for (const tab of viewTabs) tab.setAttribute('aria-selected', String(tab.dataset.view === view));
    if (view === 'explore') {
      options.onExplore(param);
      if (updateUrl) setExploreParam(param);
    } else {
      options.onStory?.();
      goToStep(state.step);
    }
  }

  const next = () => goToStep(state.step + 1);
  const prev = () => goToStep(state.step - 1);
  // A tiny tick on phones that support it, only for touch navigation.
  const buzz = () => { try { navigator.vibrate?.(6); } catch { /* unsupported */ } };
  prevButton.addEventListener('click', prev);
  nextButton.addEventListener('click', next);
  $('[data-restart]').addEventListener('click', () => goToStep(0));
  for (const tab of viewTabs) tab.addEventListener('click', () => setView(tab.dataset.view as View));
  $('[data-goto-view="explore"]').addEventListener('click', () => setView('explore'));

  // Tap zones behave like stories: left third back, the rest forward. Touch taps and swipes are
  // read from pointer events (Chrome may drop the click after a swipe); clicks serve mouse users.
  let lastTouch = 0;
  $('.tap-prev').addEventListener('click', () => { if (performance.now() - lastTouch > 800) prev(); });
  $('.tap-next').addEventListener('click', () => { if (performance.now() - lastTouch > 800) next(); });
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let dragging = false;
  // Touch: press and hold on a chart to read its values, then slide along it.
  let reading = false;
  let dismissing = false;
  let holdTimer = 0;
  function release(commit: number) {
    dragging = false;
    track.classList.remove('dragging');
    track.style.removeProperty('--drag');
    if (commit > 0) next();
    else if (commit < 0) prev();
    if (commit) buzz();
  }
  story.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    tracking = true;
    dragging = false;
    reading = false;
    startX = event.clientX;
    startY = event.clientY;
    // A tap while a value is shown only closes it.
    dismissing = readout.visible;
    if (dismissing) { readout.hide(); return; }
    window.clearTimeout(holdTimer);
    if (stage.contains(event.target as Node) && readout.available()) {
      holdTimer = window.setTimeout(() => {
        if (!tracking || dragging) return;
        reading = readout.show(startX, startY, true);
        if (reading) { buzz(); hideReadHint(true); }
      }, 280);
    }
  });
  // The caption follows the finger; it resists at the first and last step.
  story.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') {
      if (stage.contains(event.target as Node)) {
        if (readout.show(event.clientX, event.clientY)) hideReadHint(true);
      } else readout.hide();
      return;
    }
    if (!tracking) return;
    if (reading) { readout.show(event.clientX, event.clientY, true); return; }
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.hypot(dx, dy) > 10) window.clearTimeout(holdTimer);
    if (dismissing) return;
    if (!dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      dragging = true;
      track.classList.add('dragging');
    }
    if (!dragging) return;
    const blocked = (dx < 0 && state.step === steps.length - 1) || (dx > 0 && state.step === 0);
    track.style.setProperty('--drag', `${dx * (blocked ? 0.18 : 0.75)}px`);
  });
  stage.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') readout.hide(); });
  stage.addEventListener('contextmenu', (event) => { if (reading || readout.visible) event.preventDefault(); });
  story.addEventListener('pointerup', (event) => {
    window.clearTimeout(holdTimer);
    if (!tracking) return;
    tracking = false;
    lastTouch = performance.now();
    // The value stays on screen after lifting the finger; the next tap closes it.
    if (reading || dismissing) { reading = false; dismissing = false; return; }
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      release(dx < 0 ? 1 : -1);
      return;
    }
    if (dragging) return release(0);
    const zone = (event.target as Element).closest('.tap');
    if (zone && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      buzz();
      if (zone.classList.contains('tap-prev')) prev();
      else next();
    }
  });
  // How to read values: shown on the first few charts that offer it, until the reader has tried it.
  const touchScreen = window.matchMedia('(pointer: coarse)').matches;
  readHint.textContent = touchScreen ? readHint.dataset.touch! : readHint.dataset.mouse!;
  function showReadHint() {
    window.clearTimeout(hintTimer);
    readHint.classList.remove('in');
    if (flag('read-tried') || !readout.available()) return;
    let shown = 0;
    try { shown = Number(localStorage.getItem('sz-read-hints') ?? 0); } catch { /* storage off */ }
    if (shown >= 4) return;
    hintTimer = window.setTimeout(() => {
      if (!coach.hidden) return;
      readHint.classList.add('in');
      try { localStorage.setItem('sz-read-hints', String(shown + 1)); } catch { /* storage off */ }
      hintTimer = window.setTimeout(() => readHint.classList.remove('in'), 4200);
    }, 1400);
  }
  function hideReadHint(tried = false) {
    window.clearTimeout(hintTimer);
    readHint.classList.remove('in');
    if (tried) flag('read-tried', true);
  }
  story.addEventListener('pointercancel', () => {
    window.clearTimeout(holdTimer);
    tracking = false;
    reading = false;
    if (dragging) release(0);
  });

  shareButton.addEventListener('click', async () => {
    const step = steps[state.step];
    const text = [step.querySelector('.big')?.getAttribute('data-final') ?? step.querySelector('.big')?.textContent, step.querySelector('.text')?.textContent]
      .filter(Boolean).join(' – ');
    const url = location.href;
    if (navigator.share) {
      try { await navigator.share({ title: document.title, text, url }); } catch { /* dismissed */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast(shareButton.dataset.copied!);
    } catch {
      prompt('', url);
    }
  });

  // First visit on a touch screen: show where to tap. Any touch or key dismisses it for good.
  function showCoach() {
    if (flag('coach') || !window.matchMedia('(pointer: coarse)').matches) return;
    coach.hidden = false;
    const dismiss = () => {
      flag('coach', true);
      coach.classList.add('out');
      window.setTimeout(() => { coach.hidden = true; }, 250);
      document.removeEventListener('keydown', dismiss);
    };
    coach.addEventListener('pointerdown', dismiss, { once: true });
    document.addEventListener('keydown', dismiss);
  }

  // Coming back to an unfinished story offers to continue where the reader stopped.
  function offerResume() {
    const saved = readProgress()[page];
    if (!saved || saved.done || saved.step < 1 || saved.total !== steps.length) return;
    const index = steps.findIndex((step) => step.dataset.step === saved.stepId);
    if (index < 1) return;
    toast(`${document.body.dataset.resume} ${index + 1} / ${steps.length}`, {
      label: document.body.dataset.resumeGo!,
      run: () => goToStep(index),
    }, 6500);
  }

  document.addEventListener('keydown', (event) => {
    if (state.view !== 'story' || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    if (event.key === 'ArrowRight' || event.key === 'PageDown') {
      event.preventDefault();
      next();
    } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      prev();
    }
  });

  function applyHash() {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (hash === options.exploreKey || hash.startsWith(`${options.exploreKey}-`)) {
      if (state.view === 'story') goToStep(steps.length - 1, { instant: true });
      setView('explore', { param: hash.slice(options.exploreKey.length + 1), updateUrl: false });
      return;
    }
    const index = Math.max(0, steps.findIndex((step) => step.dataset.step === hash));
    if (state.view === 'explore') {
      state.step = index;
      setView('story');
    } else {
      goToStep(index, { instant: true });
    }
  }

  return {
    state,
    goToStep,
    setView,
    setExploreParam,
    /** Reads the current hash; call once after the story's own setup is done. */
    start() {
      // Opening a deep link jumps straight to that step, without replaying every transition.
      const root = document.documentElement;
      root.classList.add('settling');
      const hadHash = location.hash.length > 1;
      const savedBefore = readProgress()[page];
      applyHash();
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('settling')));
      window.addEventListener('hashchange', applyHash);
      if (!hadHash) {
        // applyHash saved step 0; keep the earlier progress so it can be resumed.
        if (savedBefore) saveProgress(page, savedBefore);
        offerResume();
        showCoach();
      }
    },
  };
}
