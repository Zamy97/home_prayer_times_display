import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { HomeComponent, favoriteMosqueNameChars } from './home.component';
import { PrayerTimesService } from '../../services/prayer-times.service';
import { SettingsService, PrayerSettings } from '../../services/settings.service';
import { WeatherService } from '../../services/weather.service';
import { GeolocationService } from '../../services/geolocation.service';
import { HijriDateService } from '../../services/hijri-date.service';
import { MosqueIqamahService } from '../../services/mosque-iqamah.service';
import { WeatherEffectsComponent } from '../weather-effects/weather-effects.component';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;

  const settingsWithCoords: PrayerSettings = {
    coords: { lat: 42.3314, lng: -83.0458 },
    method: 'ISNA',
    asr: 'Hanafi',
    fajrAngle: 'method',
    ishaAngle: 'method',
    timezone: 'America/Detroit',
    panelLeft: true,
    prayerPanelShift: 0,
    nightMode: 'off',
    sleepMode: 'off',
    prayerBanAlert: true,
    weatherEffects: false,
    sleepModeScale: { clock: 1, clockDouble: 1, facts: 1, labels: 1 },
    screenLayout: 'landscape',
    displayLanguage: 'en',
    clockPanelScale: { date: 1, temp: 1, clock: 1, clockDouble: 1, countdown: 1, sun: 1 },
    prayerPanelScale: { names: 1, times: 1, labels: 1, iqamahTimes: 1 },
    dayClockColor: 'black',
    nightClockColor: 'amber',
    dayBackground: 'white',
    nightBackground: 'black',
    simpleDayClockColor: 'black',
    simpleNightClockColor: 'amber',
    simpleDayBackground: 'white',
    simpleNightBackground: 'black',
    colorRotation: 'off',
    mosqueIqamahSource: 'iona',
    favoriteMosqueSlugs: ['iona'],
  };

  const settingsSubject = new BehaviorSubject<PrayerSettings>(settingsWithCoords);

  beforeEach(async () => {
    settingsSubject.next(settingsWithCoords);

    await TestBed.configureTestingModule({
      declarations: [HomeComponent],
      imports: [WeatherEffectsComponent],
      providers: [
        {
          provide: SettingsService,
          useValue: {
            settings$: settingsSubject.asObservable(),
            getSettings: () => settingsSubject.value,
            saveSettings: jasmine.createSpy('saveSettings'),
            setSunTimes: jasmine.createSpy('setSunTimes'),
            setSleepIshaAtMs: jasmine.createSpy('setSleepIshaAtMs'),
            isNightActive: () => false,
            isSleepModeActive: () => false,
            isOvernightSleepWindow: () => false,
            isDaytimeBySun: () => true,
            clockColorHex: () => '#111',
            boardBackgroundHex: () => '#fff',
            clockOnDarkHex: () => '#fff',
          },
        },
        {
          provide: PrayerTimesService,
          useValue: {
            getLocalDateKey: () => '2026-10-14',
            getCachedTodayTimes: () => null,
            computeAndCacheTodayTimes: () => ({
              times: {
                fajr: '5:30 AM',
                dhuhr: '1:15 PM',
                asr: '4:45 PM',
                maghrib: '7:50 PM',
                isha: '9:15 PM',
                sunrise: '6:45 AM',
                sunset: '7:40 PM',
              },
            }),
            computeTimes: () => ({
              fajr: '5:31 AM',
              dhuhr: '1:15 PM',
              asr: '4:45 PM',
              maghrib: '7:50 PM',
              isha: '9:15 PM',
              sunrise: '6:46 AM',
              sunset: '7:40 PM',
            }),
          },
        },
        {
          provide: WeatherService,
          useValue: { getCurrentWeather: () => ({ subscribe: () => undefined }) },
        },
        {
          provide: GeolocationService,
          useValue: { getCurrentPosition: () => ({ subscribe: () => undefined }) },
        },
        {
          provide: HijriDateService,
          useValue: {
            ensureCalendar: () => of(null),
            refresh: () => of(null),
            formatForDate: () => ({
              day: 21,
              monthIndex: 3,
              monthName: 'Rabi al-Awwal',
              year: 1448,
              label: 'RABI AL-AWWAL 21',
              source: 'chc',
            }),
          },
        },
        {
          provide: MosqueIqamahService,
          useValue: {
            listMosques: () =>
              of([
                {
                  slug: 'iona',
                  name: 'IONA Masjid',
                  city: 'Warren',
                  state: 'MI',
                  latitude: 42.50325,
                  longitude: -83.06729,
                },
                {
                  slug: 'madania',
                  name: 'Madania Masjid',
                  city: 'Warren',
                  state: 'MI',
                  latitude: 42.49,
                  longitude: -83.03,
                },
              ]),
            loadFavorites: (slugs: string[]) =>
              of(
                slugs.map((slug) => ({
                  slug,
                  name: slug === 'madania' ? 'Madania Masjid' : 'IONA Masjid',
                  date: '2026-10-14',
                  fajr: '06:45',
                  dhuhr: '14:00',
                  asr: '17:30',
                  maghrib: '19:00',
                  isha: '20:30',
                }))
              ),
            peekDay: () => null,
            nextIqamah: () => ({
              key: 'isha',
              time: '8:30',
              ampm: 'PM',
              atMs: Date.now() + 12 * 60_000,
            }),
            columnLabel: (name?: string, slug?: string) =>
              (name || slug || 'IQAMAH').split(' ')[0].toUpperCase(),
            formatIqamah: (value?: string | null) => {
              if (!value) return null;
              const [hRaw, mRaw] = value.split(':');
              const hour24 = Number(hRaw);
              const minute = Number(mRaw);
              const ampm = hour24 >= 12 ? 'PM' : 'AM';
              const hour12 = hour24 % 12 || 12;
              return { time: `${hour12}:${String(minute).padStart(2, '0')}`, ampm };
            },
            resolveMaghribIqamah: (
              slug: string,
              posted?: string | null,
              sunsetAtMs?: number | null
            ) => {
              if (posted) {
                const [hRaw, mRaw] = posted.split(':');
                const hour24 = Number(hRaw);
                const minute = Number(mRaw);
                const ampm = hour24 >= 12 ? 'PM' : 'AM';
                const hour12 = hour24 % 12 || 12;
                return { time: `${hour12}:${String(minute).padStart(2, '0')}`, ampm };
              }
              if (slug !== 'furqaan' || sunsetAtMs == null) return null;
              const at = new Date(sunsetAtMs + 10 * 60_000);
              const hour24 = at.getHours();
              const minute = at.getMinutes();
              const ampm = hour24 >= 12 ? 'PM' : 'AM';
              const hour12 = hour24 % 12 || 12;
              return { time: `${hour12}:${String(minute).padStart(2, '0')}`, ampm };
            },
          },
        },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads prayer times on init so a full page reload still shows them', () => {
    expect(component.times?.fajr?.time).toBe('5:30');
    expect(component.times?.isha?.time).toBe('9:15');
  });

  it('exposes the prayer panel shift as a CSS variable', () => {
    expect(component.prayerShift).toBe('0%');
  });

  it('shows one chosen masjid as an iqamah column next to each start time', () => {
    expect(component.showIqamahColumn).toBeTrue();
    expect(component.showFavoriteMosques).toBeFalse();
    expect(component.iqamahColumnLabel).toBe('IONA');
    expect(component.iqamah?.fajr).toEqual({ time: '6:45', ampm: 'AM' });
    expect(component.iqamah?.dhuhr).toEqual({ time: '2:00', ampm: 'PM' });
    expect(component.iqamah?.asr).toEqual({ time: '5:30', ampm: 'PM' });
    expect(component.iqamah?.maghrib).toEqual({ time: '7:00', ampm: 'PM' });
    expect(component.iqamah?.isha).toEqual({ time: '8:30', ampm: 'PM' });
    const times = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.iqamah-cell .time')
    ).map((el) => el.textContent?.replace(/\s+/g, ''));
    expect(times).toEqual(['6:45AM', '2:00PM', '5:30PM', '7:00PM', '8:30PM']);
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.favoriteMosque').length
    ).toBe(0);
  });

  it('hides the iqamah column when the masjid has no times for today', () => {
    component.iqamah = {
      fajr: null,
      dhuhr: null,
      asr: null,
      maghrib: null,
      isha: null,
    };
    fixture.detectChanges();
    expect(component.showIqamahColumn).toBeFalse();
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.iqamah-cell').length
    ).toBe(0);
  });

  it('shows favorite masjid cards when two or more masjids are chosen', () => {
    settingsSubject.next({
      ...settingsWithCoords,
      favoriteMosqueSlugs: ['iona', 'madania'],
      mosqueIqamahSource: 'iona',
    });
    fixture.detectChanges();
    expect(component.showIqamahColumn).toBeFalse();
    expect(component.showFavoriteMosques).toBeTrue();
    expect(component.favoriteCards.map((card) => card.name).sort()).toEqual([
      'IONA Masjid',
      'Madania Masjid',
    ]);
    expect(component.favoriteCards[0]?.nextTime).toBe('8:30');
    expect(component.favoriteCards[0]?.nextAmpm).toBe('PM');
    const names = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.favoriteMosqueName')
    ).map((el) => el.textContent?.trim());
    expect(names.sort()).toEqual(['IONA Masjid', 'Madania Masjid']);
    expect(component.favoriteCards.every((card) => card.nameChars === card.name.length)).toBeTrue();
    expect(favoriteMosqueNameChars('Michigan Islamic Institute')).toBe(26);
    expect(favoriteMosqueNameChars('IONA Masjid')).toBe(11);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.favoriteMosqueTime')?.textContent?.trim()
    ).toBe('8:30PM');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.favoriteMosqueTime .ampm')?.textContent?.trim()
    ).toBe('PM');
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.iqamah-cell').length
    ).toBe(0);
  });

  it('hides favorite masjid cards when none are chosen', () => {
    component.settings = { ...component.settings, favoriteMosqueSlugs: [], mosqueIqamahSource: 'off' };
    component.favoriteCards = [];
    component.iqamah = null;
    fixture.detectChanges();
    expect(component.showFavoriteMosques).toBeFalse();
    expect(component.showIqamahColumn).toBeFalse();
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.favoriteMosque').length
    ).toBe(0);
  });
});

describe('HomeComponent auto night hydration', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;
  let sunTimesReady = false;

  const settingsAutoNight: PrayerSettings = {
    coords: { lat: 42.3314, lng: -83.0458 },
    method: 'ISNA',
    asr: 'Hanafi',
    fajrAngle: 'method',
    ishaAngle: 'method',
    timezone: 'America/Detroit',
    panelLeft: true,
    prayerPanelShift: 0,
    nightMode: 'auto',
    sleepMode: 'off',
    prayerBanAlert: true,
    weatherEffects: false,
    sleepModeScale: { clock: 1, clockDouble: 1, facts: 1, labels: 1 },
    screenLayout: 'landscape',
    displayLanguage: 'en',
    clockPanelScale: { date: 1, temp: 1, clock: 1, clockDouble: 1, countdown: 1, sun: 1 },
    prayerPanelScale: { names: 1, times: 1, labels: 1, iqamahTimes: 1 },
    dayClockColor: 'black',
    nightClockColor: 'amber',
    dayBackground: 'white',
    nightBackground: 'black',
    simpleDayClockColor: 'black',
    simpleNightClockColor: 'amber',
    simpleDayBackground: 'white',
    simpleNightBackground: 'black',
    colorRotation: 'off',
    mosqueIqamahSource: 'off',
    favoriteMosqueSlugs: [],
  };

  const settingsSubject = new BehaviorSubject<PrayerSettings>(settingsAutoNight);
  const computeAndCacheTodayTimes = jasmine.createSpy('computeAndCacheTodayTimes').and.returnValue({
    times: {
      fajr: '5:30 AM',
      dhuhr: '1:15 PM',
      asr: '4:45 PM',
      maghrib: '7:50 PM',
      isha: '9:15 PM',
      sunrise: '6:45 AM',
      sunset: '5:05 PM',
    },
  });

  beforeEach(async () => {
    sunTimesReady = false;
    settingsSubject.next(settingsAutoNight);
    computeAndCacheTodayTimes.calls.reset();

    await TestBed.configureTestingModule({
      declarations: [HomeComponent],
      imports: [WeatherEffectsComponent],
      providers: [
        {
          provide: SettingsService,
          useValue: {
            settings$: settingsSubject.asObservable(),
            getSettings: () => settingsSubject.value,
            saveSettings: jasmine.createSpy('saveSettings'),
            setSunTimes: () => {
              sunTimesReady = true;
            },
            setSleepIshaAtMs: jasmine.createSpy('setSleepIshaAtMs'),
            hasTodaySunTimes: () => sunTimesReady,
            // Before sun times, the 8pm fallback treats 6:47pm as daytime.
            isNightActive: () => sunTimesReady,
            isSleepModeActive: () => false,
            isOvernightSleepWindow: () => false,
            isDaytimeBySun: () => !sunTimesReady,
            clockColorHex: () => '#111',
            boardBackgroundHex: () => '#fff',
            clockOnDarkHex: () => '#fff',
          },
        },
        {
          provide: PrayerTimesService,
          useValue: {
            getLocalDateKey: () => '2026-12-25',
            getCachedTodayTimes: () => null,
            computeAndCacheTodayTimes,
            computeTimes: () => computeAndCacheTodayTimes().times,
          },
        },
        {
          provide: WeatherService,
          useValue: { getCurrentWeather: () => ({ subscribe: () => undefined }) },
        },
        {
          provide: GeolocationService,
          useValue: { getCurrentPosition: () => ({ subscribe: () => undefined }) },
        },
        {
          provide: HijriDateService,
          useValue: {
            ensureCalendar: () => of(null),
            refresh: () => of(null),
            formatForDate: () => ({
              day: 15,
              monthIndex: 6,
              monthName: 'Rajab',
              year: 1448,
              label: 'RAJAB 15',
              source: 'chc',
            }),
          },
        },
        {
          provide: MosqueIqamahService,
          useValue: {
            listMosques: () => of([]),
            loadFavorites: () => of([]),
            peekDay: () => null,
            nextIqamah: () => null,
            loadToday: () => of(null),
            columnLabel: (name?: string, slug?: string) =>
              (name || slug || 'IQAMAH').split(' ')[0].toUpperCase(),
            formatIqamah: () => null,
            resolveMaghribIqamah: () => null,
          },
        },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('does not play the sunset overlay when the board loads after sunset', () => {
    expect(component.nightActive).toBeTrue();
    expect(component.skyTransition).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.skyTransition')).toBeNull();
  });

  it('does not recompute prayer times when preview settings clone the same coords', () => {
    const callsAfterInit = computeAndCacheTodayTimes.calls.count();
    settingsSubject.next({
      ...settingsAutoNight,
      coords: { lat: 42.3314, lng: -83.0458 },
      clockPanelScale: { ...settingsAutoNight.clockPanelScale, clock: 1.2 },
    });
    fixture.detectChanges();

    expect(computeAndCacheTodayTimes.calls.count()).toBe(callsAfterInit);
    expect(component.skyTransition).toBeNull();
  });
});
