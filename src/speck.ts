import tourism from './data/tourism.json';
import { langOf, localeOf, nameOf, translator } from './i18n';
import { clearMarkers, numberedMarkers } from './maplabels';
import { censusYear, municipalities, pigFarms, pigsLocal } from './speck-data';
import { createStory } from './story';

type Measure = 'pigs' | 'farms' | 'perFarm';
type Row = { pigs: number; farms: number };

const lang = langOf(document.documentElement.lang);
const t = translator(lang);
const locale = localeOf(lang);
const format = new Intl.NumberFormat(locale);
const oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const places = tourism.places as Record<string, { de: string; it: string }>;
const data = municipalities as Record<string, Row>;
const ids = Object.keys(data);
const name = (id: string) => nameOf(places[id], id, lang);
const perFarm = (row: Row) => (row.farms ? row.pigs / row.farms : 0);
const byPigs = [...ids].sort((a, b) => data[b].pigs - data[a].pigs);

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const $$ = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];

const state = { measure: 'pigs' as Measure, focus: new Set<string>(), selected: '' };

/* =================== Map =================== */

const mapWrap = $<HTMLElement>('#map-wrap');
const legend = $<HTMLElement>('#legend');
const mapSvg = $<SVGSVGElement>('#municipal-map');
const mapPaths = $$<SVGPathElement>('#municipal-map path[data-place]');
const mapLabels = $<HTMLElement>('#map-labels');
const tooltip = $<HTMLElement>('#tooltip');

const scales: Record<Measure, { bins: number[]; labels: string[]; caption: string; value: (row: Row) => number }> = {
  pigs: {
    bins: [0, 1, 10, 25, 50, 100, 200],
    labels: ['0', '1', '10', '25', '50', '100', '200'],
    caption: t(`Schweine je Gemeinde, ${censusYear}`, `Maiali per comune, ${censusYear}`, `Porcí por comun, ${censusYear}`),
    value: (row) => row.pigs,
  },
  farms: {
    bins: [0, 1, 3, 6, 10, 20, 35],
    labels: ['0', '1', '3', '6', '10', '20', '35'],
    caption: t(`Betriebe mit Schweinen, ${censusYear}`, `Aziende con suini, ${censusYear}`, `Aziendes cun porcí, ${censusYear}`),
    value: (row) => row.farms,
  },
  perFarm: {
    bins: [0, 0.01, 2, 4, 6, 10, 20],
    labels: ['0', '<2', '2', '4', '6', '10', '20'],
    caption: t(`Schweine pro Betrieb, ${censusYear}`, `Maiali per azienda, ${censusYear}`, `Porcí por azienda, ${censusYear}`),
    value: perFarm,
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
  title.textContent = caption;
  legend.replaceChildren(title, ramp);
}

function renderMap() {
  const { bins, value } = scales[state.measure];
  for (const path of mapPaths) {
    const id = path.dataset.place!;
    const v = value(data[id]);
    path.style.fill = `var(--s${Math.max(0, bins.findLastIndex((start) => v >= start))})`;
    path.dataset.tipLabel = name(id);
    path.dataset.tip = state.measure === 'perFarm' ? oneDecimal.format(v) : format.format(v);
    path.dataset.tipSub = scales[state.measure].caption;
    path.classList.toggle('hl', state.focus.has(id));
    path.classList.toggle('selected', id === state.selected);
  }
  mapSvg.classList.toggle('focus', state.focus.size > 0);
  const selected = mapPaths.find((path) => path.dataset.place === state.selected);
  selected?.parentNode?.appendChild(selected);
}

function renderLabels() {
  if (state.focus.size) numberedMarkers({ layer: mapLabels, svg: mapSvg, paths: mapPaths, ids: [...state.focus], name });
}

function clearLabels() {
  mapLabels.replaceChildren();
  clearMarkers(mapLabels);
}

for (const path of mapPaths) {
  path.addEventListener('pointermove', (event) => {
    if (story.state.view !== 'explore' || event.pointerType === 'touch') return;
    const row = data[path.dataset.place!];
    tooltip.innerHTML = `<strong>${name(path.dataset.place!)}</strong><span class="tip-value">${format.format(row.pigs)}</span> ${t('Schweine', 'maiali', 'porcí')}`
      + `<br>${format.format(row.farms)} ${t('Betriebe', 'aziende', 'aziendes')} · ${oneDecimal.format(perFarm(row))} ${t('pro Betrieb', 'per azienda', 'por azienda')}`;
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

/* =================== Story =================== */

const stage = $<HTMLElement>('#stage');
let lastLayer = '';

function onStep(step: HTMLElement) {
  tooltip.hidden = true;
  clearLabels();
  const layer = stage.querySelector<HTMLElement>(`.layer-${step.dataset.layer}`);
  // Replay the layer's entrance animation when the story arrives at it from another layer.
  const entering = step.dataset.layer !== lastLayer;
  lastLayer = step.dataset.layer!;
  if (layer && entering) {
    layer.classList.remove('enter');
    requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('enter')));
  }
  if (step.dataset.layer === 'map') {
    state.measure = 'pigs';
    state.focus = new Set((step.dataset.focus ?? '').split(' ').filter(Boolean));
    state.selected = '';
    renderLegend();
    renderMap();
    requestAnimationFrame(renderLabels);
  }
}

/* =================== Explore =================== */

const select = $<HTMLSelectElement>('#municipality');
const reset = $<HTMLButtonElement>('#reset');
const download = $<HTMLAnchorElement>('#download');

function renderDetail() {
  const row = state.selected ? data[state.selected] : { pigs: pigsLocal, farms: pigFarms };
  $('#detail-name').textContent = `${state.selected ? name(state.selected) : t('Südtirol insgesamt', 'Totale Alto Adige', 'Döt Südtirol')} · ${censusYear}`;
  $('#detail-pigs').textContent = format.format(row.pigs);
  $('#detail-rank').textContent = state.selected
    ? `${t('Rang', 'Posizione', 'Post')} ${byPigs.indexOf(state.selected) + 1} ${t('von', 'su', 'de')} ${ids.length}`
    : `${ids.length} ${t('Gemeinden', 'comuni', 'comuns')}`;
  $('#detail-farms').textContent = format.format(row.farms);
  $('#detail-per-farm').textContent = row.farms ? oneDecimal.format(perFarm(row)) : '–';
  $('#detail-hams').textContent = format.format(row.pigs * 2);
  reset.hidden = !state.selected;
}

function setSelected(id: string) {
  state.selected = id;
  select.value = id;
  renderMap();
  renderDetail();
  story.setExploreParam(id);
}

select.addEventListener('change', () => setSelected(select.value));
reset.addEventListener('click', () => setSelected(''));
for (const radio of $$<HTMLInputElement>('input[name="measure"]')) {
  radio.addEventListener('change', () => {
    state.measure = radio.value as Measure;
    renderLegend();
    renderMap();
  });
}

const header = [t('Gemeinde', 'Comune', 'Comun'), 'ISTAT', t('Schweine', 'Maiali', 'Porcí'), t('Betriebe', 'Aziende', 'Aziendes'), t('Schweine pro Betrieb', 'Maiali per azienda', 'Porcí por azienda')];
const rows = byPigs.map((id) => [`"${name(id)}"`, id, data[id].pigs, data[id].farms, perFarm(data[id]).toFixed(1)].join(','));
download.href = URL.createObjectURL(new Blob([[header.join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }));

/* =================== Views =================== */

const storySlot = $<HTMLElement>('#story-map-slot');
const exploreSlot = $<HTMLElement>('#explore-map-slot');

const story = createStory({
  exploreKey: t('erkunden', 'esplora', 'descuri'),
  onStep,
  onExplore(param) {
    tooltip.hidden = true;
    exploreSlot.append(mapWrap, legend);
    state.focus.clear();
    clearLabels();
    state.measure = $<HTMLInputElement>('input[name="measure"]:checked').value as Measure;
    if (param) select.value = data[param] ? param : '';
    state.selected = select.value;
    renderLegend();
    renderMap();
    renderDetail();
  },
  onStory() {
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
  if (story.state.view === 'story' && state.focus.size) renderLabels();
}).observe(document.body);
