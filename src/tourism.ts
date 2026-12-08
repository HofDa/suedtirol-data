import * as Plot from '@observablehq/plot';
import data from './data/tourism.json';
import { langOf, localeOf, nameOf, translator } from './i18n';
import { createStory } from './story';
import { clearMarkers, numberedMarkers } from './maplabels';

type Place = { de: string; it: string; nights: (number | null)[] };
type Mode = 'nights' | 'change';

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
    path.dataset.tipLabel = name(id);
    path.dataset.tip = value == null ? t('keine Daten', 'nessun dato', 'degügn dac')
      : state.mode === 'nights' ? `${format.format(value)} ${t('Übernachtungen', 'pernottamenti', 'pernotamënc')}` : `${pct.format(value)} %`;
    path.dataset.tipSub = state.mode === 'nights' ? String(state.year) : `${state.year} ${t('zum Vorjahr', 'sull’anno prima', 'cun l’ann dant')}`;
    path.classList.toggle('selected', id === state.selected);
    path.classList.toggle('hl', state.focus.has(id));
  }
  mapSvg.classList.toggle('focus', state.focus.size > 0);
  const selected = mapPaths.find((path) => path.dataset.place === state.selected);
  selected?.parentNode?.appendChild(selected);
}

function renderMapLabels(withValue: boolean) {
  mapLabels.replaceChildren();
  if (!withValue && state.focus.size > 1) {
    numberedMarkers({ layer: mapLabels, svg: mapSvg, paths: mapPaths, ids: [...state.focus], name });
    return;
  }
  clearMarkers(mapLabels);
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
    if (story.state.view !== 'explore' || event.pointerType === 'touch') return;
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
    if (story.state.view === 'explore') setSelected(path.dataset.place!);
  });
}

/* =================== Ranking race =================== */

const race = $<HTMLOListElement>('#race-list');
// Ten fixed slots: the places stay put, only who sits in them, the value and the bar change.
const raceSlots = Array.from({ length: 10 }, (_, slot) => {
  const row = document.createElement('li');
  row.innerHTML = '<span class="race-rank"></span><span class="race-name"></span><span class="race-move" aria-hidden="true"></span><span class="race-bar"><i></i><span></span></span>';
  row.querySelector('.race-rank')!.textContent = String(slot + 1);
  row.classList.toggle('first', slot === 0);
  race.append(row);
  return { row, id: '' };
});

function renderRace() {
  const index = indexOf(state.year);
  const ranking = rankings[index];
  const previous = index > 0 ? rankings[index - 1] : [];
  const leaderValue = ranking.length ? places[ranking[0]].nights[index]! : 0;
  race.classList.toggle('empty', !leaderValue);
  for (const [slot, entry] of raceSlots.entries()) {
    const id = ranking[slot];
    const { row } = entry;
    if (!id || !leaderValue) {
      row.style.setProperty('--w', '0');
      row.querySelector('.race-name')!.textContent = '';
      row.querySelector('.race-bar span')!.textContent = '';
      row.querySelector('.race-move')!.textContent = '';
      entry.id = '';
      continue;
    }
    const value = places[id].nights[index]!;
    row.style.setProperty('--w', String(value / leaderValue));
    row.querySelector('.race-bar span')!.textContent = compact.format(value);
    if (entry.id !== id) {
      row.querySelector('.race-name')!.textContent = name(id);
      entry.id = id;
    }
    const before = previous.indexOf(id);
    const move = row.querySelector('.race-move')!;
    move.textContent = before < 0 || before === slot ? '' : before > slot ? '▲' : '▼';
    move.className = `race-move${before > slot ? ' up' : before >= 0 && before < slot ? ' down' : ''}`;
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
  if (story.state.view === 'story' && race.closest('.layer')?.classList.contains('active')) renderRace();
  else renderMap();
  if (story.state.view === 'explore') renderDetail(false);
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

// Hold a newly established leader long enough to read the names and totals.
function playRanking() {
  stop();
  if (reducedMotion.matches) {
    setYear(max);
    return;
  }
  setYear(min);
  function advance() {
    const previousLeader = rankings[indexOf(state.year)][0];
    setYear(state.year + 1);
    if (state.year === max) return stop();
    const leader = rankings[indexOf(state.year)][0];
    timer = window.setTimeout(advance, leader && leader !== previousLeader ? 1350 : 850);
  }
  timer = window.setTimeout(advance, 1350);
}

/* =================== Story =================== */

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

const trendSvg = $<SVGSVGElement>('.layer-trend svg');
function showTrend(to: number, stepId: string) {
  const target = indexOf(to);
  // Only the part of the curve drawn so far can be read.
  trendSvg.dataset.limit = String(to);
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

function onStep(step: HTMLElement) {
  const { layer, step: id } = step.dataset as { layer: string; step: string };
  stop();
  state.focus = new Set((step.dataset.focus ?? '').split(' ').filter(Boolean));
  mapLabels.replaceChildren();
  clearMarkers(mapLabels);
  if (layer === 'trend') showTrend(Number(step.dataset.to), id);
  if (layer === 'map') {
    state.mode = (step.dataset.mode as Mode) ?? 'nights';
    state.selected = '';
    renderLegend();
    if (step.dataset.play) animateYears(min, 90);
    else setYear(Number(step.dataset.year ?? max));
    if (state.focus.size) renderMapLabels(state.focus.size === 1);
  }
  if (layer === 'race') playRanking();
  if (layer === 'bars') {
    bars.classList.remove('in');
    requestAnimationFrame(() => requestAnimationFrame(() => bars.classList.add('in')));
  }
}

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


function setSelected(id: string) {
  state.selected = id;
  select.value = id;
  renderMap();
  renderDetail(true);
  story.setExploreParam(id);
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

const storySlot = $<HTMLElement>('#story-map-slot');
const exploreSlot = $<HTMLElement>('#explore-map-slot');

const story = createStory({
  exploreKey: t('erkunden', 'esplora', 'descuri'),
  onStep,
  onExplore(param) {
    stop();
    tooltip.hidden = true;
    exploreSlot.append(mapWrap, legend);
    state.focus.clear();
    mapLabels.replaceChildren();
  clearMarkers(mapLabels);
    state.mode = $<HTMLInputElement>('input[name="mode"]:checked').value as Mode;
    if (param) select.value = places[param] ? param : '';
    state.selected = select.value;
    renderLegend();
    setYear(state.year);
    renderDetail(true);
  },
  onStory() {
    stop();
    tooltip.hidden = true;
    storySlot.append(mapWrap, legend);
  },
});
renderLegend();
story.start();

let lastWidth = document.body.clientWidth;
new ResizeObserver(() => {
  if (document.body.clientWidth === lastWidth) return;
  lastWidth = document.body.clientWidth;
  if (story.state.view === 'explore') renderDetail(false);
  else if (state.focus.size) renderMapLabels(state.focus.size === 1);
}).observe(document.body);
const rerenderChart = () => { if (story.state.view === 'explore') renderDetail(false); };
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', rerenderChart);
window.addEventListener('sz-theme-change', rerenderChart);
