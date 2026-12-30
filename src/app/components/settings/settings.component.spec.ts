import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';

import { SettingsComponent } from './settings.component';
import { MosqueIqamahService } from '../../services/mosque-iqamah.service';
import { CitiesService } from '../../services/cities.service';
import { FALLBACK_CITIES, parseCityRows, setCities } from '../../data/cities';

describe('SettingsComponent', () => {
  let component: SettingsComponent;
  let fixture: ComponentFixture<SettingsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [SettingsComponent],
      imports: [FormsModule, RouterTestingModule],
      providers: [
        {
          provide: CitiesService,
          useValue: {
            load: () => of(FALLBACK_CITIES),
            get snapshot() {
              return FALLBACK_CITIES;
            },
          },
        },
        {
          provide: MosqueIqamahService,
          useValue: {
            listMosques: () =>
              of([
                { slug: 'iona', name: 'IONA Masjid', city: 'Warren', state: 'MI' },
                { slug: 'madania', name: 'Madania Masjid', city: 'Warren', state: 'MI' },
                { slug: 'mcm', name: 'MCM Masjid', city: 'Sterling Heights', state: 'MI' },
              ]),
            mosqueOptionLabel: (mosque: { name: string; city?: string; state?: string; address?: string }) => {
              const place = [mosque.city, mosque.state].filter(Boolean).join(', ');
              return mosque.address
                ? `${mosque.name}, ${place} — ${mosque.address}`
                : `${mosque.name}, ${place}`;
            },
            mosqueCityOptionLabel: (mosque: { name: string; address?: string }) =>
              mosque.address ? `${mosque.name} — ${mosque.address}` : mosque.name,
          },
        },
      ],
    }).compileComponents();

    setCities(FALLBACK_CITIES);
    fixture = TestBed.createComponent(SettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    setCities(FALLBACK_CITIES);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('slides the prayer panel toward the clock when dragged left and the clock is on the left', () => {
    component.panelLeft = true;
    component.onPrayerShiftSlider(-18);
    expect(component.prayerPanelShift).toBe(18);
    expect(component.prayerShiftSlider).toBe(-18);
  });

  it('lets the prayer panel slide fully left and fully right', () => {
    component.panelLeft = true;
    component.onPrayerShiftSlider(-40);
    expect(component.prayerShiftSlider).toBe(-40);
    expect(component.prayerPanelShift).toBe(40);
    component.onPrayerShiftSlider(40);
    expect(component.prayerShiftSlider).toBe(40);
    expect(component.prayerPanelShift).toBe(-40);
  });

  it('shows a separate iqamah size control when two or more masjids are favorited', () => {
    component.favoriteMosqueSlugs = ['iona'];
    expect(component.showFavoriteIqamahScale).toBeFalse();
    component.favoriteMosqueSlugs = ['iona', 'madania'];
    expect(component.showFavoriteIqamahScale).toBeTrue();
  });

  it('offers location cities only after a state is chosen', () => {
    expect(component.locationState).toBe('MI');
    expect(component.locationCities.map((city) => city.cityName)).toContain('Warren');
    expect(component.locationCities.map((city) => city.cityName)).toContain('Sterling Heights');

    component.selectLocationCity('warren-mi');

    expect(component.lat).toBe('42.5145');
    expect(component.lng).toBe('-83.0147');
    expect(component.timezone).toBe('America/Detroit');
    expect(component.locationCityFieldValue).toBe('Warren');
  });

  it('filters the city list as the city name is typed', () => {
    component.openLocationCityList();
    component.onLocationCityQuery('war');
    expect(component.locationCities.map((city) => city.cityName)).toEqual(['Warren']);
  });

  it('lists every loaded state and that state’s cities', () => {
    setCities(
      parseCityRows([
        ['warren-mi', 'Warren', 'MI', 42.5145, -83.0147, 'America/Detroit'],
        ['buffalo-ny', 'Buffalo', 'NY', 42.8864, -78.8784, 'America/New_York'],
      ])
    );
    expect(component.locationStates).toEqual(['MI', 'NY']);
    component.locationState = 'NY';
    component.onLocationStateChange();
    expect(component.locationCities.map((city) => city.cityName)).toEqual(['Buffalo']);
    component.selectLocationCity('buffalo-ny');
    expect(component.timezone).toBe('America/New_York');
  });

  it('offers city masjids only after a state and city are chosen', () => {
    expect(component.mosqueIqamahState).toBe('MI');
    expect(component.mosqueIqamahCity).toBe('');
    expect(component.mosqueIqamahCities).toEqual(['Sterling Heights', 'Warren']);
    expect(component.mosqueIqamahOptions.map((option) => option.value)).toEqual([]);

    component.mosqueIqamahCity = 'Warren';
    component.onMosqueCityChange();

    expect(component.mosqueIqamahOptions.map((option) => option.value)).toEqual([
      'iona',
      'madania',
    ]);
    expect(component.mosqueIqamahOptions[0].label).toBe('IONA Masjid');
    expect(component.mosqueIqamahOptions[1].label).toBe('Madania Masjid');
    fixture.detectChanges();
    const dropdown = (fixture.nativeElement as HTMLElement).querySelector(
      'select[name="mosquePick"]'
    ) as HTMLSelectElement;
    expect(dropdown).toBeTruthy();
    expect(Array.from(dropdown.options).map((option) => option.textContent?.trim())).toEqual([
      'Select a masjid',
      'IONA Masjid',
      'Madania Masjid',
    ]);
  });

  it('keeps favorite masjids on this device selection list', () => {
    component.mosqueIqamahCity = 'Warren';
    component.onMosqueCityChange();
    component.toggleFavoriteMosque('iona');
    component.toggleFavoriteMosque('madania');
    expect(component.favoriteMosqueSlugs).toEqual(['iona', 'madania']);
    expect(component.availableMosqueOptions).toEqual([]);
    component.toggleFavoriteMosque('iona');
    expect(component.favoriteMosqueSlugs).toEqual(['madania']);
    expect(component.availableMosqueOptions.map((option) => option.value)).toEqual(['iona']);
  });
});

