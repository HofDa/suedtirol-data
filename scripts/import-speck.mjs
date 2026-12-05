// Builds src/data/speck.json:
//  - pigs and pig farms per municipality, South Tyrol and Italy from ISTAT's 2020 agricultural census
//  - Speck production figures from the Südtiroler Speck Konsortium (entered by hand, sources below)
import { readFile, writeFile } from 'node:fs/promises';

const API = 'https://esploradati.istat.it/SDMXWS/rest/data/IT1';
// ISTAT answers HTTP 500 to Node's default "Accept-Language: *", so name a language.
const CSV = { Accept: 'application/vnd.sdmx.data+csv;version=1.0.0', 'Accept-Language': 'it' };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sdmx(flow, key, attempt = 1) {
  const response = await fetch(`${API},${flow},1.0/${key}/ALL/`, { headers: CSV });
  if (!response.ok) {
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

const FLOW = 'DF_DCAT_CENSAGRIC2020_CATTLE_ALL';
const HEADS = 'HEADS_FIDIC2020';
const FARMS = 'HO_FM_LIVESTOCK_FIDIC2020';

// Province and Italy: pigs by category, plus cattle for comparison.
const census = {};
for (const row of await sdmx(FLOW, 'A.ITD1+IT.HEADS_FIDIC2020+HO_FM_LIVESTOCK_FIDIC2020.TOTPIG+BPS+FPL20KGAM+OTHPIG+TOTCATT.TOT')) {
  const area = row.REF_AREA === 'IT' ? 'italy' : 'province';
  census[area] ??= {};
  census[area][`${row.TYPE_OF_HERD}_${row.DATA_TYPE === HEADS ? 'heads' : 'farms'}`] = Number(row.OBS_VALUE);
}

// Pigs and pig farms per municipality, in small batches (the API rejects long keys).
const tourism = JSON.parse(await readFile(new URL('../src/data/tourism.json', import.meta.url)));
const ids = Object.keys(tourism.places);
const municipalities = Object.fromEntries(ids.map((id) => [id, { pigs: 0, farms: 0 }]));
for (let i = 0; i < ids.length; i += 10) {
  const batch = ids.slice(i, i + 10).join('+');
  for (const row of await sdmx(FLOW, `A.${batch}.${HEADS}+${FARMS}.TOTPIG.TOT`)) {
    municipalities[row.REF_AREA][row.DATA_TYPE === HEADS ? 'pigs' : 'farms'] = Number(row.OBS_VALUE);
  }
  await sleep(300);
}

// Südtiroler Speck Konsortium, hams ("Hammen") per year, in thousands.
// IGP 1997–2022 and all producers 2014–2022: Nachhaltigkeitsbericht 2023, p. 26–27 (chart labels).
// 2023: press release via SWZ (2,495,561 IGP hams = 39.7 % of all). 2024: press release via
// Der Vinschger (2,815,390 = 42.6 %). Totals for 2023–2024 follow from those shares.
const igp = {
  1997: 936, 1998: 1267, 1999: 1598, 2000: 1710, 2001: 1907, 2002: 2157, 2003: 2346, 2004: 2221,
  2005: 2405, 2006: 2158, 2007: 2205, 2008: 2494, 2009: 2184, 2010: 2392, 2011: 2414, 2012: 2382,
  2013: 2373, 2014: 2492, 2015: 2549, 2016: 2636, 2017: 2708, 2018: 2755, 2019: 2932, 2020: 2803,
  2021: 2881, 2022: 2884, 2023: 2496, 2024: 2815,
};
const total = {
  2014: 7039, 2015: 7067, 2016: 7203, 2017: 7531, 2018: 7699, 2019: 7141, 2020: 6802, 2021: 6678,
  2022: 6203, 2023: Math.round(2495.561 / 0.397), 2024: Math.round(2815.39 / 0.426),
};

const speck = {
  igp,
  total,
  // Origin of the fresh legs in 2019, according to the consortium (dpa report, June 2020).
  origin: { germany: 70, netherlands: 20, italy: 7, other: 3 },
  // Export share and largest markets for IGP Speck in 2024 (consortium, press release Feb 2025).
  exports2024: { share: 32.7, germany: 23.2, usa: 4.75, france: 2, switzerland: 0.9, austria: 0.6 },
  // Südtiroler Bauernspeck: pigs born, raised and slaughtered in South Tyrol (Nachhaltigkeitsbericht 2023, as of 2019).
  farmerSpeck: { pigs: 895, farmers: 20, year: 2019 },
  producers: 26,
  employees: 1400,
};

await writeFile(new URL('../src/data/speck.json', import.meta.url), `${JSON.stringify({ census, municipalities, speck })}\n`);
const withPigs = Object.values(municipalities).filter((m) => m.pigs > 0).length;
console.log(`speck.json: ${census.province.TOTPIG_heads} pigs on ${census.province.TOTPIG_farms} farms, ${withPigs} of ${ids.length} municipalities with pigs`);
