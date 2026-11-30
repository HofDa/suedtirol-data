import { translator, type Lang } from './i18n';

// BMS, Ergebnisse aus zwei Jahren Biodiversitätsmonitoring, May 2021, tables 1–2.
export const survey = {
  observed: 128,
  regional: 185,
  period: '2019–2020',
  report: 'https://webassets.eurac.edu/31538/1631084586-biodiversity-monitoring-pressematerial-de.pdf',
  method: 'https://biodiversity.eurac.edu/de/was-erheben-wir/tagfalter/',
};

export function habitats(lang: Lang) {
  const t = translator(lang);
  return [
    { label: t('Extensive Wiesen', 'Prati estensivi', 'Prá estensifs'), low: 15, high: 20 },
    { label: t('(Semi-)intensive Wiesen', 'Prati (semi-)intensivi', 'Prá (semi-)intensifs'), low: 15, high: 20 },
    { label: t('Weiden', 'Pascoli', 'Pasć'), low: 15, high: 20 },
    { label: t('Weinberge', 'Vigneti', 'Vignes'), low: 5, high: 10 },
    { label: t('Obstanlagen', 'Frutteti', 'Fruticultöres'), low: 5, high: 10 },
    { label: t('Äcker', 'Seminativi', 'Ciampagn'), low: 5, high: 10 },
    { label: t('Wälder', 'Boschi', 'Bosć'), low: 1, high: 5 },
    { label: t('Alpine Flächen', 'Ambienti alpini', 'Ambiënć alpins'), low: 8, high: 12 },
    { label: t('Seen und Moore', 'Laghi e torbiere', 'Lês y torbieres'), low: 8, high: 12 },
    { label: t('Siedlungen', 'Insediamenti', 'Paisc'), low: 5, high: 10 },
  ];
}
