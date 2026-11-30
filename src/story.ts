import { createSoundtrack } from './soundtrack';
// Shared story engine: step navigation (buttons, taps, swipes, keys), progress, the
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
  const state = { view: 'story' as View, step: 0 };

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
    progress.forEach((bar, i) => bar.classList.toggle('done', i <= index));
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
    options.onStep(step);
    music.step(step.dataset.step!);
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
  story.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    tracking = true;
    startX = event.clientX;
    startY = event.clientY;
  });
  story.addEventListener('pointerup', (event) => {
    if (!tracking) return;
    tracking = false;
    lastTouch = performance.now();
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0) next();
      else prev();
      return;
    }
    const zone = (event.target as Element).closest('.tap');
    if (zone && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      if (zone.classList.contains('tap-prev')) prev();
      else next();
    }
  });
  story.addEventListener('pointercancel', () => { tracking = false; });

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
      applyHash();
      window.addEventListener('hashchange', applyHash);
    },
  };
}
