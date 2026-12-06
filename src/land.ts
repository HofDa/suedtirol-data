import land from './data/land.json';
import { langOf, localeOf, nameOf, translator } from './i18n';
import { clearMarkers, numberedMarkers } from './maplabels';
import { createStory } from './story';

type Measure = 'share' | 'growth' | 'price' | 'years';
type Place = (typeof land.places)[keyof typeof land.places];

const lang = langOf(document.documentElement.lang);
const t = translator(lang);
const locale = localeOf(lang);
const format = new Intl.NumberFormat(locale);
const oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const places = land.places as Record<string, Place>;
const ids = Object.keys(places);
const name = (id: string) => nameOf(places[id], id, lang);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const ha = (value: number) => `${format.format(Math.round(value))} ha`;
const haExact = (value: number) => `${oneDecimal.format(value)} ha`;
const perM2 = (value: number) => `${format.format(Math.round(value))} €/m²`;
const FLAT = 70;
const median = land.wages.median.at(-1)!;
const { year: soilYear } = land.soil;
const firstYear = land.soil.periods[0][0];

const growthOf = (p: Place) => sum(p.soil.net);
const perHeadOf = (p: Place) => (p.soil.consumed * 1e4) / p.population;
const yearsOf = (p: Place) => (p.value.central[1] * FLAT) / median;

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const $$ = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];

const state = { measure: 'share' as Measure, focus: [] as string[], selected: '' };

/* =================== Map =================== */

const mapWrap = $<HTMLElement>('#map-wrap');
const legend = $<HTMLElement>('#legend');
const mapSvg = $<SVGSVGElement>('#municipal-map');
const mapPaths = $$<SVGPathElement>('#municipal-map path[data-place]');
const mapLabels = $<HTMLElement>('#map-labels');
const tooltip = $<HTMLElement>('#tooltip');

const scales: Record<Measure, { bins: number[]; labels: string[]; caption: string; value: (p: Place) => number; text: (p: Place) => string }> = {
  share: {
    bins: [0, 1, 2, 4, 8, 15, 25],
    labels: ['0', '1 %', '2 %', '4 %', '8 %', '15 %', '25 %'],
    caption: t(`Anteil der versiegelten Gemeindefläche, ${soilYear}`, `Quota di suolo consumato sul territorio comunale, ${soilYear}`, `Pert dla superfice fabricada dl comun, ${soilYear}`),
    value: (p) => p.soil.share,
    text: (p) => `${oneDecimal.format(p.soil.share)} % · ${ha(p.soil.consumed)}`,
  },
  growth: {
    bins: [0, 2, 5, 10, 15, 25, 40],
    labels: ['0', '2', '5', '10', '15', '25', '40 ha'],
    caption: t(`Neu versiegelt ${firstYear}–${soilYear}, netto in Hektar`, `Nuovo consumo ${firstYear}–${soilYear}, netto in ettari`, `Fabriché de plü ${firstYear}–${soilYear}, al net en ettars`),
    value: growthOf,
    text: (p) => `+${haExact(growthOf(p))}`,
  },
  price: {
    bins: [0, 2500, 3000, 3500, 4000, 5000, 7000],
    labels: ['', ...[2500, 3000, 3500, 4000, 5000].map((v) => format.format(v)), `${format.format(7000)} €`],
    caption: t(`Wohnung im Ortskern, oberer Marktwert ${land.prices.year}, €/m²`, `Casa in centro, valore massimo ${land.prices.year}, €/m²`, `Ćiasa tl zënter, valur plü alt ${land.prices.year}, €/m²`),
    value: (p) => p.value.central[1],
    text: (p) => perM2(p.value.central[1]),
  },
  years: {
    bins: [0, 6, 7, 8, 10, 13, 18],
    labels: ['', '6', '7', '8', '10', '13', '18'],
    caption: t(`${FLAT} m² im Ortskern in Bruttojahreslöhnen (Landesmedian)`, `${FLAT} m² in centro in retribuzioni annue lorde (mediana provinciale)`, `${FLAT} m² tl zënter en paiamënc anuai bruc (mediana provinziala)`),
    value: yearsOf,
    text: (p) => `${oneDecimal.format(yearsOf(p))} ${t('Jahresgehälter', 'stipendi annui', 'paiamënc anuai')}`,
  },
};
scales.price.labels[0] = format.format(Math.min(...ids.map((id) => places[id].value.central[1])));
scales.years.labels[0] = oneDecimal.format(Math.min(...ids.map((id) => yearsOf(places[id]))));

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
  const { bins, value, text, caption } = scales[state.measure];
  for (const path of mapPaths) {
    const id = path.dataset.place!;
    const p = places[id];
    const v = value(p);
    path.style.fill = `var(--s${Math.max(0, bins.findLastIndex((start) => v >= start))})`;
    path.dataset.tipLabel = name(id);
    path.dataset.tip = text(p);
    path.dataset.tipSub = caption;
    path.classList.toggle('hl', state.focus.includes(id));
    path.classList.toggle('selected', id === state.selected);
  }
  mapSvg.classList.toggle('focus', state.focus.length > 0);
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
    const p = places[id];
    const strong = document.createElement('strong');
    strong.textContent = name(id);
    const value = document.createElement('span');
    value.className = 'tip-value';
    value.textContent = scales[state.measure].text(p);
    const lines = [
      `${oneDecimal.format(p.soil.share)} % ${t('versiegelt', 'consumato', 'fabriché')} · +${haExact(growthOf(p))} ${t(`seit ${firstYear}`, `dal ${firstYear}`, `dal ${firstYear}`)}`,
      `${perM2(p.value.central[0])}–${format.format(p.value.central[1])} ${t('im Ortskern', 'in centro', 'tl zënter')}`,
    ];
    tooltip.replaceChildren(strong, value, ...lines.flatMap((line) => [document.createElement('br'), line]));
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

/* =================== Story =================== */

const stage = $<HTMLElement>('#stage');
let lastLayer = '';

function onStep(step: HTMLElement) {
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
    state.measure = (step.dataset.measure as Measure) ?? 'share';
    state.focus = (step.dataset.focus ?? '').split(' ').filter(Boolean);
    state.selected = '';
    renderLegend();
    renderMap();
    if (state.focus.length) requestAnimationFrame(renderLabels);
  }
}

/* =================== Explore =================== */

const select = $<HTMLSelectElement>('#municipality');
const reset = $<HTMLButtonElement>('#reset');
const download = $<HTMLAnchorElement>('#download');
const total = {
  consumed: land.soil.province.consumed,
  share: land.soil.province.share,
  growth: sum(land.soil.province.net),
  population: sum(ids.map((id) => places[id].population)),
};
const rankBy = (measure: Measure) => [...ids].sort((a, b) => scales[measure].value(places[b]) - scales[measure].value(places[a]));

function renderDetail() {
  const id = state.selected;
  const p = id ? places[id] : undefined;
  $('#detail-name').textContent = p ? name(id) : t('Südtirol insgesamt', 'Totale Alto Adige', 'Döt Südtirol');
  $('#detail-sealed').textContent = ha(p ? p.soil.consumed : total.consumed);
  $('#detail-share').textContent = `${oneDecimal.format(p ? p.soil.share : total.share)} % ${t('der Fläche', 'del territorio', 'dla superfice')}`;
  $('#detail-rank').textContent = p
    ? `${t('Rang', 'Posizione', 'Post')} ${rankBy(state.measure).indexOf(id) + 1} ${t('von', 'su', 'de')} ${ids.length} · ${$<HTMLElement>(`input[name="measure"][value="${state.measure}"] + span`).textContent}`
    : `${ids.length} ${t('Gemeinden', 'comuni', 'comuns')}`;
  $('#detail-growth').textContent = `+${haExact(p ? growthOf(p) : total.growth)}`;
  $('#detail-perhead').textContent = `${format.format(Math.round(p ? perHeadOf(p) : (total.consumed * 1e4) / total.population))} m²`;
  const central = p ? p.value.central : land.prices.province.central;
  const outer = p ? p.value.outer : land.prices.province.outer;
  $('#detail-central').textContent = `${format.format(central[0])}–${perM2(central[1])}`;
  $('#detail-outer').textContent = `${format.format(outer[0])}–${perM2(outer[1])}`;
  $('#detail-years').textContent = oneDecimal.format((central[1] * FLAT) / median);
  $('#detail-wage').textContent = p ? (p.jobs ? `${format.format(p.jobs.median)} €` : '–') : `${format.format(median)} €`;
  $('#detail-plot').textContent = p?.buildingLand ? `${format.format(p.buildingLand[0])}–${perM2(p.buildingLand[1])}` : '–';
  $('#detail-pop').textContent = format.format(p ? p.population : total.population);
  reset.hidden = !id;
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
    renderDetail();
  });
}

const header = [
  t('Gemeinde', 'Comune', 'Comun'), 'ISTAT', t('Einwohner', 'Abitanti', 'Abitanc'),
  t(`Versiegelt ${soilYear} ha`, `Consumato ${soilYear} ha`, `Fabriché ${soilYear} ha`), t('Versiegelt %', 'Consumato %', 'Fabriché %'),
  t(`Zuwachs ${firstYear}-${soilYear} ha`, `Aumento ${firstYear}-${soilYear} ha`, `Aumënt ${firstYear}-${soilYear} ha`), t('m² pro Kopf', 'm² per abitante', 'm² por persona'),
  t('Ortskern von €/m²', 'Centro da €/m²', 'Zënter da €/m²'), t('Ortskern bis €/m²', 'Centro a €/m²', 'Zënter a €/m²'),
  t('Randlage von €/m²', 'Periferia da €/m²', 'Periferia da €/m²'), t('Randlage bis €/m²', 'Periferia a €/m²', 'Periferia a €/m²'),
  t(`${FLAT} m² in Jahresgehältern`, `${FLAT} m² in stipendi annui`, `${FLAT} m² en paiamënc anuai`),
  t('Medianlohn Arbeitsort €', 'Retribuzione mediana comune di lavoro €', 'Paiamënt mediann comun de laur €'),
];
const rows = [...ids].sort((a, b) => name(a).localeCompare(name(b), lang === 'lld' ? 'de' : lang)).map((id) => {
  const p = places[id];
  return [`"${name(id)}"`, id, p.population, p.soil.consumed, p.soil.share, growthOf(p).toFixed(2), Math.round(perHeadOf(p)),
    p.value.central[0], p.value.central[1], p.value.outer[0], p.value.outer[1], yearsOf(p).toFixed(1), p.jobs?.median ?? ''].join(',');
});
download.href = URL.createObjectURL(new Blob([[header.map((h) => `"${h}"`).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }));

/* =================== Views =================== */

const storySlot = $<HTMLElement>('#story-map-slot');
const exploreSlot = $<HTMLElement>('#explore-map-slot');

const story = createStory({
  exploreKey: t('erkunden', 'esplora', 'descuri'),
  onStep,
  onExplore(param) {
    tooltip.hidden = true;
    exploreSlot.append(mapWrap, legend);
    state.focus = [];
    mapLabels.replaceChildren();
    clearMarkers(mapLabels);
    state.measure = $<HTMLInputElement>('input[name="measure"]:checked').value as Measure;
    if (param) select.value = places[param] ? param : '';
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
  if (story.state.view === 'story' && state.focus.length) renderLabels();
}).observe(document.body);
