export type Lang = 'de' | 'it' | 'lld';
type Place = { de: string; it: string };

/** Ladin names for the eight Ladin municipalities and Bozen; other places keep their German name. */
const LADIN_NAMES: Record<string, string> = {
  '021006': 'Badia',
  '021026': 'Corvara',
  '021047': 'Mareo',
  '021082': 'San Martin de Tor',
  '021117': 'La Val',
  '021061': 'Urtijëi',
  '021085': 'Santa Cristina Gherdëina',
  '021089': 'Sëlva',
  '021008': 'Balsan',
};

export const langOf = (value: string | null | undefined): Lang => (value === 'it' || value === 'lld' ? value : 'de');
export const localeOf = (lang: Lang) => (lang === 'it' ? 'it-IT' : 'de-IT');
export const pathOf = (lang: Lang) => (lang === 'de' ? '/' : `/${lang}/`);
export const nameOf = (place: Place, id: string, lang: Lang) =>
  lang === 'lld' ? LADIN_NAMES[id] ?? place.de : place[lang];
export const translator = (lang: Lang) => (de: string, it: string, lld: string) =>
  lang === 'lld' ? lld : lang === 'it' ? it : de;
