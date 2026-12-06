import guests from './data/guests.json';
import land from './data/land.json';
import tourism from './data/tourism.json';
import { langOf, localeOf, nameOf, translator } from './i18n';
import { clearMarkers, numberedMarkers } from './maplabels';
import { createStory } from './story';
import { reducedMotion } from './ui';

type Measure = 'ratio' | 'perha' | 'density';
type Place = (typeof land.places)[keyof typeof land.places];

const lang = langOf(document.documentElement.lang);
const t = translator(lang);
const locale = localeOf(lang);
const format = new Intl.NumberFormat(locale);
const oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const places = land.places as Record<string, Place>;
const nightsOf = tourism.places as Record<string, { nights: (number | null)[] }>;
const area = guests.area as Record<string, number>;
const ids = Object.keys(places);
const name = (id: string) => nameOf(places[id], id, lang);
const years = tourism.years;
const firstYear = years[0];
const lastYear = years.at(-1)!;
const daysIn = (y: number) => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365);
const nights = (id: string, year: number) => nightsOf[id].nights[years.indexOf(year)];
const guestsOf = (id: string, year = lastYear) => { const n = nights(id, year); return n == null ? null : n / daysIn(year); };
const ratioOf = (id: string) => guestsOf(id)! / places[id].population;
const perHaOf = (id: string) => guestsOf(id)! / places[id].soil.consumed;
const densityOf = (id: string, year: number) => { const g = guestsOf(id, year); return g == null ? null : g / area[id]; };

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const $$ = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];

const state = { measure: 'ratio' as Measure, focus: [] as string[], selected: '', year: lastYear };

/* =================== Map =================== */

const mapWrap = $<HTMLElement>('#map-wrap');
const legend = $<HTMLElement>('#legend');
const mapSvg = $<SVGSVGElement>('#municipal-map');
const mapPaths = $$<SVGPathElement>('#municipal-map path[data-place]');
const mapLabels = $<HTMLElement>('#map-labels');
const tooltip = $<HTMLElement>('#tooltip');
const badge = $<HTMLOutputElement>('[data-year]');

const scales: Record<Measure, { bins: number[]; labels: string[]; caption: () => string; value: (id: string) => number | null; text: (v: number) => string }> = {
  ratio: {
    bins: [0, 5, 10, 20, 35, 70, 100],
    labels: ['0', '5', '10', '20', '35', '70', '100'],
    caption: () => t(`Gäste pro Nacht je 100 Einwohner, Jahresschnitt ${lastYear}`, `Ospiti per notte ogni 100 residenti, media ${lastYear}`, `Ghesć por nöt vigni 100 abitanc, media ${lastYear}`),
    value: (id) => ratioOf(id) * 100,
    text: (v) => t(`${oneDecimal.format(v)} Gäste je 100 Einwohner`, `${oneDecimal.format(v)} ospiti ogni 100 residenti`, `${oneDecimal.format(v)} ghesć vigni 100 abitanc`),
  },
  perha: {
    bins: [0, 1, 2, 4, 8, 15, 25],
    labels: ['0', '1', '2', '4', '8', '15', '25'],
    caption: () => t(`Gäste pro Nacht je Hektar verbauter Fläche, ${lastYear}`, `Ospiti per notte per ettaro di suolo consumato, ${lastYear}`, `Ghesć por nöt y ettar de tera fabricada, ${lastYear}`),
    value: perHaOf,
    text: (v) => t(`${oneDecimal.format(v)} Gäste je ha verbaut`, `${oneDecimal.format(v)} ospiti per ha consumato`, `${oneDecimal.format(v)} ghesć por ha fabriché`),
  },
  density: {
    bins: [0, 1, 5, 10, 20, 40, 80],
    labels: ['0', '1', '5', '10', '20', '40', '80'],
    caption: () => t(`Gäste pro Nacht je km² Gemeindefläche, ${state.year}`, `Ospiti per notte per km² di territorio, ${state.year}`, `Ghesć por nöt y km² de superfice, ${state.year}`),
    value: (id) => densityOf(id, state.year),
    text: (v) => t(`${oneDecimal.format(v)} Gäste je km²`, `${oneDecimal.format(v)} ospiti per km²`, `${oneDecimal.format(v)} ghesć por km²`),
  },
};

function renderLegend() {
  const { labels, caption } = scales[state.measure];
  const ramp = document.createElement('div');
  ramp.className = 'legend-ramp';
  for (const [index, label] of labels.entries()) {
    const step = document.createElement('span');
    const swatch = document.createElement('i');
    swatch.style.background = `var(--s${index})`;
    step.append(swatch, label);
    ramp.append(step);
  }
  const title = document.createElement('span');
  title.className = 'legend-title';
  title.textContent = caption();
  legend.replaceChildren(title, ramp);
}

function renderMap() {
  const { bins, value, text, caption } = scales[state.measure];
  const sub = caption();
  for (const path of mapPaths) {
    const id = path.dataset.place!;
    const v = value(id);
    path.style.fill = v == null ? 'var(--nodata-fill)' : `var(--s${Math.max(0, bins.findLastIndex((start) => v >= start))})`;
    path.dataset.tipLabel = name(id);
    path.dataset.tip = v == null ? t('keine Angabe', 'nessun dato', 'nia de dac') : text(v);
    path.dataset.tipSub = sub;
    path.classList.toggle('hl', state.focus.includes(id));
    path.classList.toggle('selected', id === state.selected);
  }
  mapSvg.classList.toggle('focus', state.focus.length > 0);
  mapWrap.classList.toggle('show-year', state.measure === 'density');
  badge.value = String(state.year);
  const selected = mapPaths.find((path) => path.dataset.place === state.selected);
  selected?.parentNode?.appendChild(selected);
}

function renderLabels() {
  if (state.focus.length) numberedMarkers({ layer: mapLabels, svg: mapSvg, paths: mapPaths, ids: state.focus, name });
}

for (const path of mapPaths) {
  path.addEventListener('pointermove', (event) => {
    if (story.state.view !== 'explore' || event.pointerType === 'touch') return;
    const id = path.dataset.place!;
    const v = scales[state.measure].value(id);
    const strong = document.createElement('strong');
    strong.textContent = name(id);
    const value = document.createElement('span');
    value.className = 'tip-value';
    value.textContent = v == null ? t('keine Angabe', 'nessun dato', 'nia de dac') : scales[state.measure].text(v);
    const g = guestsOf(id, state.measure === 'density' ? state.year : lastYear);
    const line = g == null ? '' : `${format.format(Math.round(g))} ${t('Gäste pro Nacht', 'ospiti per notte', 'ghesć por nöt')} · ${state.measure === 'density' ? state.year : lastYear}`;
    tooltip.replaceChildren(strong, value, document.createElement('br'), line);
    const box = mapWrap.getBoundingClientRect();
    tooltip.hidden = false;
    tooltip.style.left = `${Math.min(Math.max(event.clientX - box.left, 100), box.width - 100)}px`;
    tooltip.style.top = `${event.clientY - box.top}px`;
  });
  path.addEventListener('pointerleave', () => { tooltip.hidden = true; });
  path.addEventListener('click', () => {
    if (story.state.view === 'explore') setSelected(path.dataset.place!);
  });
}

/* =================== Years =================== */

const slider = $<HTMLInputElement>('#year');
const play = $<HTMLButtonElement>('#play');
const timeline = $<HTMLElement>('#timeline');
let timer = 0;

function setYear(year: number) {
  state.year = Math.min(lastYear, Math.max(firstYear, year));
  slider.value = String(state.year);
  slider.style.setProperty('--p', String((state.year - firstYear) / (lastYear - firstYear)));
  renderLegend();
  renderMap();
  if (story.state.view === 'explore') renderDetail();
}

function stop() {
  window.clearInterval(timer);
  timer = 0;
  play.setAttribute('aria-pressed', 'false');
}

function animateYears(from: number, ms: number) {
  stop();
  if (reducedMotion()) { setYear(lastYear); return; }
  setYear(from);
  play.setAttribute('aria-pressed', 'true');
  timer = window.setInterval(() => {
    setYear(state.year + 1);
    if (state.year >= lastYear) stop();
  }, ms);
}

slider.addEventListener('input', () => { stop(); setYear(Number(slider.value)); });
play.addEventListener('click', () => {
  if (timer) stop();
  else animateYears(state.year >= lastYear ? firstYear : state.year, 110);
});

/* =================== Story =================== */

const stage = $<HTMLElement>('#stage');
let lastLayer = '';

function onStep(step: HTMLElement) {
  stop();
  tooltip.hidden = true;
  mapLabels.replaceChildren();
  clearMarkers(mapLabels);
  const layer = stage.querySelector<HTMLElement>(`.layer-${step.dataset.layer}`);
  const entering = step.dataset.layer !== lastLayer;
  lastLayer = step.dataset.layer!;
  if (layer && entering) {
    layer.classList.remove('enter');
    requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('enter')));
  }
  if (step.dataset.layer === 'map') {
    state.measure = (step.dataset.measure as Measure) ?? 'ratio';
    state.focus = (step.dataset.focus ?? '').split(' ').filter(Boolean);
    state.selected = '';
    state.year = lastYear;
    if (step.dataset.play) animateYears(firstYear, 80);
    else { renderLegend(); renderMap(); }
    if (state.focus.length) requestAnimationFrame(renderLabels);
  }
}

/* =================== Explore =================== */

const select = $<HTMLSelectElement>('#municipality');
const reset = $<HTMLButtonElement>('#reset');
const download = $<HTMLAnchorElement>('#download');
const totalGuests = guests.monthly.nights.at(-1)!.reduce((a, b) => a + b, 0) / daysIn(guests.monthly.years.at(-1)!);
const totalPop = ids.reduce((sum, id) => sum + places[id].population, 0);
const totalArea = ids.reduce((sum, id) => sum + area[id], 0);
const provinceNights = (year: number) => tourism.provincial[years.indexOf(year)];

function rank(id: string) {
  const value = scales[state.measure].value;
  const known = ids.filter((other) => value(other) != null).sort((a, b) => value(b)! - value(a)!);
  const index = known.indexOf(id);
  return index < 0 ? '' : `${t('Rang', 'Posizione', 'Post')} ${index + 1} ${t('von', 'su', 'de')} ${known.length}`;
}

function renderDetail() {
  const id = state.selected;
  const p = id ? places[id] : undefined;
  const g = id ? guestsOf(id)! : totalGuests;
  const pop = p ? p.population : totalPop;
  $('#detail-name').textContent = p ? name(id) : t('Südtirol insgesamt', 'Totale Alto Adige', 'Döt Südtirol');
  $('#detail-guests').textContent = format.format(Math.round(g));
  $('#detail-ratio').textContent = t(`${oneDecimal.format((g / pop) * 100)} je 100 Einwohner`, `${oneDecimal.format((g / pop) * 100)} ogni 100 residenti`, `${oneDecimal.format((g / pop) * 100)} vigni 100 abitanc`);
  $('#detail-rank').textContent = id ? rank(id) : `${ids.length} ${t('Gemeinden', 'comuni', 'comuns')}`;
  $('#detail-pop').textContent = format.format(pop);
  $('#detail-nights').textContent = format.format(id ? nights(id, lastYear)! : provinceNights(lastYear)!);
  $('#detail-perha').textContent = oneDecimal.format(g / (p ? p.soil.consumed : land.soil.province.consumed));
  $('#detail-density-label').textContent = t(`Gäste je km², ${state.year}`, `Ospiti per km², ${state.year}`, `Ghesć por km², ${state.year}`);
  const density = id ? densityOf(id, state.year) : provinceNights(state.year)! / daysIn(state.year) / totalArea;
  $('#detail-density').textContent = density == null ? '–' : oneDecimal.format(density);
  const price = p ? p.value.central[1] : land.prices.province.central[1];
  $('#detail-price').textContent = `${format.format(price)} €/m²`;
  reset.hidden = !id;
}

function setSelected(id: string) {
  state.selected = id;
  select.value = id;
  renderMap();
  renderDetail();
  story.setExploreParam(id);
}

function setMeasure(measure: Measure) {
  state.measure = measure;
  timeline.hidden = measure !== 'density';
  if (measure !== 'density') { stop(); state.year = lastYear; slider.value = String(lastYear); slider.style.setProperty('--p', '1'); }
  renderLegend();
  renderMap();
  renderDetail();
}

select.addEventListener('change', () => setSelected(select.value));
reset.addEventListener('click', () => setSelected(''));
for (const radio of $$<HTMLInputElement>('input[name="measure"]')) radio.addEventListener('change', () => setMeasure(radio.value as Measure));

const header = [
  t('Gemeinde', 'Comune', 'Comun'), 'ISTAT', t(`Einwohner ${land.populationYear}`, `Abitanti ${land.populationYear}`, `Abitanc ${land.populationYear}`), 'km²',
  t(`Gäste pro Nacht ${lastYear}`, `Ospiti per notte ${lastYear}`, `Ghesć por nöt ${lastYear}`), t('Gäste je 100 Einwohner', 'Ospiti ogni 100 residenti', 'Ghesć vigni 100 abitanc'),
  t('Gäste je ha verbaut', 'Ospiti per ha consumato', 'Ghesć por ha fabriché'),
  ...years.map((y) => t(`Übernachtungen ${y}`, `Pernottamenti ${y}`, `Pernotamënc ${y}`)),
];
const rows = [...ids].sort((a, b) => name(a).localeCompare(name(b), lang === 'lld' ? 'de' : lang)).map((id) => [
  `"${name(id)}"`, id, places[id].population, area[id], Math.round(guestsOf(id)!), (ratioOf(id) * 100).toFixed(1), perHaOf(id).toFixed(2),
  ...years.map((y) => nights(id, y) ?? ''),
].join(','));
download.href = URL.createObjectURL(new Blob([[header.map((h) => `"${h}"`).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }));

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
    state.focus = [];
    mapLabels.replaceChildren();
    clearMarkers(mapLabels);
    if (param) select.value = places[param] ? param : '';
    state.selected = select.value;
    state.year = Number(slider.value);
    setMeasure($<HTMLInputElement>('input[name="measure"]:checked').value as Measure);
  },
  onStory() {
    stop();
    tooltip.hidden = true;
    lastLayer = '';
    storySlot.append(mapWrap, legend);
  },
});
renderLegend();
renderMap();
story.start();

let lastWidth = document.body.clientWidth;
new ResizeObserver(() => {
  if (document.body.clientWidth === lastWidth) return;
  lastWidth = document.body.clientWidth;
  if (story.state.view === 'story' && state.focus.length) renderLabels();
}).observe(document.body);
