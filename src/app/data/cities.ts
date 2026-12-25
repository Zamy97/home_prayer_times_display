/**
 * Cities with coordinates and timezone for the location dropdown.
 * House kits start with the Metro Detroit list; nationwide cities load from
 * /assets/us-cities.json. Keep house city ids stable for saved settings.
 */
export type City = {
  id: string;
  name: string;
  cityName: string;
  state: string;
  lat: number;
  lng: number;
  /** IANA timezone (e.g. America/Detroit). Used when this city is selected. */
  timezone: string;
};

/** Compact row: [id, cityName, state, lat, lng, timezone] */
export type CityRow = [string, string, string, number, number, string];

export const FALLBACK_CITIES: City[] = [
  { id: 'center-line-mi', name: 'Center Line, MI', cityName: 'Center Line', state: 'MI', lat: 42.485, lng: -83.0277, timezone: 'America/Detroit' },
  { id: 'warren-mi', name: 'Warren, MI', cityName: 'Warren', state: 'MI', lat: 42.5145, lng: -83.0147, timezone: 'America/Detroit' },
  { id: 'detroit-mi', name: 'Detroit, MI', cityName: 'Detroit', state: 'MI', lat: 42.3314, lng: -83.0458, timezone: 'America/Detroit' },
  { id: 'dearborn-mi', name: 'Dearborn, MI', cityName: 'Dearborn', state: 'MI', lat: 42.3223, lng: -83.1763, timezone: 'America/Detroit' },
  { id: 'sterling-heights-mi', name: 'Sterling Heights, MI', cityName: 'Sterling Heights', state: 'MI', lat: 42.5803, lng: -83.0302, timezone: 'America/Detroit' },
  { id: 'troy-mi', name: 'Troy, MI', cityName: 'Troy', state: 'MI', lat: 42.6056, lng: -83.1499, timezone: 'America/Detroit' },
  { id: 'ann-arbor-mi', name: 'Ann Arbor, MI', cityName: 'Ann Arbor', state: 'MI', lat: 42.2808, lng: -83.743, timezone: 'America/Detroit' },
  { id: 'livonia-mi', name: 'Livonia, MI', cityName: 'Livonia', state: 'MI', lat: 42.3684, lng: -83.3527, timezone: 'America/Detroit' },
  { id: 'farmington-hills-mi', name: 'Farmington Hills, MI', cityName: 'Farmington Hills', state: 'MI', lat: 42.4989, lng: -83.3677, timezone: 'America/Detroit' },
  { id: 'westland-mi', name: 'Westland, MI', cityName: 'Westland', state: 'MI', lat: 42.3242, lng: -83.4002, timezone: 'America/Detroit' },
];

/** Live list used by Settings. Starts as the house fallback until nationwide cities load. */
export let CITIES: City[] = FALLBACK_CITIES;

export function setCities(cities: City[]): void {
  CITIES = cities.length ? cities : FALLBACK_CITIES;
}

export function parseCityRows(rows: unknown): City[] {
  if (!Array.isArray(rows)) return [];
  const cities: City[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const [id, cityName, state, lat, lng, timezone] = row;
    if (typeof id !== 'string' || !id.trim()) continue;
    if (typeof cityName !== 'string' || !cityName.trim()) continue;
    if (typeof state !== 'string' || !state.trim()) continue;
    if (typeof lat !== 'number' || !Number.isFinite(lat)) continue;
    if (typeof lng !== 'number' || !Number.isFinite(lng)) continue;
    if (typeof timezone !== 'string' || !timezone.trim()) continue;
    const trimmedName = cityName.trim();
    const trimmedState = state.trim();
    cities.push({
      id: id.trim(),
      name: `${trimmedName}, ${trimmedState}`,
      cityName: trimmedName,
      state: trimmedState,
      lat,
      lng,
      timezone: timezone.trim(),
    });
  }
  return cities;
}

/** Value for "Other (enter coordinates)" in the dropdown; no city selected. */
export const OTHER_CITY_ID = '';

export function cityStateOptions(cities: City[] = CITIES): string[] {
  return [...new Set(cities.map((city) => city.state).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function citiesInState(cities: City[], state: string): City[] {
  if (!state) return [];
  return cities
    .filter((city) => city.state === state)
    .slice()
    .sort((a, b) => a.cityName.localeCompare(b.cityName));
}
