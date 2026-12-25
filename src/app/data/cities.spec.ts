import {
  CITIES,
  FALLBACK_CITIES,
  citiesInState,
  cityStateOptions,
  parseCityRows,
  setCities,
} from './cities';

describe('city location filters', () => {
  afterEach(() => {
    setCities(FALLBACK_CITIES);
  });

  it('lists unique states from the current city list', () => {
    expect(cityStateOptions()).toEqual(['MI']);
    setCities(
      parseCityRows([
        ['warren-mi', 'Warren', 'MI', 42.5145, -83.0147, 'America/Detroit'],
        ['buffalo-ny', 'Buffalo', 'NY', 42.8864, -78.8784, 'America/New_York'],
      ])
    );
    expect(cityStateOptions()).toEqual(['MI', 'NY']);
  });

  it('lists only cities in the chosen state', () => {
    expect(citiesInState(CITIES, '').map((city) => city.id)).toEqual([]);
    expect(citiesInState(CITIES, 'OH').map((city) => city.id)).toEqual([]);
    expect(citiesInState(CITIES, 'MI').map((city) => city.cityName)).toEqual([
      'Ann Arbor',
      'Center Line',
      'Dearborn',
      'Detroit',
      'Farmington Hills',
      'Livonia',
      'Sterling Heights',
      'Troy',
      'Warren',
      'Westland',
    ]);
  });

  it('parses compact nationwide city rows', () => {
    const cities = parseCityRows([
      ['buffalo-ny', 'Buffalo', 'NY', 42.8864, -78.8784, 'America/New_York'],
      ['bad'],
    ]);
    expect(cities).toEqual([
      {
        id: 'buffalo-ny',
        name: 'Buffalo, NY',
        cityName: 'Buffalo',
        state: 'NY',
        lat: 42.8864,
        lng: -78.8784,
        timezone: 'America/New_York',
      },
    ]);
  });
});
