import { readFile, writeFile } from 'node:fs/promises';
import xlsx from 'xlsx';
import mapshaper from 'mapshaper';

const workbookUrl = 'https://assets-eu-01.kc-usercontent.com/b5376750-8076-01cf-17d2-d343e29778a7/17a9c673-9799-4497-967f-ad52d963008f/astat%20data%2006_2026%20Gemeindetabellen.xlsx';
const mapUrl = 'https://geoservices1.civis.bz.it/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=p_bz-AdministrativeUnits%3AMunicipalities&outputFormat=application%2Fjson&srsName=EPSG%3A4326';

async function load(path, url) {
  if (path) return readFile(path);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

const [excel, geojson] = await Promise.all([
  load(process.argv[2], workbookUrl),
  load(process.argv[3], mapUrl),
]);
const workbook = xlsx.read(excel);
const sheet = workbook.Sheets.TAB;
const blocks = new Map();
for (const { Name, Ref } of workbook.Workbook.Names) {
  const code = /^_?gem(\d+)$/i.exec(Name);
  const row = /^TAB!\$A\$(\d+)$/.exec(Ref);
  if (code && row) blocks.set(Number(code[1]), Number(row[1]));
}

const years = Array.from({ length: 76 }, (_, index) => 1950 + index);
function readSeries(start, code) {
  // Ulten's table repeats 2016 and has a malformed year in the 2017 slot.
  // Leave both observations blank pending a corrected source.
  if (code === 104) {
    const first = start + 4 + (2016 - 1950);
    if (sheet[`A${first + 1}`]?.v === 2016 && sheet[`A${first + 2}`]?.v === 2016.66666666667) {
      return years.map((year, index) => {
        if (year === 2016 || year === 2017) return null;
        return readObservation(start + 4 + index + Number(year >= 2018), year);
      });
    }
  }
  return years.map((year, index) => readObservation(start + 4 + index, year));
}

function readObservation(row, year) {
  if (sheet[`A${row}`]?.v !== year) throw new Error(`Expected ${year} at row ${row}`);
  const count = sheet[`K${row}`]?.v;
  if (count == null || count === '-' || count === '..' || count === '*') return null;
  if (!Number.isSafeInteger(count) || count < 0) throw new Error(`Invalid count at K${row}`);
  return count;
}

const normalize = (name) => name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const geometry = JSON.parse(geojson);
const places = {};
if (geometry.features.length !== 116 || blocks.size !== 117) throw new Error('Unexpected geographic coverage');
for (const feature of geometry.features) {
  const { ISTAT_CODE, NAME_DE, NAME_IT, CODE } = feature.properties;
  const row = blocks.get(CODE);
  const names = CODE === 98 ? ['Tramin', 'Termeno'] : [NAME_DE, NAME_IT];
  const heading = sheet[`A${row}`]?.v;
  if (!heading?.split('/').some((name) => names.map(normalize).includes(normalize(name)))) {
    throw new Error(`Municipality name mismatch: ${CODE}, ${heading}, ${NAME_DE}`);
  }
  const id = String(ISTAT_CODE).padStart(6, '0');
  if (places[id]) throw new Error(`Duplicate municipality ${id}`);
  places[id] = { de: NAME_DE, it: NAME_IT, nights: readSeries(row, CODE) };
  feature.properties = { id };
}

const provincial = readSeries(blocks.get(0));
for (const [index, count] of provincial.entries()) {
  // The 1958 release has no positive figures at either geographic level.
  if (count !== 0 || Object.values(places).some((place) => place.nights[index] > 0)) continue;
  provincial[index] = null;
  for (const place of Object.values(places)) place.nights[index] = null;
}
const files = await mapshaper.applyCommands(
  '-i municipalities.json -simplify 12% keep-shapes -o format=geojson precision=0.00001 map.json',
  { 'municipalities.json': JSON.stringify(geometry) },
);
await Promise.all([
  writeFile(new URL('../src/data/tourism.json', import.meta.url), JSON.stringify({ years, provincial, places })),
  writeFile(new URL('../src/data/municipalities.json', import.meta.url), files['map.json']),
]);
