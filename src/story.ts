import { enhanceExplore } from './explore-ui';
import { createFitter } from './fit';
import { createReadout } from './readout';
import { createSoundtrack } from './soundtrack';
import { buzz, celebrate, flag, initMenus, initTheme, readProgress, reducedMotion, ripple, saveProgress, toast } from './ui';

// Shared story engine: step navigation (buttons, clickable progress bar with previews,
// taps with ripple feedback, finger-following swipes with stage parallax, keyboard),
// discoverable chart inspect mode, replayable animated steps, count-up headline numbers,
// story/explore views with sliding pill, and deep links (#<step-id>, #<exploreKey>[-<param>]).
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
  const progressSegs = $$<HTMLButtonElement>('.progress .prog-seg');
  const progressNav = $<HTMLElement>('.progress');
  const progTip = $<HTMLElement>('#prog-tip');
  const music = createSoundtrack($<HTMLButtonElement>('#music'), document.body.dataset.page!);
  const stepCount = $<HTMLElement>('#step-count');
  const prevButton = $<HTMLButtonElement>('#prev');
  const nextButton = $<HTMLButtonElement>('#next');
  const viewTabs = $$<HTMLButtonElement>('[role=tab][data-view]');
  const viewsContainer = $<HTMLElement>('.views');
  const viewsPill = document.querySelector<HTMLElement>('.views-pill');
  const shareButton = $<HTMLButtonElement>('#share');
  const track = $<HTMLElement>('.caption-track');
  const coach = $<HTMLElement>('.coach');
  const replayButton = $<HTMLButtonElement>('#replay-step');
  const inspectButton = $<HTMLButtonElement>('#inspect-toggle');
  const inspectLabel = inspectButton.querySelector<HTMLElement>('.inspect-label')!;
  const cuePrev = $<HTMLElement>('.swipe-cue.prev');
  const cueNext = $<HTMLElement>('.swipe-cue.next');
  const langLinks = $$<HTMLAnchorElement>('.lang-menu a[data-base]');
  const page = document.body.dataset.page!;
  const state = { view: 'story' as View, step: 0 };
  let celebrated = false;
  let inspectMode = false;

  const touchScreen = window.matchMedia('(pointer: coarse)').matches;
  const readout = createReadout(stage, {
    onChange(_el, idx) {
      music.tick((idx % 7) - 2);
      if (inspectMode || reading) buzz(4);
    },
  });

  initMenus();
  initTheme();
  const fit = createFitter(stage);
  const exploreEnhancer = enhanceExplore(explore, {
    onTick: (pitch) => music.tick(pitch),
  });

  /* =================== Sliding View Pill =================== */
  function syncViewPill() {
    if (!viewsPill || !viewsContainer) return;
    const activeTab = viewTabs.find((tab) => tab.dataset.view === state.view);
    if (!activeTab) return;
    viewsPill.style.width = `${activeTab.offsetWidth}px`;
    viewsPill.style.transform = `translateX(${activeTab.offsetLeft - 3}px)`;
  }
  requestAnimationFrame(syncViewPill);
  window.addEventListener('resize', syncViewPill);

  /* =================== Interactive Progress Bar =================== */
  progressSegs.forEach((seg, index) => {
    seg.addEventListener('click', () => {
      buzz(6);
      music.tick(index > state.step ? 3 : -2);
      goToStep(index);
    });
    seg.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      const kicker = seg.dataset.kicker ?? '';
      const big = seg.dataset.big ?? '';
      progTip.textContent = `${index + 1} · ${kicker}${big && big !== kicker ? ` — ${big}` : ''}`;
      progTip.hidden = false;
      const navBox = progressNav.getBoundingClientRect();
      const segBox = seg.getBoundingClientRect();
      const tipW = progTip.offsetWidth;
      const center = segBox.left - navBox.left + segBox.width / 2;
      progTip.style.left = `${Math.max(8, Math.min(navBox.width - tipW - 8, center - tipW / 2))}px`;
    });
  });
  progressNav.addEventListener('pointerleave', () => { progTip.hidden = true; });

  /* =================== Inspect Mode & Replay Controls =================== */
  function setInspectMode(active: boolean) {
    inspectMode = active && readout.available();
    stage.classList.toggle('inspecting', inspectMode);
    inspectButton.setAttribute('aria-pressed', String(inspectMode));
    inspectLabel.textContent = inspectMode ? inspectButton.dataset.close! : inspectButton.dataset.open!;
    if (inspectMode) {
      readout.showSample();
      flag('read-tried', true);
    } else {
      readout.hide();
    }
  }

  inspectButton.addEventListener('click', (e) => {
    e.stopPropagation();
    buzz(8);
    music.tick(inspectMode ? -2 : 5);
    setInspectMode(!inspectMode);
  });

  function isReplayable(step: HTMLElement) {
    return Boolean(
      step.dataset.play
      || step.dataset.layer === 'race'
      || step.dataset.layer === 'pitches'
      || step.dataset.layer === 'method',
    );
  }

  replayButton.addEventListener('click', (e) => {
    e.stopPropagation();
    buzz(8);
    music.tick(4);
    replayButton.classList.remove('spinning');
    void replayButton.offsetWidth;
    replayButton.classList.add('spinning');
    const step = steps[state.step];
    const layer = stage.querySelector<HTMLElement>(`.layer-${step.dataset.layer}`);
    if (layer) {
      layer.classList.remove('enter');
      requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('enter')));
    }
    options.onStep(step);
    fit();
    window.setTimeout(() => replayButton.classList.remove('spinning'), 600);
  });

  function syncStageTools(step: HTMLElement) {
    replayButton.hidden = !isReplayable(step);
    // Defer check slightly in case onStep populates data-tip-label marks (e.g. maps)
    requestAnimationFrame(() => {
      const canRead = readout.available();
      inspectButton.hidden = !canRead;
      inspectButton.title = touchScreen ? '' : (inspectButton.dataset.mouseTip ?? '');
      if (!canRead && inspectMode) setInspectMode(false);
    });
  }

  /* =================== Step Transitions =================== */
  function goToStep(target: number, { instant = false } = {}) {
    const index = Math.max(0, Math.min(steps.length - 1, target));
    const dir = index >= state.step ? 'forward' : 'back';
    story.dataset.direction = dir;
    state.step = index;
    const step = steps[index];

    if (inspectMode) setInspectMode(false);

    steps.forEach((element, i) => {
      element.classList.toggle('active', i === index);
      element.classList.toggle('past', i < index);
      element.inert = i !== index;
    });
    progressSegs.forEach((seg, i) => {
      seg.classList.toggle('done', i <= index);
      seg.classList.toggle('current', i === index);
      if (i === index) seg.setAttribute('aria-current', 'step');
      else seg.removeAttribute('aria-current');
    });
    if (!instant && index > 0) document.body.classList.add('moved');
    stepCount.textContent = `${index + 1} / ${steps.length}`;
    prevButton.disabled = index === 0;
    nextButton.disabled = index === steps.length - 1;
    stage.dataset.layer = step.dataset.layer;
    for (const layer of stage.querySelectorAll('.layer')) {
      layer.classList.toggle('active', layer.classList.contains(`layer-${step.dataset.layer}`));
    }
    stage.dataset.step = step.dataset.step;
    stage.dataset.tone = step.dataset.tone ?? '';
    for (const note of stage.querySelectorAll<HTMLElement | SVGElement>('[data-on]')) {
      note.classList.toggle('on', note.dataset.on!.split(' ').includes(step.dataset.step!));
    }
    // Reset caption scroll to top on step change (helpful on small phones)
    track.scrollTop = 0;

    if (!instant) history.replaceState(null, '', `${location.pathname}${location.search}${index ? `#${step.dataset.step}` : ''}`);
    for (const link of langLinks) link.href = `${link.dataset.base}${index ? `#${step.dataset.step}` : ''}`;

    options.onStep(step);
    fit();
    music.step(step.dataset.step!);
    readout.hide();
    syncStageTools(step);

    if (!instant) countUp(step);
    saveProgress(page, { step: index, stepId: step.dataset.step!, total: steps.length });

    const last = index === steps.length - 1;
    document.body.classList.toggle('at-end', last);
    if (last && !instant && !celebrated) {
      celebrated = true;
      const doneCount = Object.values(readProgress()).filter((p) => p.done).length;
      const totalStories = Number(document.body.dataset.totalStories || 8);
      const sub = (document.body.dataset.doneCount ?? '')
        .replace('{n}', String(doneCount))
        .replace('{t}', String(totalStories));
      window.setTimeout(() => {
        celebrate(step.querySelector('.big') ?? step);
        music.fanfare();
      }, 240);
      toast(`${document.body.dataset.done!} · ${sub}`, undefined, 3000);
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
    if (!Number.isFinite(value) || (!grouped && !decimals && value >= 1800 && value <= 2100)) return;
    const format = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: grouped });
    const [before, after] = [final.slice(0, match.index), final.slice(match.index! + match[0].length)];
    const sign = negative ? token[0] : '';
    const space = match[0].slice(match[0].trimEnd().length);
    const start = performance.now();
    const duration = Math.min(1050, 460 + String(Math.round(value)).length * 75);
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
    requestAnimationFrame(syncViewPill);
    if (view === 'explore') {
      if (inspectMode) setInspectMode(false);
      options.onExplore(param);
      exploreEnhancer.sync();
      if (updateUrl) setExploreParam(param);
    } else {
      options.onStory?.();
      goToStep(state.step);
    }
  }

  const next = () => {
    if (state.step < steps.length - 1) {
      music.tick(3);
      goToStep(state.step + 1);
    }
  };
  const prev = () => {
    if (state.step > 0) {
      music.tick(-2);
      goToStep(state.step - 1);
    }
  };

  prevButton.addEventListener('click', () => { buzz(6); prev(); });
  nextButton.addEventListener('click', () => { buzz(6); next(); });
  $('[data-restart]').addEventListener('click', () => { buzz(8); music.tick(0); goToStep(0); });
  for (const tab of viewTabs) {
    tab.addEventListener('click', () => {
      buzz(6);
      setView(tab.dataset.view as View);
    });
  }
  $('[data-goto-view="explore"]').addEventListener('click', () => { buzz(8); setView('explore'); });

  // Tap zones: left 28% back, right 72% forward — with visual ripples & smart mouse protection
  // so clicking directly on a readable chart mark on desktop inspects it instead of accidentally skipping.
  let lastTouch = 0;
  $('.tap-prev').addEventListener('click', (e) => {
    if (performance.now() - lastTouch <= 800 || inspectMode) return;
    if (readout.hitAt(e.clientX, e.clientY)) return;
    ripple(stage, e.clientX, e.clientY, 'prev');
    prev();
  });
  $('.tap-next').addEventListener('click', (e) => {
    if (performance.now() - lastTouch <= 800 || inspectMode) return;
    if (readout.hitAt(e.clientX, e.clientY)) return;
    ripple(stage, e.clientX, e.clientY, 'next');
    next();
  });

  // Touch & mouse pointer tracking
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let dragging = false;
  let reading = false;
  let dismissing = false;
  let holdTimer = 0;

  function clearDragVisuals() {
    dragging = false;
    track.classList.remove('dragging');
    stage.classList.remove('dragging');
    track.style.removeProperty('--drag');
    stage.style.removeProperty('--stage-drag');
    cuePrev.classList.remove('show', 'ready');
    cueNext.classList.remove('show', 'ready');
  }

  function release(commit: number) {
    clearDragVisuals();
    if (commit > 0) next();
    else if (commit < 0) prev();
    if (commit) buzz(8);
  }

  story.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    if ((event.target as Element).closest('.stage-tools, .step-nav, .end-actions')) return;
    tracking = true;
    dragging = false;
    reading = false;
    startX = event.clientX;
    startY = event.clientY;

    // In explicit Inspect Mode on touch, tapping/dragging anywhere on the stage reads values directly!
    if (inspectMode && stage.contains(event.target as Node)) {
      reading = true;
      readout.show(event.clientX, event.clientY, true);
      return;
    }

    dismissing = readout.visible;
    if (dismissing) { readout.hide(); return; }

    window.clearTimeout(holdTimer);
    if (stage.contains(event.target as Node) && readout.available()) {
      holdTimer = window.setTimeout(() => {
        if (!tracking || dragging) return;
        reading = readout.show(startX, startY, true);
        if (reading) {
          buzz(10);
          flag('read-tried', true);
        }
      }, 260);
    }
  });

  story.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') {
      if (stage.contains(event.target as Node) && !(event.target as Element).closest('.stage-tools')) {
        const hit = readout.show(event.clientX, event.clientY);
        stage.classList.toggle('over-mark', hit);
        if (hit) flag('read-tried', true);
      } else {
        if (!inspectMode) readout.hide();
        stage.classList.remove('over-mark');
      }
      return;
    }
    if (!tracking) return;
    if (reading) {
      readout.show(event.clientX, event.clientY, true);
      return;
    }
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.hypot(dx, dy) > 10) window.clearTimeout(holdTimer);
    if (dismissing) return;
    if (!dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      dragging = true;
      track.classList.add('dragging');
      stage.classList.add('dragging');
    }
    if (!dragging) return;
    const blocked = (dx < 0 && state.step === steps.length - 1) || (dx > 0 && state.step === 0);
    const dragPx = dx * (blocked ? 0.16 : 0.72);
    track.style.setProperty('--drag', `${dragPx}px`);
    stage.style.setProperty('--stage-drag', `${dragPx * 0.22}px`);
    const ready = !blocked && Math.abs(dx) > 45;
    cueNext.classList.toggle('show', !blocked && dx < -18);
    cueNext.classList.toggle('ready', ready && dx < 0);
    cuePrev.classList.toggle('show', !blocked && dx > 18);
    cuePrev.classList.toggle('ready', ready && dx > 0);
  });

  stage.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') {
      stage.classList.remove('over-mark');
      if (!inspectMode) readout.hide();
    }
  });
  stage.addEventListener('contextmenu', (event) => { if (reading || readout.visible) event.preventDefault(); });

  story.addEventListener('pointerup', (event) => {
    window.clearTimeout(holdTimer);
    if (!tracking) return;
    tracking = false;
    lastTouch = performance.now();
    if (reading || dismissing) {
      reading = false;
      dismissing = false;
      return;
    }
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      release(dx < 0 ? 1 : -1);
      return;
    }
    if (dragging) return release(0);
    const zone = (event.target as Element).closest('.tap');
    if (zone && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      buzz(6);
      const isPrev = zone.classList.contains('tap-prev');
      ripple(stage, event.clientX, event.clientY, isPrev ? 'prev' : 'next');
      if (isPrev) prev();
      else next();
    }
  });

  story.addEventListener('pointercancel', () => {
    window.clearTimeout(holdTimer);
    tracking = false;
    reading = false;
    if (dragging) release(0);
  });

  shareButton.addEventListener('click', async () => {
    buzz(6);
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
      shareButton.classList.add('copied');
      window.setTimeout(() => shareButton.classList.remove('copied'), 1200);
      toast(shareButton.dataset.copied!);
    } catch {
      prompt('', url);
    }
  });

  // First visit on a touch screen: show where to tap. Any touch or key dismisses it for good.
  function showCoach() {
    if (flag('coach') || !touchScreen) return;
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
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
    if (state.view !== 'story') return;
    if (event.key === 'Escape' && inspectMode) {
      event.preventDefault();
      setInspectMode(false);
    } else if (event.key === 'ArrowRight' || event.key === 'PageDown') {
      event.preventDefault();
      next();
    } else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement) && !(event.target instanceof HTMLAnchorElement)) {
      event.preventDefault();
      next();
    } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      prev();
    } else if (event.key === 'Home') {
      event.preventDefault();
      goToStep(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      goToStep(steps.length - 1);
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
      const root = document.documentElement;
      root.classList.add('settling');
      const hadHash = location.hash.length > 1;
      const savedBefore = readProgress()[page];
      applyHash();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        root.classList.remove('settling');
        syncViewPill();
      }));
      window.addEventListener('hashchange', applyHash);
      if (!hadHash) {
        if (savedBefore) saveProgress(page, savedBefore);
        offerResume();
        showCoach();
      }
    },
  };
}
