// Land take and housing costs per municipality.
//   ISPRA/SNPA, Consumo di suolo 2026 (data 2006–2025), CC BY 4.0
//   ASTAT, Bautätigkeit und Immobilienmarkt 2024 (astat data 01/2026): market values per municipality
//     and half-year series 2003–2024 (source: Agenzia del Territorio)
//   ASTAT, Abhängig Beschäftigte und Entlohnungen in der Privatwirtschaft 2024 (astat data 10/2026, source: INPS)
//   ASTAT, Bevölkerungsentwicklung 2025 (astat info 28/2026, PDF; needs `pdftotext` from poppler)
// Usage: node scripts/import-land.mjs [ispra.xlsx immo.xlsx wages.xlsx population.pdf]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import xlsx from 'xlsx';

const sources = {
  ispra: 'https://www.snpambiente.it/wp-content/uploads/2026/10/consumo_suolo_2026_dati_principali-1.xlsx',
  immo: 'https://assets-eu-01.kc-usercontent.com/b5376750-8076-01cf-17d2-d343e29778a7/84144b7d-c949-4fd7-bf9a-316bd21cdcc1/astat%20data%2001_2026.xlsx',
  wages: 'https://assets-eu-01.kc-usercontent.com/b5376750-8076-01cf-17d2-d343e29778a7/84a8c998-a309-44f1-9bb6-575d0fe9ac6a/astat%20data%2010_2026.xlsx',
  population: 'https://assets-eu-01.kc-usercontent.com/b5376750-8076-01cf-17d2-d343e29778a7/dab0454c-6dbb-4172-86d8-32a19a9e86e5/mit28_2026.pdf',
};

async function load(path, url) {
  if (path) return readFileSync(path);
  const response = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (data import)' } });
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

const [ispraFile, immoFile, wagesFile, popFile] = process.argv.slice(2);
const [ispraBuf, immoBuf, wagesBuf, popBuf] = await Promise.all([
  load(ispraFile, sources.ispra), load(immoFile, sources.immo), load(wagesFile, sources.wages), load(popFile, sources.population),
]);
const rows = (buffer, sheet) => xlsx.utils.sheet_to_json(xlsx.read(buffer).Sheets[sheet], { header: 1 });
const code = (n) => `021${String(n).padStart(3, '0')}`;
const round = (v, d = 2) => (v == null || Number.isNaN(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

/* ---------- Land take (ISPRA) ---------- */
const ispra = rows(ispraBuf, 'Comuni_2006_2025');
const header = ispra[0];
const periods = header
  .map((h, i) => [/Incremento netto (\d{4})-(\d{4})/.exec(h), i])
  .filter(([m]) => m)
  .map(([m, i]) => ({ from: Number(m[1]), to: Number(m[2]), net: i, gross: i + 1, restored: i + 2 }));
const haCol = header.findIndex((h) => /Suolo consumato \d{4} \[ettari\]/.test(h));
const pctCol = header.findIndex((h) => /Suolo consumato \d{4} \[%\]/.test(h));
const soilYear = Number(/(\d{4})/.exec(header[haCol])[1]);
const pick = (row) => ({
  consumed: round(row[haCol]),
  share: round(row[pctCol], 3),
  net: periods.map((p) => round(row[p.net])),
  gross: periods.map((p) => round(row[p.gross])),
  restored: periods.map((p) => round(row[p.restored])),
});
const provinceRow = rows(ispraBuf, 'Province_2006_2025').find((r) => r[0] === 21);
const italyRow = rows(ispraBuf, 'Regioni_2006_2025').find((r) => r[1] === 'Italia');
// Province and region sheets have one leading column less than the municipal sheet.
const shiftPick = (row, shift) => pick([...Array(shift).fill(null), ...row]);
const soil = {
  year: soilYear,
  periods: periods.map(({ from, to }) => [from, to]),
  province: shiftPick(provinceRow, 1),
  italy: shiftPick(italyRow, 2),
};

/* ---------- Population 31.12.2025 (ASTAT PDF) ---------- */
const dir = mkdtempSync(join(tmpdir(), 'land-'));
writeFileSync(join(dir, 'pop.pdf'), popBuf);
const text = execFileSync('pdftotext', ['-layout', join(dir, 'pop.pdf'), '-'], { encoding: 'utf8' });
const population = {};
for (const line of text.split('\n')) {
  const m = /^(\d{3})\s+(.+?)\s{2,}([\d.]+)\s/.exec(line);
  if (m) population[code(Number(m[1]))] = Number(m[3].replaceAll('.', ''));
}

/* ---------- Apartment values 2024 per municipality (ASTAT / Agenzia del Territorio) ---------- */
const values = {};
for (const r of rows(immoBuf, 'Gemeindetab. - Tab. comunale 14')) {
  if (typeof r[0] !== 'number') continue;
  values[code(r[0])] = { central: [round(r[2], 0), round(r[3], 0)], rentCentral: [r[4], r[5]], outer: [round(r[6], 0), round(r[7], 0)], rentOuter: [r[8], r[9]] };
}
const provinceValues = rows(immoBuf, 'Gemeindetab. - Tab. comunale 14').find((r) => r[0] === 'Landesdurchschnitt');
const buildingLand = {};
for (const r of rows(immoBuf, 'Gemeindetab. - Tab. comunale 15')) {
  if (typeof r[0] !== 'number') continue;
  buildingLand[code(r[0])] = [r[2], r[3]];
}
// Half-year series, averaged per year.
const series = { years: [], bozen: [], others: [] };
for (const r of rows(immoBuf, 'Tab. 3.3')) {
  const m = /^(\d{4}) (I|II) Halbjahr/.exec(String(r[0] ?? '').trim());
  if (!m) continue;
  const year = Number(m[1]);
  if (series.years.at(-1) !== year) { series.years.push(year); series.bozen.push([]); series.others.push([]); }
  series.bozen.at(-1).push([r[2], r[3]]);
  series.others.at(-1).push([r[6], r[7]]);
}
const yearly = (halves) => halves.map((h) => [0, 1].map((k) => round(h.reduce((s, v) => s + v[k], 0) / h.length, 0)));
const prices = { year: 2024, years: series.years, bozen: yearly(series.bozen), others: yearly(series.others),
  province: { central: [round(provinceValues[2], 0), round(provinceValues[3], 0)], outer: [round(provinceValues[6], 0), round(provinceValues[7], 0)] } };

/* ---------- Wages (ASTAT / INPS) ---------- */
const wageRows = rows(wagesBuf, 'Tab. 8').filter((r) => typeof r[0] === 'number' && r[0] > 2000);
const wages = { years: wageRows.map((r) => r[0]), median: wageRows.map((r) => Math.round(r[9])), mean: wageRows.map((r) => Math.round(r[8])), employees: wageRows.map((r) => r[7]) };
const fullTime = rows(wagesBuf, 'Tab. 4').find((r) => r[0] === 'Vollzeit');
wages.fullTimeMedian = fullTime[9];
const workplaceMedian = {};
for (const r of rows(wagesBuf, 'Tab. 7')) {
  const m = /^(\d{3}) /.exec(String(r[0] ?? ''));
  if (m) workplaceMedian[code(Number(m[1]))] = { employees: r[7], median: r[9] };
}

/* ---------- Municipalities ---------- */
const names = JSON.parse(readFileSync(new URL('../src/data/tourism.json', import.meta.url))).places;
const places = {};
for (const row of ispra) {
  const id = `0${row[0]}`;
  if (!/^021\d{3}$/.test(id)) continue;
  if (!names[id] || !values[id] || population[id] == null) throw new Error(`Missing data for ${id} ${row[1]}`);
  places[id] = {
    de: names[id].de, it: names[id].it,
    population: population[id],
    soil: pick(row),
    value: values[id],
    buildingLand: buildingLand[id] ?? null,
    jobs: workplaceMedian[id] ?? null,
  };
}
if (Object.keys(places).length !== 116) throw new Error(`Expected 116 municipalities, got ${Object.keys(places).length}`);

const out = { soil, prices, wages, populationYear: 2025, places };
writeFileSync(new URL('../src/data/land.json', import.meta.url), `${JSON.stringify(out)}\n`);
console.log(`land.json: ${Object.keys(places).length} municipalities, soil ${soil.year}, ${Object.values(population).reduce((a, b) => a + b, 0)} inhabitants`);
