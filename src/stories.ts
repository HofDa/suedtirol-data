// Registry of all data stories. The hub, the "next story" links and the headline facts all read
// from here, so a new story only needs an entry in this list (plus its page and component).
import { survey } from './butterflies';
import apples from './data/apples.json';
import emigration from './data/emigration.json';
import guestData from './data/guests.json';
import snow from './data/snow.json';
import land from './data/land.json';
import tourism from './data/tourism.json';
import * as speck from './speck-data';
import { localeOf, translator, type Lang, type Page } from './i18n';


export type Fact = { value: string; label: string };
export type Story = {
  page: Exclude<Page, 'hub'>;
  topic: string;
  question: string;
  period: string;
  source: string;
  facts: Fact[];
  preview: { kind: 'line' | 'bars' | 'dots' | 'pigs' | 'crowd' | 'snow'; values: (number | null)[] };
};

function tourismStory(lang: Lang): Story {
  const t = translator(lang);
  const decimal = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 0 });
  const values = tourism.provincial;
  const years = tourism.years;
  const latest = values.at(-1)!;
  const i2020 = years.indexOf(2020);
  const drop = (values[i2020]! / values[i2020 - 1]! - 1) * 100;
  return {
    page: 'tourism',
    topic: t('Tourismus', 'Turismo', 'Turism'),
    question: t('Wie hat sich der Tourismus verändert?', 'Com’è cambiato il turismo?', 'Co s’à pa mudé le turism?'),
    period: `${years[0]}–${years.at(-1)}`,
    source: 'ASTAT',
    facts: [
      { value: `${decimal.format(latest / 1e6)} ${t('Mio.', 'mln', 'mio.')}`, label: t(`Übernachtungen ${years.at(-1)}`, `pernottamenti nel ${years.at(-1)}`, `pernotamënc tl ${years.at(-1)}`) },
      { value: `${whole.format(latest / values[0]!)}×`, label: t(`so viele Übernachtungen wie ${years[0]}`, `i pernottamenti del ${years[0]}`, `i pernotamënc dl ${years[0]}`) },
      { value: `${whole.format(drop)} %`, label: t('Übernachtungen im Pandemiejahr 2020', 'pernottamenti nell’anno della pandemia', 'pernotamënc tl ann dla pandemia') },
    ],
    preview: { kind: 'line', values },
  };
}

function applesStory(lang: Lang): Story {
  const t = translator(lang);
  const decimal = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 0 });
  const lastFinal = 2025;
  const i = apples.years.indexOf(lastFinal);
  const harvest = apples.province.harvest[i]!;
  const share = (harvest / apples.italy.harvest[i]!) * 100;
  const yieldBz = harvest / apples.province.area[i]!;
  const series = apples.years.map((year, j) => (year <= lastFinal ? apples.province.harvest[j] : null)).slice(0, apples.years.indexOf(lastFinal) + 1);
  return {
    page: 'apples',
    topic: t('Äpfel', 'Mele', 'Pom'),
    question: t('Wie wichtig ist der Apfel?', 'Quanto conta la mela?', 'Cotan important é pa le pom?'),
    period: `${apples.years[0]}–${lastFinal}`,
    source: 'ISTAT · ' + t('Provinz', 'Provincia', 'Provinzia') + ' · Raiffeisen',
    facts: [
      { value: `${whole.format(share)} %`, label: t('der Äpfel Italiens wachsen in Südtirol', 'delle mele italiane cresce in Alto Adige', 'dl pom talian crësc te Südtirol') },
      { value: `${decimal.format(harvest / 1e6)} ${t('Mio. t', 'mln t', 'mio. t')}`, label: t(`Äpfel geerntet ${lastFinal}`, `di mele raccolte nel ${lastFinal}`, `de pom racolt tl ${lastFinal}`) },
      { value: `${whole.format(yieldBz)} t/ha`, label: t('Ertrag pro Hektar', 'resa per ettaro', 'rendimënt por ettar') },
    ],
    preview: { kind: 'bars', values: series },
  };
}

export function speckStory(lang: Lang): Story {
  const t = translator(lang);
  const number = new Intl.NumberFormat(localeOf(lang));
  const decimal = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 1 });
  return {
    page: 'speck',
    topic: t('Schweinerei!', 'Porca miseria!', 'Porcaria!'),
    question: t('Wie viel Südtirol steckt im Speck?', 'Quanto Alto Adige c’è nello speck?', 'Tan de Südtirol él pa tl spech?'),
    period: `${speck.igpSeries[0].year}–${speck.lastYear}`,
    source: 'ISTAT · ' + t('Speck-Konsortium', 'Consorzio Speck', 'Consorz dl spech'),
    facts: [
      { value: t(`1 von ${number.format(Math.round(speck.oneIn))}`, `1 su ${number.format(Math.round(speck.oneIn))}`, `1 sön ${number.format(Math.round(speck.oneIn))}`), label: t('Speckhammen könnte von Südtiroler Schweinen stammen', 'baffe di speck potrebbe venire da maiali altoatesini', 'baffes de spech podess gní da porcí de Südtirol') },
      { value: `${speck.speck.origin.germany} %`, label: t('der Schlegel kamen 2019 aus Deutschland', 'delle cosce nel 2019 arrivava dalla Germania', 'dles ciambes gnô tl 2019 dala Germania') },
      { value: `${decimal.format(speck.pigsPerFarm)}`, label: t('Schweine hält ein Südtiroler Betrieb im Schnitt', 'maiali per azienda in media in Alto Adige', 'porcí tëgn n’azienda de Südtirol en media') },
    ],
    // Each pig symbol in the hub preview: share of all symbols that is lit.
    preview: { kind: 'pigs', values: [speck.localShareOfSymbol] },
  };
}

export function butterflyStory(lang: Lang): Story {
  const t = translator(lang);
  return {
    page: 'butterflies',
    topic: t('Tagfalter', 'Farfalle diurne', 'Paoi'),
    question: t('Wo flattern die meisten Arten?', 'Dove volano più specie di farfalle?', 'Olache vola pa plü sorts de paoi?'),
    period: survey.period,
    source: 'Eurac Research',
    facts: [{ value: String(survey.observed), label: t('Tagfalterarten in zwei Erhebungssaisonen', 'specie di farfalle in due stagioni di rilievi', 'sorts de paoi te döes sajuns de rilevamënt') }],
    preview: { kind: 'dots', values: [survey.observed, survey.regional] },
  };
}

export function landStory(lang: Lang): Story {
  const t = translator(lang);
  const decimal = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 1 });
  const number = new Intl.NumberFormat(localeOf(lang));
  const net = land.soil.province.net.reduce((a, b) => a + b, 0);
  const years = (land.prices.province.central[1] * 70) / land.wages.median.at(-1)!;
  return {
    page: 'land',
    topic: t('Boden & Wohnen', 'Suolo e casa', 'Tera y ćiasa'),
    question: t('Wie viel Land verbauen wir, und was kostet Wohnen?', 'Quanto suolo consumiamo, e quanto costa una casa?', 'Cotan de tera fabricunse, y cotan costa na ćiasa?'),
    period: `${land.soil.periods[0][0]}–${land.soil.year}`,
    source: 'ISPRA · ASTAT',
    facts: [
      { value: `+${number.format(Math.round(net))} ha`, label: t(`versiegelt seit ${land.soil.periods[0][0]}`, `di suolo consumato dal ${land.soil.periods[0][0]}`, `fabricá dal ${land.soil.periods[0][0]}`) },
      { value: `${decimal.format(years)}`, label: t('Jahresgehälter für 70 m² im Ortskern', 'stipendi annui per 70 m² in centro', 'paiamënc anuai por 70 m² tl zënter') },
      { value: `${decimal.format(land.soil.province.share)} %`, label: t('der Landesfläche sind verbaut', 'del territorio è consumato', 'dla superfice é fabricada') },
    ],
    // Net land take per ISPRA period, as hectares per year.
    preview: { kind: 'bars', values: land.soil.periods.map(([from, to], i) => land.soil.province.net[i] / (to - from)) },
  };
}

export function guestsStory(lang: Lang): Story {
  const t = translator(lang);
  const number = new Intl.NumberFormat(localeOf(lang));
  const whole = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 0 });
  const residents = guestData.population.values.at(-1)!;
  const { latest } = guestData;
  const present = residents + Math.round(latest.nights / latest.days);
  const months = guestData.monthly.nights.at(-1)!;
  const mYear = guestData.monthly.years.at(-1)!;
  const avg = months.reduce((a, b) => a + b, 0) / 365;
  const month = new Intl.DateTimeFormat(localeOf(lang), { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, latest.month - 1, 1)));
  return {
    page: 'guests',
    topic: t('Unsichtbare Bevölkerung', 'Popolazione invisibile', 'Popolaziun nia vijibla'),
    question: t('Wie viele Menschen sind wirklich in Südtirol?', 'Quante persone ci sono davvero in Alto Adige?', 'Cotan de porsones él dassënn te Südtirol?'),
    period: `1950–${latest.year}`,
    source: 'ASTAT',
    facts: [
      { value: number.format(present), label: t(`Menschen pro Nacht im ${month} ${latest.year}, mit Gästen`, `persone per notte ad ${month} ${latest.year}, ospiti compresi`, `porsones por nöt d’${month} ${latest.year}, cun i ghesć`) },
      { value: whole.format((avg / residents) * 100), label: t(`Gäste je 100 Einwohner im Schnitt ${mYear}`, `ospiti ogni 100 residenti in media nel ${mYear}`, `ghesć vigni 100 abitanc en media tl ${mYear}`) },
    ],
    // Resident vs. guest icons: [residentsShare, totalSlots].
    preview: { kind: 'crowd', values: [Math.round((residents / present) * 24), 24] },
  };
}

export function emigrationStory(lang: Lang): Story {
  const t = translator(lang);
  const number = new Intl.NumberFormat(localeOf(lang));
  const decimal = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 1 });
  const { series, reports } = emigration;
  const peak = Math.max(...series.itEmi);
  const peakYear = series.years[series.itEmi.indexOf(peak)];
  const eduRatio = reports.ams.educationEmigrationPct.matura / reports.ams.educationEmigrationPct.vocational;
  return {
    page: 'emigration',
    topic: t('Abwanderung', 'Emigrazione', 'Emigraziun'),
    question: t('Warum gehen so viele Junge – und wer kommt zurück?', 'Perché tanti giovani se ne vanno – e chi torna?', 'Ciuldí và pa tan de jogn demez – y chi vëgn zoruch?'),
    period: `${series.years[0]}–${series.years.at(-1)}`,
    source: 'ISTAT · ASTAT · ' + t('Arbeitsmarktservice', 'Mercato del lavoro', 'Marcé dl laur'),
    facts: [
      { value: number.format(reports.aire.total), label: t(`im Auslandsregister AIRE (${reports.aire.year}, +${decimal.format(reports.aire.growthSince2014Pct)} % seit 2014)`, `iscritti all’AIRE (${reports.aire.year}, +${decimal.format(reports.aire.growthSince2014Pct)} % dal 2014)`, `scric tl AIRE (${reports.aire.year}, +${decimal.format(reports.aire.growthSince2014Pct)} % dal 2014)`) },
      { value: number.format(peak), label: t(`italienische Staatsbürger verließen Südtirol ${peakYear} ins Ausland`, `cittadini italiani hanno lasciato l’Alto Adige per l’estero nel ${peakYear}`, `zitadins talians à lascé Südtirol por l’ester tl ${peakYear}`) },
      { value: `${decimal.format(eduRatio)}×`, label: t('so oft wandern junge Erwachsene mit Matura ab wie mit Lehre', 'più spesso emigrano i giovani con maturità rispetto all’apprendistato', 'plü gonot va demez i jogn cun matura co cun n mistier') },
    ],
    preview: { kind: 'line', values: series.itEmi },
  };
}

export function snowStory(lang: Lang): Story {
  const t = translator(lang);
  return {
    page: 'snow', topic: t('Weiße Weihnachten', 'Bianco Natale', 'Nadé blanch'),
    question: t('Wann lag bei dir zu Weihnachten Schnee?', 'Quando è stato bianco il tuo Natale?', 'Can êl pa nëi da Nadé te to paisc?'),
    period: '2002–2025', source: 'Eurac Research · GeoKatalog',
    facts: [{ value: String(snow.years.length), label: t('Weihnachtsfeste aus dem All', 'Natali osservati dallo spazio', 'festes de Nadé osservades dal spaz') }],
    preview: { kind: 'snow', values: snow.years.map((_, i) => Object.values(snow.places).filter(p => {
      const [white, bare, unknown] = p.town[i];
      return white > bare + unknown;
    }).length) },
  };
}

/** All stories in reading order. */
export const storiesFor = (lang: Lang): Story[] => [tourismStory(lang), applesStory(lang), speckStory(lang), landStory(lang), guestsStory(lang), emigrationStory(lang), snowStory(lang), butterflyStory(lang)];

/** The story to suggest after `page`; wraps around to the first. */
export function nextStory(lang: Lang, page: Story['page']) {
  const list = storiesFor(lang);
  return list[(list.findIndex((story) => story.page === page) + 1) % list.length];
}

