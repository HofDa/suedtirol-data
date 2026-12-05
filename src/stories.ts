// Registry of all data stories. The hub, the "next story" links and the headline facts all read
// from here, so a new story only needs an entry in this list (plus its page and component).
import { survey } from './butterflies';
import apples from './data/apples.json';
import tourism from './data/tourism.json';
import { localeOf, translator, type Lang, type Page } from './i18n';


export type Fact = { value: string; label: string };
export type Story = {
  page: Exclude<Page, 'hub'>;
  topic: string;
  question: string;
  period: string;
  source: string;
  facts: Fact[];
  preview: { kind: 'line' | 'bars' | 'dots'; values: (number | null)[] };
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

/** All stories in reading order. */
export const storiesFor = (lang: Lang): Story[] => [tourismStory(lang), applesStory(lang), butterflyStory(lang)];

/** The story to suggest after `page`; wraps around to the first. */
export function nextStory(lang: Lang, page: Story['page']) {
  const list = storiesFor(lang);
  return list[(list.findIndex((story) => story.page === page) + 1) % list.length];
}

