import { condition, itemUrl, places, years, type Scope } from './snow-data';
import { langOf, translator } from './i18n';
import { buzz, getHomePlace, initMenus, initTheme, reducedMotion, saveProgress, setHomePlace, toast } from './ui';

initMenus();
initTheme();

const lang = langOf(document.documentElement.lang);
const t = translator(lang);
const main = document.querySelector<HTMLElement>('.winter-main')!;
const select = (id: string) => document.querySelector<HTMLSelectElement>('#' + id)!;
const place = select('snow-place');
const birth = select('snow-birth');
const mapYear = select('snow-year');
const scope = select('snow-scope');
const scopeRadios = [...document.querySelectorAll<HTMLInputElement>('input[name="snow-scope-radio"]')];
const slider = document.querySelector<HTMLInputElement>('#snow-slider')!;
const yearLabel = document.querySelector<HTMLOutputElement>('#snow-year-label')!;
const playBtn = document.querySelector<HTMLButtonElement>('#snow-play')!;
const pinBtn = document.querySelector<HTMLButtonElement>('#snow-pin')!;
const diceBtn = document.querySelector<HTMLButtonElement>('#snow-dice')!;
const quickWrap = document.querySelector<HTMLElement>('#snow-quick')!;
const calendar = [...document.querySelectorAll<HTMLButtonElement>('.winter-calendar button')];
const calendarWrap = document.querySelector<HTMLElement>('.winter-calendar')!;
const mapWrap = document.querySelector<HTMLElement>('#map-wrap')!;
const tooltip = document.querySelector<HTMLElement>('#tooltip')!;
const paths = [...document.querySelectorAll<SVGPathElement>('#municipal-map path[data-place]')];
const langLinks = [...document.querySelectorAll<HTMLAnchorElement>('.winter-langs a')];

const titles = {
  snow: t('Mehrheit verschneit', 'Prevale la neve', 'Preval la nëi'),
  bare: t('Mehrheit schneefrei', 'Prevale il suolo senza neve', 'Preval le terac'),
  open: t('Mehrheit offen', 'Esito incerto', 'Resultat nia tlêr'),
};
const marks = { snow: '❄', bare: '○', open: '?' };
const firstYear = years[0];
const lastYear = years.at(-1)!;
const allPlaceIds = [...place.options].map((o) => o.value);
const placeNames = new Map([...place.options].map((o) => [o.value, o.text]));

// Respect URL params; otherwise default to saved Home Municipality if set.
const params = new URLSearchParams(location.search);
if (!params.get('place')) {
  const home = getHomePlace();
  if (home && places[home]) place.value = home;
}
for (const [control, key] of [[place, 'place'], [birth, 'birth'], [scope, 'scope'], [mapYear, 'year']] as const) {
  const value = params.get(key);
  if ([...control.options].some((o) => o.value === value)) control.value = value!;
}

let timer = 0;

function stopPlay() {
  window.clearInterval(timer);
  timer = 0;
  playBtn.setAttribute('aria-pressed', 'false');
}

function setMeter(el: HTMLElement, counts: [number, number, number]) {
  const total = Math.max(1, counts[0] + counts[1] + counts[2]);
  const [snowBar, bareBar, openBar] = [...el.querySelectorAll<HTMLElement>('i')];
  snowBar.style.flexGrow = String(counts[0] / total);
  bareBar.style.flexGrow = String(counts[1] / total);
  openBar.style.flexGrow = String(counts[2] / total);
  snowBar.hidden = counts[0] === 0;
  bareBar.hidden = counts[1] === 0;
  openBar.hidden = counts[2] === 0;
}

function renderQuickChips() {
  const home = getHomePlace();
  const baseIds = ['021008', '021077', '021026', '021051', '021011'].filter((id) => id !== home && places[id]);
  const chips: HTMLElement[] = [];
  if (home && places[home]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `quick-chip home${place.value === home ? ' on' : ''}`;
    b.innerHTML = `<span class="star" aria-hidden="true">★</span> ${placeNames.get(home) ?? home}`;
    b.addEventListener('click', () => { buzz(6); place.value = home; animateCalendar(); update(); });
    chips.push(b);
  }
  for (const id of baseIds.slice(0, home ? 4 : 5)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `quick-chip${place.value === id ? ' on' : ''}`;
    b.textContent = placeNames.get(id) ?? id;
    b.addEventListener('click', () => { buzz(6); place.value = id; animateCalendar(); update(); });
    chips.push(b);
  }
  quickWrap.replaceChildren(...chips);
}

function animateCalendar() {
  if (reducedMotion()) return;
  calendarWrap.classList.remove('cascading');
  void calendarWrap.offsetWidth;
  calendarWrap.classList.add('cascading');
}

function syncPin() {
  const isHome = getHomePlace() === place.value;
  pinBtn.classList.toggle('is-pinned', isHome);
  pinBtn.setAttribute('aria-pressed', String(isHome));
  pinBtn.title = isHome ? main.dataset.pinSaved! : main.dataset.pinAdd!;
}

function render() {
  const index = years.indexOf(Number(mapYear.value));
  const mode = scope.value as Scope;
  const data = places[place.value];
  const town = data[lang] || data.de;
  const region = mode === 'town' ? town : place.selectedOptions[0].text;
  const first = Math.max(Number(birth.value), years[0]);
  const inPeriod = years.filter((y) => y >= first);
  const whiteYears = years.filter((y, i) => y >= first && condition(data.town[i]) === 'snow');
  const bareCount = years.filter((y, i) => y >= first && condition(data.town[i]) === 'bare').length;
  const unknown = years.filter((y, i) => y >= first && condition(data.town[i]) === 'open').length;
  const latest = whiteYears.at(-1);

  document.getElementById('winter-headline')!.textContent = latest
    ? t(`${town} war ${latest} nachweislich weiß.`, `L’ultimo Natale bianco documentato a ${town} è del ${latest}.`, `L’ultimo Nadé blanch documenté a ${town} é dl ${latest}.`)
    : t(`${town} · Kein weißes Weihnachtsfest im Zeitraum sicher belegt.`, `${town} · Nessun Natale bianco accertato nel periodo.`, `${town} · Degun Nadé blanch documenté te chësc tëmp.`);
  document.getElementById('winter-period')!.textContent =
    t(`Hauptort · ${first}–${lastYear} · ${whiteYears.length} von ${inPeriod.length} Weihnachten weiß, ${bareCount} schneefrei, ${unknown} offen.`,
      `Abitato principale · ${first}–${lastYear} · ${whiteYears.length} Natali bianchi su ${inPeriod.length}, ${bareCount} senza neve, ${unknown} incerti.`,
      `Paisc prinzipal · ${first}–${lastYear} · ${whiteYears.length} da ${inPeriod.length} festes cun nëi, ${bareCount} zënza nëi, ${unknown} nia tlëres.`);
  setMeter(document.getElementById('winter-meter')!, [whiteYears.length, bareCount, unknown]);

  calendar.forEach((button, i) => {
    const status = condition(data.town[i]);
    button.hidden = years[i] < first;
    button.dataset.state = status;
    button.firstElementChild!.textContent = marks[status];
    button.setAttribute('aria-label', years[i] + ' · ' + titles[status]);
    button.setAttribute('aria-pressed', String(i === index));
  });

  // Sync slider, year badge & scope radios
  slider.value = String(years[index]);
  slider.style.setProperty('--p', String((years[index] - firstYear) / (lastYear - firstYear)));
  yearLabel.value = `25.12.${years[index]}`;
  for (const r of scopeRadios) r.checked = r.value === mode;

  const selectedStatus = condition(data[mode][index]);
  for (const path of paths) {
    const id = path.dataset.place!;
    path.dataset.state = condition(places[id][mode][index]);
    path.classList.toggle('selected', id === place.value);
  }
  const selectedPath = paths.find((p) => p.dataset.place === place.value);
  selectedPath?.parentNode?.appendChild(selectedPath);

  document.getElementById('snow-reading')!.textContent = `${region} · 25.12.${years[index]}`;
  const badge = document.getElementById('snow-state-badge')!;
  badge.dataset.state = selectedStatus;
  badge.textContent = `${marks[selectedStatus]} ${titles[selectedStatus]}`;

  const [white, bare, open] = data[mode][index];
  setMeter(document.getElementById('snow-cell-meter')!, [white, bare, open]);
  document.getElementById('snow-counts')!.textContent = t(
    `Von ${white + bare + open} Rasterzellen zeigen ${white} Schnee und ${bare} schneefreien Boden. ${open} sind unbeobachtet.`,
    `Su ${white + bare + open} celle, ${white} mostrano neve e ${bare} terreno senza neve. ${open} non sono osservate.`,
    `De ${white + bare + open} cëlores mostra ${white} nëi y ${bare} terac. ${open} é nia osservades.`);
  document.querySelector<HTMLAnchorElement>('#snow-source')!.href = itemUrl(index);
  syncPin();
  renderQuickChips();
}

function update() {
  render();
  const url = new URL(location.href);
  for (const [key, value] of Object.entries({ place: place.value, year: mapYear.value, birth: birth.value, scope: scope.value })) url.searchParams.set(key, value);
  history.replaceState(null, '', url);
  for (const link of langLinks) link.search = url.search;
}

place.addEventListener('change', () => { animateCalendar(); update(); });
birth.addEventListener('change', () => { animateCalendar(); update(); });
mapYear.addEventListener('change', () => { stopPlay(); update(); });
scope.addEventListener('change', update);
for (const r of scopeRadios) {
  r.addEventListener('change', () => {
    buzz(5);
    scope.value = r.value;
    update();
  });
}

slider.addEventListener('input', () => {
  stopPlay();
  mapYear.value = slider.value;
  update();
});

playBtn.addEventListener('click', () => {
  buzz(6);
  if (timer) return stopPlay();
  if (reducedMotion()) {
    mapYear.value = String(lastYear);
    update();
    return;
  }
  let cur = Number(mapYear.value) >= lastYear ? firstYear : Number(mapYear.value);
  playBtn.setAttribute('aria-pressed', 'true');
  mapYear.value = String(cur);
  update();
  timer = window.setInterval(() => {
    cur++;
    mapYear.value = String(cur);
    update();
    if (cur >= lastYear) stopPlay();
  }, 520);
});

diceBtn.addEventListener('click', () => {
  diceBtn.classList.remove('rolling');
  void diceBtn.offsetWidth;
  diceBtn.classList.add('rolling');
  buzz(8);
  const pick = allPlaceIds[Math.floor(Math.random() * allPlaceIds.length)];
  place.value = pick;
  animateCalendar();
  update();
  window.setTimeout(() => diceBtn.classList.remove('rolling'), 520);
});

pinBtn.addEventListener('click', () => {
  const id = place.value;
  const isHome = getHomePlace() === id;
  setHomePlace(isHome ? '' : id);
  buzz(10);
  syncPin();
  renderQuickChips();
  const label = placeNames.get(id) ?? id;
  toast(isHome ? main.dataset.pinRemoved! : main.dataset.pinToast!.replace('{name}', label), undefined, 2400);
});

calendar.forEach((button) => button.addEventListener('click', () => {
  buzz(6);
  stopPlay();
  mapYear.value = button.dataset.year!;
  scope.value = 'town';
  update();
  document.getElementById('karte')!.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
}));

for (const path of paths) {
  path.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const id = path.dataset.place!;
    const mode = scope.value as Scope;
    const idx = years.indexOf(Number(mapYear.value));
    const [w, b, o] = places[id][mode][idx];
    const st = condition([w, b, o]);
    const label = mode === 'town' ? (places[id][lang] || places[id].de) : (placeNames.get(id) ?? id);
    tooltip.innerHTML = `<strong>${label}</strong><span class="tip-value">${marks[st]} ${titles[st]}</span><br>${w} ❄ · ${b} ○ · ${o} ?`;
    const box = mapWrap.getBoundingClientRect();
    tooltip.hidden = false;
    tooltip.style.left = `${Math.min(Math.max(event.clientX - box.left, 95), box.width - 95)}px`;
    tooltip.style.top = `${event.clientY - box.top}px`;
  });
  path.addEventListener('pointerleave', () => { tooltip.hidden = true; });
  path.addEventListener('click', () => {
    buzz(6);
    place.value = path.dataset.place!;
    animateCalendar();
    update();
  });
}

for (const link of langLinks) link.search = location.search;
render();

const sections = ['start', 'kalender', 'karte', 'winterklima'];
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) if (entry.isIntersecting) {
    saveProgress('snow', { step: sections.indexOf(entry.target.id), stepId: entry.target.id, total: sections.length });
  }
}, { rootMargin: '0px 0px -35% 0px' });
sections.forEach((id) => observer.observe(document.getElementById(id)!));
