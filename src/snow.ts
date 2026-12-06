import { condition, itemUrl, places, years, type Scope } from './snow-data';
import { langOf, translator } from './i18n';
import { saveProgress } from './ui';

const lang = langOf(document.documentElement.lang);
const t = translator(lang);
const select = (id: string) => document.querySelector<HTMLSelectElement>('#' + id)!;
const place = select('snow-place');
const birth = select('snow-birth');
const mapYear = select('snow-year');
const scope = select('snow-scope');
const calendar = [...document.querySelectorAll<HTMLButtonElement>('.winter-calendar button')];
const paths = [...document.querySelectorAll<SVGPathElement>('#municipal-map path[data-place]')];
const titles = {
  snow: t('Mehrheit verschneit','Prevale la neve','Preval la nëi'),
  bare: t('Mehrheit schneefrei','Prevale il suolo senza neve','Preval le terac'),
  open: t('Mehrheit offen','Esito incerto','Resultat nia tlêr'),
};
const marks = {snow:'❄', bare:'○', open:'?'};
const params = new URLSearchParams(location.search);
for (const [control, key] of [[place,'place'],[birth,'birth'],[scope,'scope'],[mapYear,'year']] as const) {
  const value = params.get(key);
  if ([...control.options].some(o => o.value === value)) control.value = value!;
}

function render() {
  const index = years.indexOf(Number(mapYear.value));
  const mode = scope.value as Scope;
  const data = places[place.value];
  const town = data[lang] || data.de;
  const region = mode === 'town' ? town : place.selectedOptions[0].text;
  const first = Math.max(Number(birth.value), years[0]);
  const inPeriod = years.filter(y => y >= first);
  const whiteYears = years.filter((y,i) => y >= first && condition(data.town[i]) === 'snow');
  const latest = whiteYears.at(-1);
  document.getElementById('winter-headline')!.textContent = latest
    ? t(`${town} war ${latest} nachweislich weiß.`, `L’ultimo Natale bianco documentato a ${town} è del ${latest}.`, `L’ultimo Nadé blanch documenté a ${town} é dl ${latest}.`)
    : t(`${town} · Kein weißes Weihnachtsfest im Zeitraum sicher belegt.`, `${town} · Nessun Natale bianco accertato nel periodo.`, `${town} · Degun Nadé blanch documenté te chësc tëmp.`);
  const unknown = years.filter((y,i) => y >= first && condition(data.town[i]) === 'open').length;
  document.getElementById('winter-period')!.textContent =
    t(`Hauptort · ${first}–${years.at(-1)} · ${whiteYears.length} von ${inPeriod.length} Weihnachten weiß, ${unknown} offen.`,
      `Abitato principale · ${first}–${years.at(-1)} · ${whiteYears.length} Natali bianchi su ${inPeriod.length}, ${unknown} incerti.`,
      `Paisc prinzipal · ${first}–${years.at(-1)} · ${whiteYears.length} da ${inPeriod.length} festes cun nëi, ${unknown} nia tlëres.`);
  calendar.forEach((button,i) => {
    const status = condition(data.town[i]);
    button.hidden = years[i] < first;
    button.dataset.state = status;
    button.firstElementChild!.textContent = marks[status];
    button.setAttribute('aria-label', years[i] + ' · ' + titles[status]);
    button.setAttribute('aria-pressed', String(i === index));
  });
  const selectedStatus = condition(data[mode][index]);
  for (const path of paths) {
    const id = path.dataset.place!;
    path.dataset.state = condition(places[id][mode][index]);
    path.classList.toggle('selected', id === place.value);
  }
  document.getElementById('snow-reading')!.textContent = `${region} · 25.12.${years[index]} · ${titles[selectedStatus]}`;
  const [white, bare, open] = data[mode][index];
  document.getElementById('snow-counts')!.textContent = t(
    `Von ${white+bare+open} Rasterzellen zeigen ${white} Schnee und ${bare} schneefreien Boden. ${open} sind unbeobachtet.`,
    `Su ${white+bare+open} celle, ${white} mostrano neve e ${bare} terreno senza neve. ${open} non sono osservate.`,
    `De ${white+bare+open} cëlores mostra ${white} nëi y ${bare} terac. ${open} é nia osservades.`);
  document.querySelector<HTMLAnchorElement>('#snow-source')!.href = itemUrl(index);
}

function update() {
  render();
  const url = new URL(location.href);
  for (const [key,value] of Object.entries({place:place.value, year:mapYear.value, birth:birth.value, scope:scope.value})) url.searchParams.set(key,value);
  history.replaceState(null,'',url);
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.winter-nav nav a')) link.search = url.search;
}

for (const control of [place,birth,mapYear,scope]) control.addEventListener('change', update);
calendar.forEach(button => button.addEventListener('click', () => {
  mapYear.value = button.dataset.year!;
  scope.value = 'town';
  update();
  document.getElementById('karte')!.scrollIntoView({block:'start'});
}));
for (const path of paths) path.addEventListener('click', () => {
  place.value = path.dataset.place!;
  update();
});
for (const link of document.querySelectorAll<HTMLAnchorElement>('.winter-nav nav a')) link.search = location.search;
render();
const sections = ['start','kalender','karte','winterklima'];
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) {
    saveProgress('snow',{step:sections.indexOf(entry.target.id),stepId:entry.target.id,total:sections.length});
  }
}, {rootMargin:'0px 0px -35% 0px'});
sections.forEach(id => observer.observe(document.getElementById(id)!));
