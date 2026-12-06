// Guests as a population: overnight stays turned into the number of guests present on an average night.
//   ASTAT, Zeitreihe zum Tourismus 1959–2025 (astat data 06/2026), Tab. 4: overnight stays per month
//   ASTAT, Demografische Daten 2024 (astat data 02/2026): Tab. 1.1 municipal area, Tab. 1.2 population 1970–2024
//   ASTAT news "Tourismus - August 2026" (provisional monthly figure)
// Municipal overnight stays come from src/data/tourism.json (npm run import), population 2025, built-up land
// and apartment prices from src/data/land.json (npm run import:land).
// Usage: node scripts/import-guests.mjs [zeitreihe.xlsx demografie.xlsx]
import { readFileSync, writeFileSync } from 'node:fs';
import xlsx from 'xlsx';

const sources = {
  series: 'https://assets-eu-01.kc-usercontent.com/b5376750-8076-01cf-17d2-d343e29778a7/563eebc1-3420-489d-9986-e6a5925a7f43/astat%20data%2006_2026%20Zeitreihe.xlsx',
  demography: 'https://assets-eu-01.kc-usercontent.com/b5376750-8076-01cf-17d2-d343e29778a7/59336b1e-e319-4ff8-b0d1-40281ea090c6/astat%20data%2002_2026.xlsx',
  latest: 'https://deliver.kontent.ai/b5376750-8076-01cf-17d2-d343e29778a7/items/tourismus___august_2026',
};

async function load(path, url) {
  if (path) return readFileSync(path);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

const [seriesFile, demographyFile] = process.argv.slice(2);
const [seriesBuf, demographyBuf, latestBuf] = await Promise.all([
  load(seriesFile, sources.series), load(demographyFile, sources.demography), load(undefined, sources.latest),
]);
const rows = (buffer, sheet) => xlsx.utils.sheet_to_json(xlsx.read(buffer).Sheets[sheet], { header: 1 });

/* ---------- Overnight stays per month (column F holds the month as an Excel date) ---------- */
const monthly = { years: [], nights: [] };
for (const r of rows(seriesBuf, 'Tab. 4')) {
  if (typeof r[2] !== 'number' || typeof r[5] !== 'number') continue;
  const date = new Date(Math.round((r[5] - 25569) * 864e5));
  const year = date.getUTCFullYear();
  if (monthly.years.at(-1) !== year) { monthly.years.push(year); monthly.nights.push([]); }
  monthly.nights.at(-1)[date.getUTCMonth()] = r[2];
}
for (const [i, months] of monthly.nights.entries()) {
  if (months.length !== 12 || months.some((v) => v == null)) throw new Error(`Incomplete months in ${monthly.years[i]}`);
}

/* ---------- Latest month (provisional, from the ASTAT news item) ---------- */
const item = JSON.parse(latestBuf.toString()).item;
const title = item.elements.title.value;
const text = item.elements.text.value.replace(/&nbsp;/g, ' ');
const nightsMatch = /([\d.]+) Übernachtungen/.exec(text);
const monthMatch = /(\w+) (\d{4})$/.exec(title);
if (!nightsMatch || !monthMatch) throw new Error(`Cannot read the latest month from "${title}"`);
const monthNames = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const month = monthNames.indexOf(monthMatch[1]);
const latestYear = Number(monthMatch[2]);
const latest = { year: latestYear, month: month + 1, days: new Date(Date.UTC(latestYear, month + 1, 0)).getUTCDate(), nights: Number(nightsMatch[1].replaceAll('.', '')) };

/* ---------- Population and area ---------- */
const population = { years: [], values: [] };
for (const r of rows(demographyBuf, 'Tab. 1.2')) {
  if (typeof r[0] !== 'number' || typeof r[11] !== 'number') continue;
  population.years.push(r[0]);
  population.values.push(r[11]);
}
const land = JSON.parse(readFileSync(new URL('../src/data/land.json', import.meta.url)));
const ids = Object.keys(land.places);
if (population.years.at(-1) < land.populationYear) {
  population.years.push(land.populationYear);
  population.values.push(ids.reduce((sum, id) => sum + land.places[id].population, 0));
}
const area = {};
for (const r of rows(demographyBuf, 'Tab. 1.1')) {
  if (/^\d{3}$/.test(String(r[0]))) area[`021${r[0]}`] = r[2];
}
if (ids.some((id) => area[id] == null)) throw new Error('Missing municipal area');

const out = { monthly, latest, population, area };
writeFileSync(new URL('../src/data/guests.json', import.meta.url), `${JSON.stringify(out)}\n`);
console.log(`guests.json: months ${monthly.years[0]}–${monthly.years.at(-1)}, population ${population.years[0]}–${population.years.at(-1)}, latest ${latest.month}/${latest.year} ${latest.nights}`);
