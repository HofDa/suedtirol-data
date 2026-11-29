import * as Plot from '@observablehq/plot';
import data from './data/tourism.json';

const lang = document.documentElement.lang === 'it' ? 'it' : 'de';
const de = lang === 'de';
const format = new Intl.NumberFormat(de ? 'de-IT' : 'it-IT');
const places = data.places as Record<string, { de: string; it: string; nights: (number | null)[] }>;
const min = data.years[0];
const max = data.years.at(-1)!;
const slider = document.querySelector<HTMLInputElement>('#year')!;
const select = document.querySelector<HTMLSelectElement>('#municipality')!;
const play = document.querySelector<HTMLButtonElement>('#play')!;
const yearValue = document.querySelector<HTMLOutputElement>('#year-value')!;
const count = document.querySelector<HTMLElement>('#count')!;
const period = document.querySelector<HTMLElement>('#detail-period')!;
const chart = document.querySelector<HTMLElement>('#chart')!;
const download = document.querySelector<HTMLAnchorElement>('#download')!;
const legend = document.querySelector<HTMLElement>('#legend')!;
const paths = [...document.querySelectorAll<SVGPathElement>('path[data-place]')];
const missing = de ? 'Keine Daten' : 'Dati mancanti';
const colors = ['#f7faf7', '#c9e5cf', '#81bd99', '#398460', '#12513b'];
const bins = [0, 1, 10_000, 100_000, 500_000];
const labels = ['0', '< 10.000', '10.000–99.999', '100.000–499.999', '≥ 500.000', missing];
const noColor = '#d5d9de';
let timer: number | undefined;
let downloadUrl: string | undefined;

for (const [index, label] of labels.entries()) {
  const item = document.createElement('span');
  const swatch = document.createElement('i');
  swatch.style.backgroundColor = colors[index] ?? noColor;
  swatch.setAttribute('aria-hidden', 'true');
  item.append(swatch, label);
  legend.append(item);
}

function refresh(updateDownload = false) {
  const year = Number(slider.value);
  const index = year - min;
  const selected = select.value;
  const series = selected ? places[selected].nights : data.provincial;
  const value = series[index];
  yearValue.value = String(year);
  count.textContent = value == null ? missing : format.format(value);
  period.textContent = `${de ? 'Übernachtungen' : 'Pernottamenti'} · ${year}`;
  for (const path of paths) {
    const id = path.dataset.place!;
    const place = places[id];
    const nights = place.nights[index];
    path.style.fill = nights == null ? noColor : colors[bins.findLastIndex((start) => nights >= start)];
    path.classList.toggle('selected', id === selected);
    path.querySelector('title')!.textContent = `${place[lang]} · ${nights == null ? missing : format.format(nights)}`;
  }

  const points = data.years.map((year, index) => ({ year, nights: series[index] ?? NaN }));
  const axis = new Intl.NumberFormat(de ? 'de-IT' : 'it-IT', { notation: 'compact' });
  chart.replaceChildren(Plot.plot({
    width: 340,
    height: 175,
    marginLeft: 43,
    marginRight: 20,
    x: { label: null, domain: [min, max], ticks: [1950, 1975, 2000, 2025], tickFormat: String },
    y: { label: null, grid: true, zero: true, ticks: 4, tickFormat: (value) => axis.format(Number(value)) },
    ariaLabel: `${select.selectedOptions[0].textContent} · ${de ? 'Übernachtungen seit 1950' : 'Pernottamenti dal 1950'}`,
    marks: [
      Plot.ruleX([year], { stroke: '#73867c', strokeDasharray: '3,3' }),
      Plot.lineY(points, { x: 'year', y: 'nights', stroke: '#125b46', strokeWidth: 2.5 }),
      Plot.dot(value == null ? [] : [{ year, nights: value }], { x: 'year', y: 'nights', r: 4, fill: '#125b46' }),
    ],
  }));

  if (updateDownload) {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    const rows = data.years.map((year, index) => `${year},${series[index] ?? ''}`);
    const csv = [de ? 'Jahr,Übernachtungen' : 'Anno,Pernottamenti', ...rows].join('\r\n');
    downloadUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    download.href = downloadUrl;
    download.download = `tourismus-${selected || 'suedtirol'}.csv`;
  }
}

function stop() {
  window.clearInterval(timer);
  timer = undefined;
  play.setAttribute('aria-pressed', 'false');
  play.textContent = de ? 'Abspielen' : 'Riproduci';
}

slider.addEventListener('input', () => {
  stop();
  refresh();
});
select.addEventListener('change', () => refresh(true));
for (const path of paths) {
  path.addEventListener('click', () => {
    select.value = path.dataset.place!;
    refresh(true);
  });
}
play.addEventListener('click', () => {
  if (timer !== undefined) {
    stop();
    return;
  }
  if (Number(slider.value) === max) slider.value = String(min);
  refresh();
  play.setAttribute('aria-pressed', 'true');
  play.textContent = de ? 'Pause' : 'Pausa';
  timer = window.setInterval(() => {
    slider.value = String(Number(slider.value) + 1);
    refresh();
    if (Number(slider.value) === max) stop();
  }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 650 : 220);
});
refresh(true);
