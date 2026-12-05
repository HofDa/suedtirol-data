// Derived Speck and pig figures shared by the story, its explore view and the hub.
import data from './data/speck.json';

const { census, municipalities, speck } = data;
const igpYears = Object.keys(speck.igp).map(Number);
const totalYears = Object.keys(speck.total).map(Number);
const igp = (year: number) => speck.igp[String(year) as keyof typeof speck.igp] * 1000;
const total = (year: number) => speck.total[String(year) as keyof typeof speck.total] * 1000;

/** The census year: pigs in South Tyrol are compared with the hams produced that year. */
export const censusYear = 2020;
export const lastYear = igpYears.at(-1)!;
export const pigsLocal = census.province.TOTPIG_heads;
export const pigFarms = census.province.TOTPIG_farms;
export const hamsCensusYear = total(censusYear);
/** Every ham is one hind leg, so two hams per pig. */
export const pigsNeeded = hamsCensusYear / 2;
/** The herd graphic shows 100 symbols. */
export const pigsPerSymbol = pigsNeeded / 100;
export const localShareOfSymbol = pigsLocal / pigsPerSymbol;
/** One in how many hams could come from South Tyrol if every local pig became Speck. */
export const oneIn = hamsCensusYear / (pigsLocal * 2);

export const pigsPerFarm = pigsLocal / pigFarms;
export const pigsPerFarmItaly = census.italy.TOTPIG_heads / census.italy.TOTPIG_farms;
export const cattlePerPig = census.province.TOTCATT_heads / pigsLocal;

export const igpSeries = igpYears.map((year) => ({ year, value: igp(year) }));
export const totalSeries = totalYears.map((year) => ({ year, value: total(year) }));
export const igpLast = igp(lastYear);
export const totalLast = total(lastYear);
export const igpShareLast = (igpLast / totalLast) * 100;
export const igpPeak = igpSeries.reduce((a, b) => (b.value > a.value ? b : a));
export const totalPeak = totalSeries.reduce((a, b) => (b.value > a.value ? b : a));

export { census, municipalities, speck };
