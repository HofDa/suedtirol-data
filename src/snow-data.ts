import snow from './data/snow.json';

export const years = snow.years;
export const places: Record<string, (typeof snow.places)['021008']> = snow.places;
export const itemUrl = (i: number) => 'https://stac.eurac.edu/collections/ALPS_SNOW_map_MODIS/items/' + snow.items[i];
export type Scope = 'town' | 'area';

// A majority must still hold if every unobserved cell had the opposite state.
export function condition([white, bare, unknown]: number[]) {
  if (white > bare + unknown) return 'snow';
  if (bare > white + unknown) return 'bare';
  return 'open';
}
