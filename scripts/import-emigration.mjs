// Emigration from South Tyrol: official flows, destinations, ages, AIRE stock and published studies.
//   ISTAT, Ricostruzione del bilancio demografico comunale (RBD) 2002–2018 (demo.istat.it)
//   ISTAT, Bilancio demografico comunale (P2 totale, P3 stranieri) 2019–2025 (2025 provisional; demo.istat.it)
//   ASTAT, Demografische Daten 2024 (astat data 02/2026), Tab. 5.2: flows by country/region and age (2023)
//   Published report figures verified from primary PDFs:
//     ASTAT, Südtirolerinnen und Südtiroler mit Wohnsitz im Ausland 2024 (astat info 18/2026)
//     Südtiroler Landesregierung, Antwort auf Landtagsanfrage Nr. 1633/26 (5.6.2026)
//     Arbeitsmarktservice Südtirol, Arbeitsmarkt-News 10/2025
//     Südstern / Universität Innsbruck, Rückkehrstudie 2026 (n = 341)
//     ASTAT, Jugendstudie 2026 (astat info presse 11/2026)
// Usage: node scripts/import-emigration.mjs [demografie.xlsx]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import xlsx from 'xlsx';

const DEMO_BASE = 'https://demo.istat.it/data';
const ASTAT_DEMO = 'https://assets-eu-01.kc-usercontent.com/b5376750-8076-01cf-17d2-d343e29778a7/59336b1e-e319-4ff8-b0d1-40281ea090c6/astat%20data%2002_2026.xlsx';

const RBD_YEARS = Array.from({ length: 17 }, (_, i) => 2002 + i); // 2002–2018
const P_YEARS = Array.from({ length: 7 }, (_, i) => 2019 + i); // 2019–2025 (2025 provisional)
const ALL_YEARS = [...RBD_YEARS, ...P_YEARS];

const land = JSON.parse(readFileSync(new URL('../src/data/land.json', import.meta.url), 'utf8'));
const ids = Object.keys(land.places).sort();
const idSet = new Set(ids);

const tmp = mkdtempSync(join(tmpdir(), 'emigration-'));

async function fetchBuffer(url) {
  const response = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (data import)' } });
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function fetchZipCsv(url, name) {
  const file = join(tmp, name);
  writeFileSync(file, await fetchBuffer(url));
  return execFileSync('unzip', ['-p', file], { maxBuffer: 120 * 1024 * 1024 }).toString('utf8');
}

function unquote(s) {
  return s.trim().replace(/^"|"$/g, '');
}

try {
  /* ---------- 1. Annual flows 2002–2025 (provincial + 116 municipalities) ---------- */
  const series = {
    years: ALL_YEARS,
    provisionalYear: 2025,
    itEmi: [],
    itImm: [],
    forEmi: [],
    forImm: [],
    itPop: [],
  };

  // Per-municipality 2019–2025 (post-permanent-census P2/P3) and full-period 2002–2025 totals
  const places = Object.fromEntries(ids.map((id) => [id, {
    itEmi: [],
    itImm: [],
    forEmi: [],
    forImm: [],
    itPop: [],
    pop: [],
  }]));

  // 1a. RBD 2002–2018
  for (const year of RBD_YEARS) {
    const csv = await fetchZipCsv(`${DEMO_BASE}/ricostruzione/RBD-Dataset-${year}.csv.zip`, `RBD_${year}.zip`);
    const lines = csv.split(/\r?\n/);
    const hdr = lines[0].split(';').map(unquote);
    const iSex = hdr.indexOf('Sesso');
    const iCit = hdr.indexOf('Cittadinanza');
    const iCode = hdr.indexOf('Codice comune');
    const iImm = hdr.indexOf("Iscritti dall'estero");
    const iEmi = hdr.indexOf("Cancellati per l'estero");
    const iPop = hdr.indexOf('Popolazione fine periodo');

    let yItEmi = 0, yItImm = 0, yForEmi = 0, yForImm = 0, yItPop = 0;
    const seen = new Set();
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const p = line.split(';');
      const code = unquote(p[iCode] ?? '');
      if (!idSet.has(code)) continue;
      if (unquote(p[iSex]) !== 'Maschi e femmine') continue;
      const cit = unquote(p[iCit]);
      const imm = Number(p[iImm]);
      const emi = Number(p[iEmi]);
      const pop = Number(p[iPop]);
      if (cit === 'Italiana') {
        yItEmi += emi; yItImm += imm; yItPop += pop;
        seen.add(code);
      } else if (cit === 'Straniera') {
        yForEmi += emi; yForImm += imm;
      }
    }
    if (seen.size !== ids.length) throw new Error(`RBD ${year}: expected ${ids.length} municipalities, got ${seen.size}`);
    series.itEmi.push(yItEmi);
    series.itImm.push(yItImm);
    series.forEmi.push(yForEmi);
    series.forImm.push(yForImm);
    series.itPop.push(yItPop);
    console.log(`RBD ${year}: IT emi=${yItEmi} imm=${yItImm} net=${yItImm - yItEmi} | FOR net=${yForImm - yForEmi}`);
  }

  // 1b. P2 & P3 2019–2025
  function parseP(csv) {
    const lines = csv.split(/\r?\n/).filter(Boolean);
    const hdrIdx = lines.findIndex((l) => l.includes('Codice comune'));
    const hdr = lines[hdrIdx].split(';').map(unquote);
    const iCode = hdr.indexOf('Codice comune');
    const iPop = hdr.findIndex((c) => /Popolazione.*31 dicembre.*Totale/i.test(c) || /Popolazione fine.*Totale/i.test(c));
    const iImm = hdr.findIndex((c) => /Immigrati dall'estero - Totale/i.test(c));
    const iEmi = hdr.findIndex((c) => /Emigrati per l'estero - Totale/i.test(c));
    const map = {};
    for (const line of lines.slice(hdrIdx + 1)) {
      const p = line.split(';').map(unquote);
      const code = p[iCode];
      if (!idSet.has(code)) continue;
      map[code] = { pop: Number(p[iPop]), imm: Number(p[iImm]), emi: Number(p[iEmi]) };
    }
    return map;
  }

  for (const year of P_YEARS) {
    const [csv2, csv3] = await Promise.all([
      fetchZipCsv(`${DEMO_BASE}/p2/P2_${year}_it_Comuni.zip`, `P2_${year}.zip`),
      fetchZipCsv(`${DEMO_BASE}/p3/P3_${year}_it_Comuni.zip`, `P3_${year}.zip`),
    ]);
    const p2 = parseP(csv2);
    const p3 = parseP(csv3);
    let yItEmi = 0, yItImm = 0, yForEmi = 0, yForImm = 0, yItPop = 0;
    for (const id of ids) {
      const all = p2[id];
      const foreign = p3[id] ?? { pop: 0, imm: 0, emi: 0 };
      if (!all) throw new Error(`P2 ${year}: missing ${id}`);
      const itEmi = all.emi - foreign.emi;
      const itImm = all.imm - foreign.imm;
      const itPop = all.pop - foreign.pop;
      yItEmi += itEmi; yItImm += itImm; yItPop += itPop;
      yForEmi += foreign.emi; yForImm += foreign.imm;
      places[id].itEmi.push(itEmi);
      places[id].itImm.push(itImm);
      places[id].forEmi.push(foreign.emi);
      places[id].forImm.push(foreign.imm);
      places[id].itPop.push(itPop);
      places[id].pop.push(all.pop);
    }
    series.itEmi.push(yItEmi);
    series.itImm.push(yItImm);
    series.forEmi.push(yForEmi);
    series.forImm.push(yForImm);
    series.itPop.push(yItPop);
    console.log(`P2/P3 ${year}: IT emi=${yItEmi} imm=${yItImm} net=${yItImm - yItEmi} | FOR net=${yForImm - yForEmi}`);
  }

  // Compact municipal summary for 2019–2025
  const municipal = {
    years: P_YEARS,
    places: Object.fromEntries(ids.map((id) => {
      const d = places[id];
      const sum = (arr) => arr.reduce((a, b) => a + b, 0);
      const itEmiSum = sum(d.itEmi);
      const itImmSum = sum(d.itImm);
      const itPopSum = sum(d.itPop);
      return [id, {
        itEmi: d.itEmi,
        itImm: d.itImm,
        itEmiSum,
        itImmSum,
        itNetSum: itImmSum - itEmiSum,
        itEmiRate: Math.round((itEmiSum / itPopSum) * 100000) / 100, // annual avg per 1,000 Italian residents
        itNetRate: Math.round(((itImmSum - itEmiSum) / itPopSum) * 100000) / 100,
        itPopLast: d.itPop.at(-1),
        popLast: d.pop.at(-1),
      }];
    })),
  };

  /* ---------- 2. ASTAT Tab. 5.2 (2023 flows by country/region and age) ---------- */
  const demoArg = process.argv[2];
  const demoBuf = demoArg ? readFileSync(demoArg) : await fetchBuffer(ASTAT_DEMO);
  const wb = xlsx.read(demoBuf);
  const tab52 = xlsx.utils.sheet_to_json(wb.Sheets['Tab. 5.2'], { header: 1 });
  const totalStart = tab52.findIndex((r) => String(r[0] ?? '').startsWith('Insgesamt / Totale'));
  if (totalStart < 0) throw new Error('Cannot find Insgesamt / Totale in Tab. 5.2');
  const ageGroups = ['0–19', '20–29', '30–39', '40–49', '50–59', '60+'];
  const rowKeys = [
    ['austria', /^Österreich/],
    ['germany', /^Deutschland/],
    ['switzerland', /^Schweiz/],
    ['otherAbroad', /^Restliches Ausland/],
    ['northItaly', /^Norditalien/],
    ['centralItaly', /^Mittelitalien/],
    ['southItaly', /^Süditalien/],
  ];
  const flows2023 = { year: 2023, ageGroups, origins: {} };
  for (const [key, pattern] of rowKeys) {
    const r = tab52.slice(totalStart + 1).find((row) => pattern.test(String(row[0] ?? '')));
    if (!r) throw new Error(`Missing row ${key} in Tab. 5.2`);
    flows2023.origins[key] = {
      in: r.slice(2, 8).map(Number),
      inTotal: Number(r[8]),
      out: r.slice(9, 15).map(Number),
      outTotal: Number(r[15]),
    };
  }

  /* ---------- 3. Verified published report statistics ---------- */
  const reports = {
    // ASTAT astat info 18/2026 (mit18_2026.pdf) & Landesregierung Antwort Landtagsanfrage 1633/26 (5.6.2026)
    aire: {
      year: 2024,
      total: 57090,
      per1000: 105.8,
      italyPer1000: 108.8,
      growthSince2014Pct: 52.8,
      bornInSouthTyrol: 25055,
      bornOutsideSouthTyrol: 32035,
      bornInItalyPct: 47.5,
      bornAbroadPct: 52.5,
      reasons: { emigration: 57.9, birth: 30.1, citizenship: 2.3, other: 9.7 },
      destinations: { germany: 32.8, austria: 32.5, switzerland: 15.3, otherEurope: 12.5, america: 4.5, asia: 1.1, africa: 0.7, oceania: 0.7 },
      new2024: {
        total: 3362,
        emigrationCount: 2211,
        birthCount: 789,
        ageUnder30Pct: 70.7, // 37.1% (18–29) + 33.6% (0–17)
        age18to29EmigrationPct: 53.9,
        destinations: { austria: 39.1, germany: 23.0, switzerland: 17.3, otherEurope: 14.8, otherWorld: 5.9 },
      },
      // Top & bottom AIRE municipalities per 1,000 inhabitants explicitly reported in astat info 18/2026 p. 4
      topRates: [
        { id: '021103', rate: 456.4 }, // Taufers im Münstertal
        { id: '021036', rate: 261.5 }, // Glurns
        { id: '021027', rate: 225.4 }, // Graun im Vinschgau
        { id: '021046', rate: 220.2 }, // Mals
        { id: '021049', rate: 216.9 }, // Martell
        { id: '021095', rate: 200.9 }, // Stilfs
      ],
      bottomRates: [
        { id: '021003', rate: 42.8 }, // Altrei
        { id: '021112', rate: 46.5 }, // Vöran
        { id: '021026', rate: 51.2 }, // Corvara
        { id: '021117', rate: 52.3 }, // Wengen
        { id: '021006', rate: 53.7 }, // Abtei
      ],
    },
    // Arbeitsmarktservice Südtirol, Arbeitsmarkt-News 10/2025
    ams: {
      educationEmigrationPct: { vocational: 9, matura: 24, directAfterMatura: 10 },
      dach5yEarlierMax: 1500,
      dach5yRecent: 7000,
      dachAnnualNet: -800,
      returnAfter10YearsPct: 25, // South Tyrol-born emigrants 2011–2015 cohort
    },
    // Südstern / Universität Innsbruck Studie 2026 (n = 341, non-representative network survey)
    suedstern: {
      year: 2026,
      n: 341,
      countries: 25,
      wagesCriticalPct: 76,
      considerReturnPct: 57,
      identifySouthTyroleanPct: 61,
      wantToEngagePct: 84,
    },
    // ASTAT Jugendstudie 2026 (astat info presse 11/2026)
    youth: {
      year: 2026,
      valueLandscapePct: 81,
      worryCostOfLivingPct: 56,
      worryHousingPct: 52,
      noProblems2016Pct: 29,
      noProblems2026Pct: 14,
    },
  };

  const out = { series, municipal, flows2023, reports };
  writeFileSync(new URL('../src/data/emigration.json', import.meta.url), `${JSON.stringify(out)}\n`);
  console.log(`emigration.json written: ${ALL_YEARS[0]}–${ALL_YEARS.at(-1)}, ${ids.length} municipalities`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
