import emigration from './data/emigration.json';
import land from './data/land.json';
import { langOf, localeOf, nameOf, translator } from './i18n';
import { clearMarkers, numberedMarkers } from './maplabels';
import { createStory } from './story';

type Measure = 'rate' | 'net' | 'count';
type LandPlace = (typeof land.places)[keyof typeof land.places];
type EmiPlace = (typeof emigration.municipal.places)[keyof typeof emigration.municipal.places];

const lang = langOf(document.documentElement.lang);
const t = translator(lang);
const locale = localeOf(lang);
const format = new Intl.NumberFormat(locale);
const oneDecimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const landPlaces = land.places as Record<string, LandPlace>;
const places = emigration.municipal.places as Record<string, EmiPlace>;
const ids = Object.keys(places);
const years = emigration.municipal.years;
const firstYear = years[0];
const lastYear = years.at(-1)!;

const name = (id: string) => nameOf(landPlaces[id], id, lang);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const perMille = (v: number) => `${oneDecimal.format(v)} ‰`;
const signedRate = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${oneDecimal.format(Math.abs(v))} ‰`;
const signedInt = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${format.format(Math.abs(Math.round(v)))}`;
const perM2 = (v: number) => `${format.format(Math.round(v))} €/m²`;

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const $$ = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];

const state = { measure: 'rate' as Measure, focus: [] as string[], selected: '' };

/* =================== Map =================== */

const mapWrap = $<HTMLElement>('#map-wrap');
const legend = $<HTMLElement>('#legend');
const mapSvg = $<SVGSVGElement>('#municipal-map');
const mapPaths = $$<SVGPathElement>('#municipal-map path[data-place]');
const mapLabels = $<HTMLElement>('#map-labels');
const tooltip = $<HTMLElement>('#tooltip');

type Scale = {
  bins: number[];
  palette: string[];
  labels: string[];
  caption: string;
  value: (p: EmiPlace) => number;
  text: (p: EmiPlace) => string;
  sortDir: 'desc' | 'asc';
};

const scales: Record<Measure, Scale> = {
  rate: {
    bins: [0, 2.5, 3.2, 4.0, 4.8, 5.6, 6.5],
    palette: ['var(--s0)', 'var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'],
    labels: ['< 2,5', '2,5', '3,2', '4,0', '4,8', '5,6', '6,5 ‰'],
    caption: t(`Auswanderungen ital. Staatsbürger je 1.000/Jahr (${firstYear}–${lastYear})`, `Emigrazioni cittadini italiani ogni 1.000/anno (${firstYear}–${lastYear})`, `Emigraziuns zitadins talians vigni 1.000/ann (${firstYear}–${lastYear})`),
    value: (p) => p.itEmiRate,
    text: (p) => `${perMille(p.itEmiRate)} · ${format.format(p.itEmiSum)}`,
    sortDir: 'desc',
  },
  net: {
    bins: [-99, -5.0, -3.5, -2.5, -1.5, -0.5, 0],
    palette: ['var(--d0)', 'var(--d1)', 'var(--d2)', 'var(--d3)', 'var(--d4)', 'var(--d5)', 'var(--d6)'],
    labels: ['< −5', '−5', '−3,5', '−2,5', '−1,5', '−0,5', '≥ 0 ‰'],
    caption: t(`Netto-Auslandssaldo ital. Staatsbürger je 1.000/Jahr (${firstYear}–${lastYear})`, `Saldo estero netto cittadini italiani ogni 1.000/anno (${firstYear}–${lastYear})`, `Saldo ester net zitadins talians vigni 1.000/ann (${firstYear}–${lastYear})`),
    value: (p) => p.itNetRate,
    text: (p) => `${signedRate(p.itNetRate)} · ${signedInt(p.itNetSum)}`,
    sortDir: 'asc',
  },
  count: {
    bins: [0, 25, 50, 100, 200, 400, 800],
    palette: ['var(--s0)', 'var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'],
    labels: ['0', '25', '50', '100', '200', '400', '800+'],
    caption: t(`Ausgewanderte ital. Staatsbürger gesamt (${firstYear}–${lastYear})`, `Cittadini italiani emigrati in totale (${firstYear}–${lastYear})`, `Zitadins talians emigrá en total (${firstYear}–${lastYear})`),
    value: (p) => p.itEmiSum,
    text: (p) => `${format.format(p.itEmiSum)} ${t('Personen', 'persone', 'porsones')}`,
    sortDir: 'desc',
  },
};

function renderLegend() {
  const { labels, palette, caption } = scales[state.measure];
  const ramp = document.createElement('div');
  ramp.className = 'legend-ramp';
  for (const [index, label] of labels.entries()) {
    const step = document.createElement('span');
    const swatch = document.createElement('i');
    swatch.style.background = palette[index];
    step.append(swatch, label);
    ramp.append(step);
  }
  const title = document.createElement('span');
  title.className = 'legend-title';
  title.textContent = caption;
  legend.replaceChildren(title, ramp);
}

function renderMap() {
  const { bins, palette, value, text, caption } = scales[state.measure];
  for (const path of mapPaths) {
    const id = path.dataset.place!;
    const p = places[id];
    const v = value(p);
    const idx = Math.max(0, bins.findLastIndex((start) => v >= start));
    path.style.fill = palette[idx];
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
    const lp = landPlaces[id];
    const strong = document.createElement('strong');
    strong.textContent = name(id);
    const value = document.createElement('span');
    value.className = 'tip-value';
    value.textContent = scales[state.measure].text(p);
    const lines = [
      `${format.format(p.itEmiSum)} ${t('weg', 'partiti', 'demez')} · ${format.format(p.itImmSum)} ${t('zugezogen', 'arrivati', 'gnüs')} (${firstYear}–${lastYear})`,
      `${t('Wohnung', 'Casa', 'Ćiasa')}: ${perM2(lp.value.central[1])}`,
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
    state.measure = (step.dataset.measure as Measure) ?? 'rate';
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
const sparkEl = $<HTMLElement>('#detail-spark');

const mStart = emigration.series.years.indexOf(firstYear);
const provEmi = emigration.series.itEmi.slice(mStart);
const provImm = emigration.series.itImm.slice(mStart);
const provItPop = emigration.series.itPop.slice(mStart);
const provTotal = {
  itEmi: provEmi,
  itImm: provImm,
  itEmiSum: sum(provEmi),
  itImmSum: sum(provImm),
  itNetSum: sum(provImm) - sum(provEmi),
  itEmiRate: (sum(provEmi) / sum(provItPop)) * 1000,
  itNetRate: ((sum(provImm) - sum(provEmi)) / sum(provItPop)) * 1000,
  popLast: sum(ids.map((id) => places[id].popLast)),
};

const rankBy = (measure: Measure) => {
  const { value, sortDir } = scales[measure];
  return [...ids].sort((a, b) => (sortDir === 'desc' ? value(places[b]) - value(places[a]) : value(places[a]) - value(places[b])));
};

function renderSpark(emiArr: number[], immArr: number[]) {
  const max = Math.max(1, ...emiArr, ...immArr);
  const W = 280, H = 74, L = 4, R = 276, T = 10, B = 56;
  const band = (R - L) / years.length;
  const bw = Math.min(13, band * 0.36);
  const y = (v: number) => B - (v / max) * (B - T);
  const bars = years.map((yr, i) => {
    const cx = L + i * band + band / 2;
    const hE = B - y(emiArr[i]);
    const hI = B - y(immArr[i]);
    return `<rect x="${(cx - bw - 1).toFixed(1)}" y="${y(emiArr[i]).toFixed(1)}" width="${bw.toFixed(1)}" height="${hE.toFixed(1)}" rx="2" fill="var(--warm)" />`
      + `<rect x="${(cx + 1).toFixed(1)}" y="${y(immArr[i]).toFixed(1)}" width="${bw.toFixed(1)}" height="${hI.toFixed(1)}" rx="2" fill="var(--accent)" />`
      + `<text x="${cx.toFixed(1)}" y="${H - 4}" text-anchor="middle" font-size="9" fill="var(--ink-2)">${String(yr).slice(2)}${yr === emigration.series.provisionalYear ? '*' : ''}</text>`;
  }).join('');
  sparkEl.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="emi-spark-svg"><line x1="${L}" x2="${R}" y1="${B}" y2="${B}" stroke="var(--line)" />${bars}</svg>`
    + `<p class="emi-spark-legend"><span><i style="background:var(--warm)"></i>${t('Ausgewandert', 'Emigrati', 'Emigrá')}</span><span><i style="background:var(--accent)"></i>${t('Zugezogen', 'Arrivati', 'Gnüs')}</span></p>`;
}

function renderDetail() {
  const id = state.selected;
  const p = id ? places[id] : undefined;
  const lp = id ? landPlaces[id] : undefined;
  const cur = p ?? provTotal;
  $('#detail-name').textContent = p ? name(id) : t('Südtirol insgesamt', 'Totale Alto Adige', 'Döt Südtirol');
  $('#detail-rate').textContent = perMille(cur.itEmiRate);
  $('#detail-net').textContent = `${t('Saldo', 'Saldo', 'Saldo')} ${signedRate(cur.itNetRate)}`;
  $('#detail-rank').textContent = p
    ? `${t('Rang', 'Posizione', 'Post')} ${rankBy(state.measure).indexOf(id) + 1} ${t('von', 'su', 'de')} ${ids.length} · ${$<HTMLElement>(`input[name="measure"][value="${state.measure}"] + span`).textContent}`
    : `${ids.length} ${t('Gemeinden', 'comuni', 'comuns')}`;
  $('#detail-emi').textContent = format.format(cur.itEmiSum);
  $('#detail-imm').textContent = format.format(cur.itImmSum);
  $('#detail-netsum').textContent = signedInt(cur.itNetSum);
  const central = lp ? lp.value.central : land.prices.province.central;
  $('#detail-price').textContent = `${format.format(central[0])}–${perM2(central[1])}`;
  $('#detail-wage').textContent = lp ? (lp.jobs ? `${format.format(lp.jobs.median)} €` : '–') : `${format.format(land.wages.median.at(-1)!)} €`;
  const employees = lp ? lp.jobs?.employees : land.wages.employees.at(-1);
  $('#detail-jobs').textContent = employees == null ? '–' : format.format(employees);
  $('#detail-pop').textContent = format.format(cur.popLast);
  renderSpark(cur.itEmi, cur.itImm);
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
  t('Gemeinde', 'Comune', 'Comun'), 'ISTAT',
  t(`Einwohner ${lastYear}`, `Abitanti ${lastYear}`, `Abitanc ${lastYear}`),
  t(`Ital. Auswanderer ${firstYear}-${lastYear}`, `Emigrati italiani ${firstYear}-${lastYear}`, `Emigrá talians ${firstYear}-${lastYear}`),
  t(`Zuzüge ital. Staatsbürger aus dem Ausland ${firstYear}-${lastYear}`, `Arrivi di italiani dall’estero ${firstYear}-${lastYear}`, `Zitadins talians gnüs dal ester ${firstYear}-${lastYear}`),
  t(`Netto-Saldo ${firstYear}-${lastYear}`, `Saldo netto ${firstYear}-${lastYear}`, `Saldo net ${firstYear}-${lastYear}`),
  t('Quote ‰/Jahr', 'Tasso ‰/anno', 'Cuota ‰/ann'),
  t('Saldo ‰/Jahr', 'Saldo ‰/anno', 'Saldo ‰/ann'),
  t(`Wohnung Ortskern max €/m² (${land.prices.year})`, `Casa centro max €/m² (${land.prices.year})`, `Ćiasa zënter max €/m² (${land.prices.year})`),
  t(`Medianlohn Arbeitsort € (${land.wages.years.at(-1)})`, `Retribuzione mediana lavoro € (${land.wages.years.at(-1)})`, `Paiamënt mediann laur € (${land.wages.years.at(-1)})`),
];
const rows = [...ids].sort((a, b) => name(a).localeCompare(name(b), lang === 'lld' ? 'de' : lang)).map((id) => {
  const p = places[id];
  const lp = landPlaces[id];
  return [
    `"${name(id)}"`, id, p.popLast, p.itEmiSum, p.itImmSum, p.itNetSum,
    p.itEmiRate.toFixed(2), p.itNetRate.toFixed(2), lp.value.central[1], lp.jobs?.median ?? '',
  ].join(',');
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
