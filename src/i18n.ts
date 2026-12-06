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
export type Page = 'hub' | 'tourism' | 'apples' | 'speck' | 'butterflies' | 'land' | 'guests' | 'emigration' | 'snow';
export const routes: Record<Page, Record<Lang, string>> = {
  butterflies: { de: '/schmetterlinge/', it: '/it/farfalle/', lld: '/lld/paoi/' },
  hub: { de: '/', it: '/it/', lld: '/lld/' },
  tourism: { de: '/tourismus/', it: '/it/turismo/', lld: '/lld/turism/' },
  apples: { de: '/aepfel/', it: '/it/mele/', lld: '/lld/pom/' },
  speck: { de: '/speck/', it: '/it/speck/', lld: '/lld/spech/' },
  guests: { de: '/unsichtbare-bevoelkerung/', it: '/it/popolazione-invisibile/', lld: '/lld/popolaziun-nia-vijibla/' },
  land: { de: '/boden-wohnen/', it: '/it/suolo-casa/', lld: '/lld/tera-ciasa/' },
  snow: { de: '/weisse-weihnachten/', it: '/it/bianco-natale/', lld: '/lld/nadel-blanch/' },
  emigration: { de: '/abwanderung/', it: '/it/emigrazione/', lld: '/lld/emigraziun/' },
};
export const pathOf = (lang: Lang, page: Page = 'hub') =>
  import.meta.env.BASE_URL.replace(/\/$/, '') + routes[page][lang];
export const nameOf = (place: Place, id: string, lang: Lang) =>
  lang === 'lld' ? LADIN_NAMES[id] ?? place.de : place[lang];
export const translator = (lang: Lang) => (de: string, it: string, lld: string) =>
  lang === 'lld' ? lld : lang === 'it' ? it : de;
