import apples from './data/apples.json';
import tourism from './data/tourism.json';
import { langOf, localeOf, nameOf, translator } from './i18n';
import { createStory } from './story';
import { clearMarkers, numberedMarkers } from './maplabels';

type Measure = 'share' | 'fruit' | 'vineyard' | 'farms';
type Census = { fruit: number; vineyard: number; farmland: number; fruitFarms: number };

const lang = langOf(document.documentElement.lang);
const t = translator(lang);
const locale = localeOf(lang);
const format = new Intl.NumberFormat(locale);
const oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const places = tourism.places as Record<string, { de: string; it: string }>;
const census = apples.census as Record<string, Census>;
const ids = Object.keys(census);
const name = (id: string) => nameOf(places[id], id, lang);
const ha = (value: number) => `${format.format(Math.round(value))} ha`;
const shareOf = (c: Census) => (c.farmland ? (c.fruit / c.farmland) * 100 : 0);

const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const $$ = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];

const state = { measure: 'share' as Measure, focus: new Set<string>(), selected: '' };
const byFruit = [...ids].sort((a, b) => census[b].fruit - census[a].fruit);
const total = ids.reduce((sum, id) => ({
  fruit: sum.fruit + census[id].fruit,
  vineyard: sum.vineyard + census[id].vineyard,
  farmland: sum.farmland + census[id].farmland,
  fruitFarms: sum.fruitFarms + census[id].fruitFarms,
}), { fruit: 0, vineyard: 0, farmland: 0, fruitFarms: 0 });

/* =================== Map =================== */

const mapWrap = $<HTMLElement>('#map-wrap');
const legend = $<HTMLElement>('#legend');
const mapSvg = $<SVGSVGElement>('#municipal-map');
const mapPaths = $$<SVGPathElement>('#municipal-map path[data-place]');
const mapLabels = $<HTMLElement>('#map-labels');
const tooltip = $<HTMLElement>('#tooltip');

const scales: Record<Measure, { bins: number[]; labels: string[]; caption: string; value: (c: Census) => number }> = {
  share: {
    bins: [0, 1, 5, 10, 25, 50, 75],
    labels: ['0', '1 %', '5 %', '10 %', '25 %', '50 %', '75 %'],
    caption: t('Anteil der Obstanlagen an der landwirtschaftlichen Fläche, 2020', 'Quota di frutteti sulla superficie agricola, 2020', 'Pert dles pomeredes sön la superfice agricola, 2020'),
    value: shareOf,
  },
  fruit: {
    bins: [0, 1, 25, 100, 250, 500, 1000],
    labels: ['0', '1', '25', '100', '250', '500', '1.000 ha'],
    caption: t('Obstfläche in Hektar, 2020', 'Superficie a frutta in ettari, 2020', 'Superfice da früt in ettars, 2020'),
    value: (c) => c.fruit,
  },
  vineyard: {
    bins: [0, 1, 25, 100, 250, 500, 1000],
    labels: ['0', '1', '25', '100', '250', '500', '1.000 ha'],
    caption: t('Weinbaufläche in Hektar, 2020', 'Superficie a vite in ettari, 2020', 'Superfice da vigna in ettars, 2020'),
    value: (c) => c.vineyard,
  },
  farms: {
    bins: [0, 1, 10, 25, 50, 100, 200],
    labels: ['0', '1', '10', '25', '50', '100', '200'],
    caption: t('Betriebe mit Obstanlagen, 2020', 'Aziende con frutteti, 2020', 'Aziendes cun pomeredes, 2020'),
    value: (c) => c.fruitFarms,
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
    const v = value(census[id]);
    path.style.fill = `var(--s${Math.max(0, bins.findLastIndex((start) => v >= start))})`;
    path.dataset.tipLabel = name(id);
    path.dataset.tip = state.measure === 'share' ? `${oneDecimal.format(v)} %` : state.measure === 'farms' ? format.format(v) : `${format.format(Math.round(v))} ha`;
    path.dataset.tipSub = scales[state.measure].caption;
    path.classList.toggle('hl', state.focus.has(id));
    path.classList.toggle('selected', id === state.selected);
  }
  mapSvg.classList.toggle('focus', state.focus.size > 0);
  const selected = mapPaths.find((path) => path.dataset.place === state.selected);
  selected?.parentNode?.appendChild(selected);
}

function renderLabels() {
  mapLabels.replaceChildren();
  if (state.focus.size > 1) {
    numberedMarkers({ layer: mapLabels, svg: mapSvg, paths: mapPaths, ids: [...state.focus], name });
    return;
  }
  clearMarkers(mapLabels);
  const view = mapSvg.viewBox.baseVal;
  for (const path of mapPaths) {
    const id = path.dataset.place!;
    if (!state.focus.has(id)) continue;
    const box = path.getBBox();
    const label = document.createElement('span');
    label.style.left = `${((box.x + box.width / 2) / view.width) * 100}%`;
    label.style.top = `${((box.y + box.height / 2) / view.height) * 100}%`;
    label.textContent = name(id);
    mapLabels.append(label);
  }
  // Nudge overlapping labels apart, top to bottom.
  const placed: DOMRect[] = [];
  const labels = [...mapLabels.children].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top) as HTMLElement[];
  for (const label of labels) {
    let shift = 0;
    let box = label.getBoundingClientRect();
    for (let tries = 0; tries < 6 && placed.some((o) => box.left < o.right && box.right > o.left && box.top < o.bottom + 1 && box.bottom > o.top - 1); tries++) {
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
    const c = census[path.dataset.place!];
    tooltip.innerHTML = `<strong>${name(path.dataset.place!)}</strong><span class="tip-value">${ha(c.fruit)}</span> ${t('Obst', 'frutta', 'früt')}`
      + `<br>${oneDecimal.format(shareOf(c))} % ${t('der Agrarfläche', 'della sup. agricola', 'dla superfice agricola')}<br>${ha(c.vineyard)} ${t('Wein', 'vite', 'vigna')}`;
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
  mapLabels.replaceChildren();
  clearMarkers(mapLabels);
  const layer = stage.querySelector<HTMLElement>(`.layer-${step.dataset.layer}`);
  // Replay the layer's entrance animation when the story arrives at it from another layer.
  const entering = step.dataset.layer !== lastLayer;
  lastLayer = step.dataset.layer!;
  if (layer && entering) {
    layer.classList.remove('enter');
    requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('enter')));
  }
  if (step.dataset.layer === 'map') {
    state.measure = (step.dataset.measure as Measure) ?? 'share';
    state.focus = new Set((step.dataset.focus ?? '').split(' ').filter(Boolean));
    state.selected = '';
    renderLegend();
    renderMap();
    if (state.focus.size) requestAnimationFrame(renderLabels);
  }
}

/* =================== Explore =================== */

const select = $<HTMLSelectElement>('#municipality');
const reset = $<HTMLButtonElement>('#reset');
const download = $<HTMLAnchorElement>('#download');

function renderDetail() {
  const c = state.selected ? census[state.selected] : total;
  $('#detail-name').textContent = `${state.selected ? name(state.selected) : t('Südtirol insgesamt', 'Totale Alto Adige', 'Döt Südtirol')} · 2020`;
  $('#detail-fruit').textContent = ha(c.fruit);
  $('#detail-share').textContent = `${oneDecimal.format(shareOf(c))} % ${t('der Agrarfläche', 'della sup. agricola', 'dla superfice agricola')}`;
  $('#detail-rank').textContent = state.selected
    ? `${t('Rang', 'Posizione', 'Post')} ${byFruit.indexOf(state.selected) + 1} ${t('von', 'su', 'de')} ${ids.length}`
    : `${ids.length} ${t('Gemeinden', 'comuni', 'comuns')}`;
  $('#detail-farms').textContent = format.format(c.fruitFarms);
  $('#detail-vineyard').textContent = ha(c.vineyard);
  $('#detail-farmland').textContent = ha(c.farmland);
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

const header = [t('Gemeinde', 'Comune', 'Comun'), 'ISTAT', t('Obst ha', 'Frutta ha', 'Früt ha'), t('Obst-Anteil %', 'Quota frutta %', 'Pert früt %'), t('Wein ha', 'Vite ha', 'Vigna ha'), t('Agrarfläche ha', 'SAU ha', 'Superfice agricola ha'), t('Obstbetriebe', 'Aziende frutticole', 'Aziendes da früt')];
const rows = byFruit.map((id) => {
  const c = census[id];
  return [`"${name(id)}"`, id, c.fruit.toFixed(2), shareOf(c).toFixed(1), c.vineyard.toFixed(2), c.farmland.toFixed(2), c.fruitFarms].join(',');
});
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
    mapLabels.replaceChildren();
  clearMarkers(mapLabels);
    state.measure = $<HTMLInputElement>('input[name="measure"]:checked').value as Measure;
    if (param) select.value = census[param] ? param : '';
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
