// Builds src/data/apples.json from ISTAT's SDMX API:
//  - apple area and harvest for South Tyrol (ITD1) and Italy (IT), 2006 onwards
//  - 2020 agricultural census per municipality (fruit, vineyards, all farmland)
// Variety areas, payout prices and exports come from PDF reports; see scripts/parse-varieties.py
// and src/data/apple-reports.json.
import { readFile, writeFile } from 'node:fs/promises';

const API = 'https://esploradati.istat.it/SDMXWS/rest/data/IT1';
// ISTAT answers HTTP 500 to Node's default "Accept-Language: *", so name a language.
const CSV = { Accept: 'application/vnd.sdmx.data+csv;version=1.0.0', 'Accept-Language': 'it' };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sdmx(flow, key, attempt = 1) {
  const response = await fetch(`${API},${flow},1.0/${key}/ALL/`, { headers: CSV });
  if (!response.ok) {
    // The ISTAT endpoint returns sporadic 5xx errors; back off and retry.
    if (response.status >= 500 && attempt < 5) {
      await sleep(attempt * 2000);
      return sdmx(flow, key, attempt + 1);
    }
    throw new Error(`${flow} ${key}: HTTP ${response.status}`);
  }
  const text = await response.text();
  if (text.startsWith('NoRecordsFound')) return [];
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const columns = header.split(',');
  return lines.map((line) => Object.fromEntries(line.split(',').map((value, i) => [columns[i], value])));
}


// Province and Italy series. Quintals are converted to tonnes.
const series = await sdmx('101_1015_DF_DCSP_COLTIVAZIONI_2', 'A.ITD1+IT.ART+PA_EXT+TP_QUIN_EXT.APPLE.');
const years = [...new Set(series.map((row) => Number(row.TIME_PERIOD)))].sort((a, b) => a - b);
const pick = (area, type, scale = 1) => years.map((year) => {
  const row = series.find((r) => r.REF_AREA === area && r.DATA_TYPE === type && Number(r.TIME_PERIOD) === year);
  return row ? Number(row.OBS_VALUE) * scale : null;
});
const province = { area: pick('ITD1', 'ART'), productiveArea: pick('ITD1', 'PA_EXT'), harvest: pick('ITD1', 'TP_QUIN_EXT', 0.1) };
const italy = { area: pick('IT', 'ART'), harvest: pick('IT', 'TP_QUIN_EXT', 0.1) };

// ISTAT sometimes repeats the previous year verbatim (2020 = 2019 for every South Tyrol figure).
// Such carried-over years are treated as gaps, not as observations.
const carriedOver = years.filter((_, i) => i > 0
  && ['area', 'productiveArea', 'harvest'].every((k) => province[k][i] != null && province[k][i] === province[k][i - 1]));
for (const year of carriedOver) {
  const i = years.indexOf(year);
  for (const k of Object.keys(province)) province[k][i] = null;
}

// 2020 census per municipality, in small batches (the API rejects long keys).
const tourism = JSON.parse(await readFile(new URL('../src/data/tourism.json', import.meta.url)));
const ids = Object.keys(tourism.places);
const census = Object.fromEntries(ids.map((id) => [id, { fruit: 0, vineyard: 0, farmland: 0, fruitFarms: 0 }]));
for (let i = 0; i < ids.length; i += 8) {
  const batch = ids.slice(i, i + 8).join('+');
  for (const row of await sdmx('DF_DCAT_CENSAGRIC2020_CROPS_ALL', `A.${batch}.ARU+FUAA.FRUIT+VINEY+ALL`)) {
    const target = census[row.REF_AREA];
    const value = Number(row.OBS_VALUE);
    if (row.DATA_TYPE === 'ARU' && row.TYPE_OF_CROP === 'FRUIT') target.fruit = value;
    if (row.DATA_TYPE === 'ARU' && row.TYPE_OF_CROP === 'VINEY') target.vineyard = value;
    if (row.DATA_TYPE === 'ARU' && row.TYPE_OF_CROP === 'ALL') target.farmland = value;
    if (row.DATA_TYPE === 'FUAA' && row.TYPE_OF_CROP === 'FRUIT') target.fruitFarms = value;
  }
  await sleep(300);
}

await writeFile(new URL('../src/data/apples.json', import.meta.url), `${JSON.stringify({ years, province, italy, census, carriedOver })}\n`);
console.log(`apples.json: ${years[0]}–${years.at(-1)}, ${ids.length} municipalities, carried over: ${carriedOver.join(', ') || 'none'}`);
