import * as Plot from '@observablehq/plot';
import data from './data/tourism.json';
import { langOf, localeOf, nameOf, translator } from './i18n';

type Place = { de: string; it: string; nights: (number | null)[] };
type Mode = 'nights' | 'change';
type View = 'story' | 'explore';

document.documentElement.classList.add('js');

const lang = langOf(document.documentElement.lang);
const t = translator(lang);
const locale = localeOf(lang);
const name = (id: string) => nameOf(places[id], id, lang);
const format = new Intl.NumberFormat(locale);
const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
const pct = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const mio = (value: number) => (value >= 1e6 ? `${oneDecimal.format(value / 1e6)} ${t('Mio.', 'mln', 'mio.')}` : compact.format(value));
const places = data.places as Record<string, Place>;
const ids = Object.keys(places);
const years = data.years;
const min = years[0];
const max = years.at(-1)!;
const missing = t('Keine Daten', 'Dati mancanti', 'Degügn dac');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const $$ = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];

const state = {
  view: 'story' as View,
  step: 0,
  year: max,
  selected: '',
  mode: 'nights' as Mode,
  focus: new Set<string>(),
};
let timer: number | undefined;
let downloadUrl: string | undefined;

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const indexOf = (year: number) => year - min;
const nightsOf = (id: string, index: number) => (id ? places[id].nights[index] : data.provincial[index]);
function changeOf(id: string, index: number) {
  if (index === 0) return null;
  const now = nightsOf(id, index);
  const before = nightsOf(id, index - 1);
  return now == null || before == null || before === 0 ? null : (now / before - 1) * 100;
}
const rankings = years.map((_, index) =>
  ids.filter((id) => places[id].nights[index] != null).sort((a, b) => places[b].nights[index]! - places[a].nights[index]!),
);

/* =================== Map =================== */

const mapWrap = $<HTMLElement>('#map-wrap');
const legend = $<HTMLElement>('#legend');
const mapSvg = $<SVGSVGElement>('#municipal-map');
const mapPaths = $$<SVGPathElement>('#municipal-map path[data-place]');
const mapLabels = $<HTMLElement>('#map-labels');
const tooltip = $<HTMLElement>('#tooltip');
const yearOutputs = $$<HTMLOutputElement>('[data-year]');

const scales: Record<Mode, { bins: number[]; labels: string[]; prefix: string; caption: string }> = {
  nights: {
    bins: [0, 1, 10_000, 50_000, 200_000, 500_000, 1_000_000],
    labels: ['0', '1', '10k', '50k', '200k', '500k', t('1 Mio.', '1 mln', '1 mio.')],
    prefix: '--s',
    caption: t('Übernachtungen ab', 'Pernottamenti da', 'Pernotamënc da'),
  },
  change: {
    bins: [-Infinity, -25, -10, -3, 3, 10, 25],
    labels: ['', '−25 %', '−10 %', '−3 %', '+3 %', '+10 %', '+25 %'],
    prefix: '--d',
    caption: t('Veränderung zum Vorjahr', 'Variazione sull’anno prima', 'Mudaziun cun l’ann dant'),
  },
};

function renderLegend() {
  const { labels, prefix, caption } = scales[state.mode];
  const ramp = document.createElement('div');
  ramp.className = 'legend-ramp';
  for (const [index, label] of labels.entries()) {
    const step = document.createElement('span');
    const swatch = document.createElement('i');
    swatch.style.background = `var(${prefix}${index})`;
    step.append(swatch, label);
    ramp.append(step);
  }
  const title = document.createElement('span');
  title.className = 'legend-title';
  title.textContent = caption;
  legend.replaceChildren(title, ramp);
}

function renderMap() {
  const index = indexOf(state.year);
  const { bins, prefix } = scales[state.mode];
  for (const path of mapPaths) {
    const id = path.dataset.place!;
    const value = state.mode === 'nights' ? places[id].nights[index] : changeOf(id, index);
    const step = value == null ? -1 : bins.findLastIndex((start) => value >= start);
    path.style.fill = step < 0 ? 'var(--nodata-fill)' : `var(${prefix}${step})`;
    path.classList.toggle('selected', id === state.selected);
    path.classList.toggle('hl', state.focus.has(id));
  }
  mapSvg.classList.toggle('focus', state.focus.size > 0);
  const selected = mapPaths.find((path) => path.dataset.place === state.selected);
  selected?.parentNode?.appendChild(selected);
}

function renderMapLabels(withValue: boolean) {
  mapLabels.replaceChildren();
  const view = mapSvg.viewBox.baseVal;
  const index = indexOf(state.year);
  for (const path of mapPaths) {
    const id = path.dataset.place!;
    if (!state.focus.has(id)) continue;
    const box = path.getBBox();
    const label = document.createElement('span');
    label.style.left = `${((box.x + box.width / 2) / view.width) * 100}%`;
    label.style.top = `${((box.y + box.height / 2) / view.height) * 100}%`;
    label.textContent = name(id);
    if (withValue) {
      const value = document.createElement('b');
      value.textContent = mio(places[id].nights[index] ?? 0);
      label.append(value);
      label.classList.add('callout');
    }
    mapLabels.append(label);
  }
  // Nudge overlapping labels apart, top to bottom.
  const placed: DOMRect[] = [];
  const labels = [...mapLabels.children].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top) as HTMLElement[];
  for (const label of labels) {
    let shift = 0;
    let box = label.getBoundingClientRect();
    for (let tries = 0; tries < 6 && placed.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom + 1 && box.bottom > other.top - 1); tries++) {
      shift += box.height * 0.9;
      label.style.marginTop = `${shift}px`;
      box = label.getBoundingClientRect();
    }
    placed.push(box);
  }
}

for (const path of mapPaths) {
  path.addEventListener('pointermove', (event) => {
    if (state.view !== 'explore' || event.pointerType === 'touch') return;
    const id = path.dataset.place!;
    const index = indexOf(state.year);
    const nights = places[id].nights[index];
    const change = changeOf(id, index);
    const rank = rankings[index].indexOf(id) + 1;
    tooltip.innerHTML = `<strong>${name(id)}</strong><span class="tip-value">${nights == null ? missing : format.format(nights)}</span> · ${state.year}`
      + (change == null ? '' : `<br><span class="${change >= 0 ? 'up' : 'down'}">${pct.format(change)} %</span> ${t('zum Vorjahr', 'sull’anno prima', 'cun l’ann dant')}`)
      + (rank ? `<br>${t('Rang', 'Posizione', 'Post')} ${rank} ${t('von', 'su', 'de')} ${rankings[index].length}` : '');
    const box = mapWrap.getBoundingClientRect();
    tooltip.hidden = false;
    tooltip.style.left = `${Math.min(Math.max(event.clientX - box.left, 90), box.width - 90)}px`;
    tooltip.style.top = `${event.clientY - box.top}px`;
  });
  path.addEventListener('pointerleave', () => { tooltip.hidden = true; });
  path.addEventListener('click', () => {
    if (state.view === 'explore') setSelected(path.dataset.place!);
  });
}

/* =================== Ranking race =================== */

const race = $<HTMLOListElement>('#race-list');
const raceRows = new Map<string, HTMLLIElement>();
for (const id of ids) {
  const row = document.createElement('li');
  row.innerHTML = '<span class="race-rank"></span><span class="race-name"></span><span class="race-bar"><i></i><span></span></span>';
  row.querySelector('.race-name')!.textContent = name(id);
  row.hidden = true;
  row.style.setProperty('--slot', '10');
  raceRows.set(id, row);
  race.append(row);
}

function renderRace() {
  const index = indexOf(state.year);
  const ranking = rankings[index];
  const leaderValue = ranking.length ? places[ranking[0]].nights[index]! : 0;
  const visible = new Map(ranking.slice(0, 10).map((id, slot) => [id, slot]));
  for (const [id, row] of raceRows) {
    const slot = visible.get(id);
    const shown = slot !== undefined && leaderValue > 0;
    if (!shown) {
      // Leaving rows slide out below the list instead of vanishing in place.
      if (!row.hidden) row.style.setProperty('--slot', '10.5');
      row.hidden = true;
      continue;
    }
    row.hidden = false;
    const value = places[id].nights[index]!;
    row.style.setProperty('--slot', String(slot));
    row.style.setProperty('--w', String(value / leaderValue));
    row.classList.toggle('first', slot === 0);
    row.querySelector('.race-rank')!.textContent = String(slot + 1);
    row.querySelector('.race-bar span')!.textContent = compact.format(value);
  }
}

/* =================== Year state =================== */

const slider = $<HTMLInputElement>('#year');
const play = $<HTMLButtonElement>('#play');

function setYear(year: number) {
  state.year = Math.min(max, Math.max(min, year));
  slider.value = String(state.year);
  slider.style.setProperty('--p', String((state.year - min) / (max - min)));
  for (const output of yearOutputs) output.value = String(state.year);
  renderMap();
  renderRace();
  if (state.view === 'explore') renderDetail(false);
}

function stop() {
  window.clearInterval(timer);
  timer = undefined;
  play.setAttribute('aria-pressed', 'false');
  play.setAttribute('aria-label', t('Abspielen', 'Riproduci', 'Avia'));
}

function animateYears(from: number, speed: number) {
  stop();
  if (reducedMotion.matches) {
    setYear(max);
    return;
  }
  setYear(from);
  timer = window.setInterval(() => {
    setYear(state.year + 1);
    if (state.year === max) stop();
  }, speed);
}

/* =================== Story =================== */

const story = $<HTMLElement>('#story');
const stage = $<HTMLElement>('#stage');
const steps = $$<HTMLElement>('.step');
const progress = $$<HTMLElement>('.progress i');
const stepCount = $<HTMLElement>('#step-count');
const prevButton = $<HTMLButtonElement>('#prev');
const nextButton = $<HTMLButtonElement>('#next');
const trend = JSON.parse($('#trend-data').textContent!) as { W: number; values: (number | null)[]; x: number[]; y: (number | null)[] };
const revealRect = $<SVGRectElement>('#reveal-rect');
const head = $<SVGGElement>('#trend-head');
const headLabel = $<SVGTextElement>('#trend-head-label');
const annotations = $$<SVGElement>('.layer-trend .anno');
const bars = $<HTMLElement>('.layer-bars .bars');

// The reveal follows the real curve: the head travels along the data, year by year.
let trendPosition = 0;
let trendFrame = 0;
function drawTrend(position: number) {
  const i = Math.min(trend.x.length - 2, Math.floor(position));
  const f = position - i;
  const lerp = (a: number, b: number) => a + (b - a) * f;
  const ya = trend.y[i] ?? trend.y[i + 1] ?? 0;
  const yb = trend.y[i + 1] ?? ya;
  const va = trend.values[i] ?? trend.values[i + 1] ?? 0;
  const vb = trend.values[i + 1] ?? va;
  const x = lerp(trend.x[i], trend.x[i + 1]);
  revealRect.style.transform = `scaleX(${Math.min(1, (x + 1.5) / trend.W)})`;
  head.style.transform = `translate(${x}px, ${lerp(ya, yb)}px)`;
  headLabel.textContent = mio(lerp(va, vb));
  headLabel.setAttribute('text-anchor', x > trend.W - 90 ? 'end' : x < 90 ? 'start' : 'middle');
}

function showTrend(to: number, stepId: string) {
  const target = indexOf(to);
  const from = trendPosition;
  cancelAnimationFrame(trendFrame);
  head.classList.toggle('warm', stepId === 'crash');
  for (const anno of annotations) anno.classList.toggle('on', anno.dataset.on!.split(' ').includes(stepId));
  if (reducedMotion.matches || from === target) {
    trendPosition = target;
    drawTrend(target);
    return;
  }
  const duration = Math.min(1800, 300 + Math.abs(target - from) * 40);
  const started = performance.now();
  const tick = (now: number) => {
    const p = Math.min(1, (now - started) / duration);
    const eased = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    trendPosition = from + (target - from) * eased;
    drawTrend(trendPosition);
    if (p < 1) trendFrame = requestAnimationFrame(tick);
    else trendPosition = target;
  };
  trendFrame = requestAnimationFrame(tick);
}

function goToStep(target: number, { instant = false } = {}) {
  const index = Math.max(0, Math.min(steps.length - 1, target));
  story.dataset.direction = index >= state.step ? 'forward' : 'back';
  state.step = index;
  const step = steps[index];
  const { layer, step: id } = step.dataset as { layer: string; step: string };

  steps.forEach((element, i) => {
    element.classList.toggle('active', i === index);
    element.classList.toggle('past', i < index);
    element.inert = i !== index;
  });
  progress.forEach((bar, i) => bar.classList.toggle('done', i <= index));
  stepCount.textContent = `${index + 1} / ${steps.length}`;
  prevButton.disabled = index === 0;
  nextButton.disabled = index === steps.length - 1;
  stage.dataset.layer = layer;
  stage.dataset.tone = step.dataset.tone ?? '';
  if (!instant) history.replaceState(null, '', `${location.pathname}${index ? `#${id}` : ''}`);

  stop();
  state.focus = new Set((step.dataset.focus ?? '').split(' ').filter(Boolean));
  mapLabels.replaceChildren();
  if (layer === 'trend') showTrend(Number(step.dataset.to), id);
  if (layer === 'map') {
    state.mode = (step.dataset.mode as Mode) ?? 'nights';
    state.selected = '';
    renderLegend();
    if (step.dataset.play) animateYears(min, 90);
    else setYear(Number(step.dataset.year ?? max));
    if (state.focus.size) renderMapLabels(state.focus.size === 1);
  }
  if (layer === 'race') animateYears(min, 280);
  if (layer === 'bars') {
    bars.classList.remove('in');
    requestAnimationFrame(() => requestAnimationFrame(() => bars.classList.add('in')));
  }
}

const next = () => goToStep(state.step + 1);
const prev = () => goToStep(state.step - 1);
prevButton.addEventListener('click', prev);
nextButton.addEventListener('click', next);

// Tap zones on the stage behave like stories: left third back, the rest forward.
// Touch taps and swipes are read from pointer events; clicks only serve mouse and keyboard.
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

$('[data-restart]').addEventListener('click', () => goToStep(0));

/* =================== Explore =================== */

const select = $<HTMLSelectElement>('#municipality');
const reset = $<HTMLButtonElement>('#reset');
const count = $<HTMLElement>('#count');
const period = $<HTMLElement>('#detail-period');
const delta = $<HTMLElement>('#delta');
const rankChip = $<HTMLElement>('#rank');
const chart = $<HTMLElement>('#chart');
const download = $<HTMLAnchorElement>('#download');

function renderDetail(updateDownload: boolean) {
  const index = indexOf(state.year);
  const value = nightsOf(state.selected, index);
  const change = changeOf(state.selected, index);
  count.textContent = value == null ? missing : format.format(value);
  period.textContent = `${select.selectedOptions[0]?.textContent ?? ''} · ${state.year}`;
  delta.textContent = change == null ? '' : `${pct.format(change)} % ${t('zum Vorjahr', 'sull’anno prima', 'cun l’ann dant')}`;
  delta.classList.toggle('down', change != null && change < 0);
  const provincial = data.provincial[index];
  if (state.selected) {
    const rank = rankings[index].indexOf(state.selected) + 1;
    const share = value != null && provincial ? (value / provincial) * 100 : null;
    rankChip.textContent = rank
      ? `${t('Rang', 'Posizione', 'Post')} ${rank} ${t('von', 'su', 'de')} ${rankings[index].length}${share == null ? '' : ` · ${oneDecimal.format(share)} %`}`
      : '';
  } else {
    rankChip.textContent = `${ids.length} ${t('Gemeinden', 'comuni', 'comuns')}`;
  }
  reset.hidden = !state.selected;

  const series = state.selected ? places[state.selected].nights : data.provincial;
  const points = years.map((year, i) => ({ year, nights: series[i] ?? NaN }));
  const color = state.selected ? css('--warm') : css('--accent');
  chart.replaceChildren(Plot.plot({
    width: Math.max(260, chart.clientWidth || 320),
    height: 200,
    marginLeft: 40,
    marginRight: 12,
    marginTop: 14,
    style: { background: 'transparent', fontFamily: 'inherit', fontSize: '11px' },
    x: { label: null, domain: [min, max], ticks: [1950, 1975, 2000, 2025], tickFormat: String, tickSize: 0 },
    y: { label: null, grid: true, zero: true, ticks: 4, tickSize: 0, tickFormat: (v) => compact.format(Number(v)) },
    ariaLabel: `${select.selectedOptions[0].textContent} · ${t('Übernachtungen seit 1950', 'Pernottamenti dal 1950', 'Pernotamënc dal 1950')}`,
    marks: [
      Plot.areaY(points, { x: 'year', y: 'nights', fill: color, fillOpacity: 0.12 }),
      Plot.ruleX([state.year], { stroke: css('--ink-2'), strokeDasharray: '2,3' }),
      Plot.lineY(points, { x: 'year', y: 'nights', stroke: color, strokeWidth: 2 }),
      Plot.dot(value == null ? [] : [{ year: state.year, nights: value }], { x: 'year', y: 'nights', r: 4.5, fill: color, stroke: css('--surface'), strokeWidth: 2 }),
      Plot.tip(points, Plot.pointerX({ x: 'year', y: 'nights', fill: css('--surface'), stroke: css('--line'), title: (d) => `${d.year}\n${Number.isNaN(d.nights) ? missing : format.format(d.nights)}` })),
    ],
  }));

  if (updateDownload) {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    const rows = years.map((year, i) => `${year},${series[i] ?? ''}`);
    const csv = [t('Jahr,Übernachtungen', 'Anno,Pernottamenti', 'Ann,Pernotamënc'), ...rows].join('\r\n');
    downloadUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    download.href = downloadUrl;
    download.download = `tourismus-${state.selected || 'suedtirol'}.csv`;
  }
}

const exploreKey = t('erkunden', 'esplora', 'descuri');
const exploreHash = () => `#${exploreKey}${state.selected ? `-${state.selected}` : ''}`;

function setSelected(id: string) {
  state.selected = id;
  select.value = id;
  renderMap();
  renderDetail(true);
  history.replaceState(null, '', `${location.pathname}${exploreHash()}`);
}

select.addEventListener('change', () => setSelected(select.value));
reset.addEventListener('click', () => setSelected(''));
slider.addEventListener('input', () => {
  stop();
  setYear(Number(slider.value));
});
play.addEventListener('click', () => {
  if (timer !== undefined) return stop();
  animateYears(state.year === max ? min : state.year, 350);
  if (timer !== undefined) {
    play.setAttribute('aria-pressed', 'true');
    play.setAttribute('aria-label', t('Pause', 'Pausa', 'Pausa'));
  }
});
for (const radio of $$<HTMLInputElement>('input[name="mode"]')) {
  radio.addEventListener('change', () => {
    state.mode = radio.value as Mode;
    renderLegend();
    renderMap();
  });
}

/* =================== Views =================== */

const explore = $<HTMLElement>('#explore');
const storySlot = $<HTMLElement>('#story-map-slot');
const exploreSlot = $<HTMLElement>('#explore-map-slot');
const viewTabs = $$<HTMLButtonElement>('[role=tab][data-view]');

function setView(view: View, { updateUrl = true } = {}) {
  state.view = view;
  document.body.dataset.view = view;
  story.hidden = view !== 'story';
  explore.hidden = view !== 'explore';
  for (const tab of viewTabs) tab.setAttribute('aria-selected', String(tab.dataset.view === view));
  stop();
  tooltip.hidden = true;
  if (view === 'explore') {
    exploreSlot.append(mapWrap, legend);
    state.focus.clear();
    mapLabels.replaceChildren();
    state.mode = $<HTMLInputElement>('input[name="mode"]:checked').value as Mode;
    state.selected = select.value;
    renderLegend();
    setYear(state.year);
    renderDetail(true);
    if (updateUrl) history.replaceState(null, '', `${location.pathname}${exploreHash()}`);
  } else {
    storySlot.append(mapWrap, legend);
    goToStep(state.step);
  }
}
for (const tab of viewTabs) tab.addEventListener('click', () => setView(tab.dataset.view as View));
$('[data-goto-view="explore"]').addEventListener('click', () => setView('explore'));

/* =================== Boot =================== */

renderLegend();
function applyHash() {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash.startsWith(exploreKey)) {
    const id = hash.slice(exploreKey.length + 1);
    select.value = places[id] ? id : '';
    if (state.view === 'story') goToStep(steps.length - 1, { instant: true });
    setView('explore', { updateUrl: false });
    if (state.selected !== select.value) setSelected(select.value);
  } else {
    const index = steps.findIndex((step) => step.dataset.step === hash);
    if (state.view === 'explore') {
      state.step = Math.max(0, index);
      setView('story');
    } else {
      goToStep(index > 0 ? index : 0, { instant: true });
    }
  }
}
applyHash();
window.addEventListener('hashchange', applyHash);

let lastWidth = document.body.clientWidth;
new ResizeObserver(() => {
  if (document.body.clientWidth === lastWidth) return;
  lastWidth = document.body.clientWidth;
  if (state.view === 'explore') renderDetail(false);
  else if (state.focus.size) renderMapLabels(state.focus.size === 1);
}).observe(document.body);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (state.view === 'explore') renderDetail(false);
});
