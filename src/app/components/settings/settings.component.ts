import { Component, DestroyRef, ElementRef, HostListener, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PrayTimeMethod } from '../../lib/praytime';
import { CITIES, OTHER_CITY_ID, citiesInState, cityStateOptions } from '../../data/cities';
import { CitiesService } from '../../services/cities.service';
import { GeoError, GeolocationService } from '../../services/geolocation.service';
import {
  FAVORITE_MOSQUE_LIMIT,
  MosqueIqamahService,
  MosqueOption,
  mosqueCityOptions,
  mosqueStateOptions,
  mosquesInCity,
  normalizeFavoriteMosqueSlugs,
} from '../../services/mosque-iqamah.service';
import {
  AsrMethod,
  DisplayLanguage,
  ClockPanelScale,
  ColorRotation,
  DayClockColor,
  DayBackground,
  DEFAULT_CLOCK_PANEL_SCALE,
  DEFAULT_PRAYER_PANEL_SCALE,
  DEFAULT_SLEEP_MODE_SCALE,
  FajrAngleOption,
  IshaAngleOption,
  NightClockColor,
  NightBackground,
  MosqueIqamahSource,
  NightMode,
  SleepModeOption,
  PANEL_SCALE_MAX,
  PANEL_SCALE_MIN,
  PANEL_SCALE_STEP,
  PRAYER_PANEL_SHIFT_MAX,
  DEFAULT_PRAYER_PANEL_SHIFT,
  normalizePrayerPanelShift,
  PrayerPanelScale,
  PrayerSettings,
  ScreenLayout,
  SleepModeScale,
  SettingsService,
} from '../../services/settings.service';

type SizingStudio = 'clock' | 'prayer' | 'sleep';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.css'],
})
export class SettingsComponent implements OnInit {
  private readonly settingsService = inject(SettingsService);
  private readonly geolocation = inject(GeolocationService);
  private readonly citiesService = inject(CitiesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mosqueIqamahService = inject(MosqueIqamahService);

  /** 'loading' while requesting, null when idle, message when error */
  geoStatus: 'loading' | null | string = null;

  readonly methodOptions: Array<{ value: PrayTimeMethod; label: string }> = [
    { value: 'ISNA', label: 'ISNA (North America — Fajr 15°, Isha 15°)' },
    { value: 'MWL', label: 'MWL (Muslim World League — Fajr 18°, Isha 17°)' },
    { value: 'Egypt', label: 'Egyptian General Authority (Fajr 19.5°, Isha 17.5°)' },
    { value: 'Makkah', label: 'Umm al-Qura (Makkah — Fajr 18.5°, Isha 90 min)' },
    { value: 'Karachi', label: 'Karachi (Fajr 18°, Isha 18°)' },
    { value: 'Singapore', label: 'Singapore (Fajr 20°, Isha 18°)' },
    { value: 'France', label: 'France (Fajr 12°, Isha 12°)' },
    { value: 'Russia', label: 'Russia (Fajr 16°, Isha 15°)' },
    { value: 'Tehran', label: 'Tehran' },
    { value: 'Jafari', label: 'Jafari' },
  ];

  readonly asrOptions: Array<{ value: AsrMethod; label: string }> = [
    { value: 'Hanafi', label: 'Hanafi' },
    { value: 'Standard', label: 'Standard' },
  ];

  mosqueCatalog: MosqueOption[] = [];
  mosqueIqamahState = '';
  mosqueIqamahCity = '';
  mosqueIqamahOptions: Array<{ value: string; label: string }> = [];
  favoriteMosqueSlugs: string[] = [];
  readonly favoriteMosqueLimit = FAVORITE_MOSQUE_LIMIT;

  get availableMosqueOptions(): Array<{ value: string; label: string }> {
    return this.mosqueIqamahOptions.filter((option) => !this.favoriteMosqueSlugs.includes(option.value));
  }

  get mosquePickDisabled(): boolean {
    return !this.mosqueIqamahCity || this.favoriteMosqueSlugs.length >= this.favoriteMosqueLimit;
  }

  get mosqueIqamahStates(): string[] {
    return mosqueStateOptions(this.mosqueCatalog);
  }

  get mosqueIqamahCities(): string[] {
    return mosqueCityOptions(this.mosqueCatalog, this.mosqueIqamahState);
  }

  readonly fajrAngleOptions: Array<{ value: FajrAngleOption; label: string }> = [
    { value: 'method', label: 'From method' },
    { value: 15, label: '15°' },
    { value: 18, label: '18°' },
  ];

  readonly ishaAngleOptions: Array<{ value: IshaAngleOption; label: string }> = [
    { value: 'method', label: 'From method' },
    { value: 15, label: '15°' },
    { value: 17, label: '17°' },
    { value: 18, label: '18°' },
  ];

  readonly nightModeOptions: Array<{ value: NightMode; label: string }> = [
    { value: 'auto', label: 'Automatic' },
    { value: 'on', label: 'Always on' },
    { value: 'off', label: 'Off' },
  ];

  readonly displayLanguageOptions: Array<{ value: DisplayLanguage; label: string }> = [
    { value: 'en', label: 'English' },
    { value: 'bn', label: 'Bangla' },
  ];

  readonly sleepModeOptions: Array<{ value: SleepModeOption; label: string }> = [
    { value: 'off', label: 'Off' },
    { value: 'sleep', label: 'Sleep only' },
    { value: 'always', label: 'Always' },
  ];

  /** Full prayer grid is used (always, or daytime when Sleep-only). */
  get showFullBoardControls(): boolean {
    return this.sleepMode !== 'always';
  }

  /** Simple / Sleep layout is used at least part of the day. */
  get showSimpleControls(): boolean {
    return this.sleepMode !== 'off';
  }

  /** Hourly cycle sits on Simple colors only when Always-simple hides the full board group. */
  get showHourlyOnSimple(): boolean {
    return this.sleepMode === 'always';
  }

  readonly colorRotationOptions: Array<{ value: ColorRotation; label: string }> = [
    { value: 'off', label: 'Off' },
    { value: 'hourly', label: 'Every hour' },
  ];

  readonly screenLayoutOptions: Array<{ value: ScreenLayout; label: string }> = [
    { value: 'auto', label: 'Automatic' },
    { value: 'landscape', label: 'Landscape' },
    { value: 'portrait', label: 'Portrait' },
  ];

  readonly clockPanelScaleOptions: Array<{ key: keyof ClockPanelScale; label: string }> = [
    { key: 'date', label: 'Date bar' },
    { key: 'temp', label: 'Weather / temperature' },
    { key: 'clock', label: 'Main clock (1–9)' },
    { key: 'clockDouble', label: 'Main clock (10–12)' },
    { key: 'countdown', label: 'Next prayer countdown' },
    { key: 'sun', label: 'Sunrise / sunset' },
  ];

  readonly sleepModeScaleOptions: Array<{ key: keyof SleepModeScale; label: string }> = [
    { key: 'clock', label: 'Sleep clock (1–9)' },
    { key: 'clockDouble', label: 'Sleep clock (10–12)' },
    { key: 'facts', label: 'Card times (prayer / sunrise)' },
    { key: 'labels', label: 'Card labels (SUNSET, FAJR, …)' },
  ];

  readonly prayerPanelScaleOptions: Array<{ key: 'names' | 'times' | 'labels'; label: string }> = [
    { key: 'names', label: 'Prayer names' },
    { key: 'times', label: 'Prayer times' },
    { key: 'labels', label: 'Column labels (Starts)' },
  ];

  readonly scaleMin = PANEL_SCALE_MIN;
  readonly scaleMax = PANEL_SCALE_MAX;
  readonly scaleStep = PANEL_SCALE_STEP;

  readonly dayClockColorOptions: Array<{ value: DayClockColor; label: string }> = [
    { value: 'black', label: 'Black' },
    { value: 'led-red', label: 'LED red (alarm clock, easy from a distance)' },
    { value: 'navy', label: 'Navy' },
    { value: 'charcoal', label: 'Charcoal' },
    { value: 'slate', label: 'Slate' },
    { value: 'brown', label: 'Brown' },
    { value: 'copper', label: 'Copper' },
    { value: 'amber', label: 'Amber' },
    { value: 'soft-gold', label: 'Soft gold' },
    { value: 'orange', label: 'Orange' },
    { value: 'coral', label: 'Coral' },
    { value: 'maroon', label: 'Maroon' },
    { value: 'burgundy', label: 'Burgundy' },
    { value: 'rose', label: 'Rose' },
    { value: 'pink', label: 'Pink' },
    { value: 'hot-pink', label: 'Hot pink' },
    { value: 'lilac', label: 'Lilac' },
    { value: 'purple', label: 'Purple' },
    { value: 'indigo', label: 'Indigo' },
    { value: 'green', label: 'Forest green' },
    { value: 'olive', label: 'Olive' },
    { value: 'mint', label: 'Mint' },
    { value: 'teal', label: 'Teal' },
    { value: 'blue', label: 'Royal blue' },
    { value: 'sky-blue', label: 'Sky blue' },
    { value: 'navy-blue', label: 'Navy blue' },
  ];

  readonly dayBackgroundOptions: Array<{ value: DayBackground; label: string }> = [
    { value: 'white', label: 'White' },
    { value: 'black', label: 'Black' },
    { value: 'soft-white', label: 'Soft white' },
    { value: 'warm-cream', label: 'Warm cream' },
    { value: 'cool-gray', label: 'Cool gray' },
    { value: 'mist', label: 'Mist' },
    { value: 'soft-blue', label: 'Soft blue' },
    { value: 'soft-sage', label: 'Soft sage' },
    { value: 'linen', label: 'Linen' },
    { value: 'sand', label: 'Sand' },
    { value: 'blush', label: 'Blush' },
  ];

  readonly nightClockColorOptions: Array<{ value: NightClockColor; label: string }> = [
    { value: 'amber', label: 'Amber (default)' },
    { value: 'soft-gold', label: 'Soft gold' },
    { value: 'lemon', label: 'Lemon' },
    { value: 'orange', label: 'Orange' },
    { value: 'peach', label: 'Peach' },
    { value: 'coral', label: 'Coral' },
    { value: 'led-red', label: 'LED red (alarm clock, easy from a distance)' },
    { value: 'red', label: 'Red (softer, easier on eyes at night)' },
    { value: 'crimson', label: 'Crimson' },
    { value: 'rose', label: 'Rose' },
    { value: 'pink', label: 'Pink' },
    { value: 'hot-pink', label: 'Hot pink (bright)' },
    { value: 'lilac', label: 'Lilac' },
    { value: 'lavender', label: 'Lavender' },
    { value: 'purple', label: 'Purple' },
    { value: 'mint', label: 'Mint' },
    { value: 'seafoam', label: 'Seafoam' },
    { value: 'green', label: 'Green' },
    { value: 'emerald', label: 'Emerald' },
    { value: 'teal', label: 'Teal' },
    { value: 'sky-blue', label: 'Sky blue' },
    { value: 'ice-blue', label: 'Ice blue' },
    { value: 'navy-blue', label: 'Navy blue' },
    { value: 'warm-white', label: 'Warm white' },
    { value: 'dim-white', label: 'Dim white' },
  ];

  readonly nightBackgroundOptions: Array<{ value: NightBackground; label: string }> = [
    { value: 'black', label: 'Black' },
    { value: 'deep-navy', label: 'Deep navy' },
    { value: 'ink-blue', label: 'Ink blue' },
    { value: 'midnight', label: 'Midnight' },
    { value: 'charcoal', label: 'Charcoal' },
    { value: 'graphite', label: 'Graphite' },
    { value: 'warm-black', label: 'Warm black' },
    { value: 'deep-brown', label: 'Deep brown' },
    { value: 'deep-forest', label: 'Deep forest' },
    { value: 'deep-plum', label: 'Deep plum' },
  ];

  readonly otherCityId = OTHER_CITY_ID;
  readonly deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  locationState = '';
  /** Selected city id, or OTHER_CITY_ID for manual coordinates */
  selectedCityId: string = OTHER_CITY_ID;
  locationCityQuery = '';
  locationCityOpen = false;
  private savedCityId: string = OTHER_CITY_ID;
  private locationTouched = false;

  @ViewChild('locationCityBox')
  private locationCityBox?: ElementRef<HTMLElement>;

  get locationStates(): string[] {
    return cityStateOptions();
  }

  get locationCities() {
    const cities = citiesInState(CITIES, this.locationState);
    const query = this.locationCityQuery.trim().toLowerCase();
    if (!query) return cities;
    return cities.filter((city) => city.cityName.toLowerCase().includes(query));
  }

  get locationCityFieldValue(): string {
    if (this.locationCityOpen) return this.locationCityQuery;
    if (this.selectedCityId === OTHER_CITY_ID) {
      return this.locationState ? 'Other (enter coordinates below)' : '';
    }
    return CITIES.find((city) => city.id === this.selectedCityId)?.cityName ?? '';
  }
  method: PrayTimeMethod = 'ISNA';
  asr: AsrMethod = 'Hanafi';
  mosqueIqamahSource: MosqueIqamahSource = 'off';
  fajrAngle: FajrAngleOption = 'method';
  ishaAngle: IshaAngleOption = 'method';
  timezone = this.deviceTimezone;
  lat = '';
  lng = '';
  /** true = clock/date panel on left */
  panelLeft = true;
  /** Extra % of the board given to the prayer grid. */
  prayerPanelShift = DEFAULT_PRAYER_PANEL_SHIFT;
  readonly prayerShiftSliderMin = -PRAYER_PANEL_SHIFT_MAX;
  readonly prayerShiftSliderMax = PRAYER_PANEL_SHIFT_MAX;
  nightMode: NightMode = 'off';
  sleepMode: SleepModeOption = 'off';
  prayerBanAlert = true;
  weatherEffects = false;
  screenLayout: ScreenLayout = 'auto';
  displayLanguage: DisplayLanguage = 'en';
  clockPanelScale: ClockPanelScale = { ...DEFAULT_CLOCK_PANEL_SCALE };
  sleepModeScale: SleepModeScale = { ...DEFAULT_SLEEP_MODE_SCALE };
  prayerPanelScale: PrayerPanelScale = { ...DEFAULT_PRAYER_PANEL_SCALE };
  dayClockColor: DayClockColor = 'black';
  nightClockColor: NightClockColor = 'amber';
  dayBackground: DayBackground = 'white';
  nightBackground: NightBackground = 'black';
  simpleDayClockColor: DayClockColor = 'black';
  simpleNightClockColor: NightClockColor = 'amber';
  simpleDayBackground: DayBackground = 'white';
  simpleNightBackground: NightBackground = 'black';
  colorRotation: ColorRotation = 'off';
  sizingStudio: SizingStudio | null = null;

  @ViewChild('prayerPreviewFrame')
  private prayerPreviewFrame?: ElementRef<HTMLIFrameElement>;

  @ViewChild('clockPreviewFrame')
  private clockPreviewFrame?: ElementRef<HTMLIFrameElement>;

  @ViewChild('sleepPreviewFrame')
  private sleepPreviewFrame?: ElementRef<HTMLIFrameElement>;

  ngOnInit(): void {
    const s = this.settingsService.getSettings();
    this.method = s.method;
    this.asr = s.asr;
    this.mosqueIqamahSource = s.mosqueIqamahSource ?? 'off';
    this.favoriteMosqueSlugs = normalizeFavoriteMosqueSlugs(
      s.favoriteMosqueSlugs,
      s.mosqueIqamahSource
    );
    this.mosqueIqamahState = s.mosqueIqamahState ?? '';
    this.mosqueIqamahCity = s.mosqueIqamahCity ?? '';
    this.loadMosqueOptions();
    this.fajrAngle = s.fajrAngle ?? 'method';
    this.ishaAngle = s.ishaAngle ?? 'method';
    this.timezone = s.timezone;
    this.lat = s.coords?.lat?.toString() ?? '';
    this.lng = s.coords?.lng?.toString() ?? '';
    this.panelLeft = s.panelLeft ?? true;
    this.prayerPanelShift = normalizePrayerPanelShift(s.prayerPanelShift);
    this.nightMode = s.nightMode ?? 'off';
    this.sleepMode = s.sleepMode ?? 'off';
    this.prayerBanAlert = s.prayerBanAlert !== false;
    this.weatherEffects = s.weatherEffects === true;
    this.screenLayout = s.screenLayout ?? 'auto';
    this.displayLanguage = s.displayLanguage ?? 'en';
    this.clockPanelScale = { ...(s.clockPanelScale ?? DEFAULT_CLOCK_PANEL_SCALE) };
    this.sleepModeScale = { ...(s.sleepModeScale ?? DEFAULT_SLEEP_MODE_SCALE) };
    this.prayerPanelScale = { ...(s.prayerPanelScale ?? DEFAULT_PRAYER_PANEL_SCALE) };
    this.dayClockColor = s.dayClockColor ?? 'black';
    this.nightClockColor = s.nightClockColor ?? 'amber';
    this.dayBackground = s.dayBackground ?? 'white';
    this.nightBackground = s.nightBackground ?? 'black';
    this.simpleDayClockColor = s.simpleDayClockColor ?? s.dayClockColor ?? 'black';
    this.simpleNightClockColor = s.simpleNightClockColor ?? s.nightClockColor ?? 'amber';
    this.simpleDayBackground = s.simpleDayBackground ?? s.dayBackground ?? 'white';
    this.simpleNightBackground = s.simpleNightBackground ?? s.nightBackground ?? 'black';
    this.colorRotation = s.colorRotation ?? 'off';
    this.savedCityId = s.cityId ?? OTHER_CITY_ID;
    this.applySavedLocation();
    this.citiesService
      .load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.locationTouched) this.applySavedLocation();
      });
  }

  private applySavedLocation(): void {
    const city =
      this.savedCityId !== OTHER_CITY_ID ? CITIES.find((c) => c.id === this.savedCityId) : null;
    if (city) {
      this.selectedCityId = city.id;
      this.locationState = city.state;
      this.lat = String(city.lat);
      this.lng = String(city.lng);
      this.timezone = city.timezone;
      this.closeLocationCityList();
      return;
    }
    this.selectedCityId = OTHER_CITY_ID;
    if (!this.locationState) {
      this.locationState = this.locationStates.includes('MI') ? 'MI' : this.locationStates[0] || '';
    }
    this.closeLocationCityList();
  }

  onLocationStateChange(): void {
    this.locationTouched = true;
    this.closeLocationCityList();
    const stillInState = citiesInState(CITIES, this.locationState).some(
      (city) => city.id === this.selectedCityId
    );
    if (!stillInState && this.selectedCityId !== OTHER_CITY_ID) {
      this.selectedCityId = OTHER_CITY_ID;
      this.timezone = this.deviceTimezone;
    }
  }

  openLocationCityList(): void {
    if (!this.locationState) return;
    this.locationCityOpen = true;
    this.locationCityQuery = '';
  }

  onLocationCityQuery(value: string): void {
    this.locationCityOpen = true;
    this.locationCityQuery = value;
  }

  selectLocationCity(cityId: string): void {
    this.selectedCityId = cityId;
    this.onCityChange();
    this.closeLocationCityList();
  }

  onLocationCityKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeLocationCityList();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = this.locationCities[0];
      if (this.locationCityQuery.trim() && first) {
        this.selectLocationCity(first.id);
      } else {
        this.closeLocationCityList();
      }
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.locationCityOpen) return;
    const box = this.locationCityBox?.nativeElement;
    if (!box) return;
    if (event.target instanceof Node && box.contains(event.target)) return;
    this.closeLocationCityList();
  }

  private closeLocationCityList(): void {
    this.locationCityOpen = false;
    this.locationCityQuery = '';
  }

  onCityChange(): void {
    this.locationTouched = true;
    if (this.selectedCityId === OTHER_CITY_ID) {
      this.timezone = this.deviceTimezone;
      return;
    }
    const city = CITIES.find((c) => c.id === this.selectedCityId);
    if (city) {
      this.lat = String(city.lat);
      this.lng = String(city.lng);
      this.timezone = city.timezone;
    }
  }

  useMyLocation(): void {
    this.locationTouched = true;
    this.geoStatus = 'loading';
    this.geolocation.getCurrentPosition().subscribe({
      next: (pos) => {
        this.selectedCityId = OTHER_CITY_ID;
        this.lat = String(Math.round(pos.lat * 10000) / 10000);
        this.lng = String(Math.round(pos.lng * 10000) / 10000);
        this.timezone = this.deviceTimezone;
        this.geoStatus = null;
      },
      error: (err: GeoError) => {
        this.geoStatus =
          err === 'permission_denied'
            ? 'Location permission denied.'
            : err === 'timeout'
              ? 'Location request timed out.'
              : err === 'unsupported'
                ? 'Geolocation is not supported.'
                : 'Could not get location.';
      },
    });
  }

  clockScalePercent(key: keyof ClockPanelScale): number {
    return Math.round(this.clockPanelScale[key] * 100);
  }

  get showFavoriteIqamahScale(): boolean {
    return this.favoriteMosqueSlugs.length > 1;
  }

  prayerScalePercent(key: keyof PrayerPanelScale): number {
    return Math.round((this.prayerPanelScale[key] ?? 1) * 100);
  }

  sleepScalePercent(key: keyof SleepModeScale): number {
    return Math.round(this.sleepModeScale[key] * 100);
  }

  onClockScaleInput(key: keyof ClockPanelScale, percent: number): void {
    const next = Math.min(this.scaleMax, Math.max(this.scaleMin, percent / 100));
    this.clockPanelScale = {
      ...this.clockPanelScale,
      [key]: Math.round(next * 100) / 100,
    };
    this.pushClockScalePreview();
  }

  onPrayerScaleInput(key: keyof PrayerPanelScale, percent: number): void {
    const next = Math.min(this.scaleMax, Math.max(this.scaleMin, percent / 100));
    this.prayerPanelScale = {
      ...this.prayerPanelScale,
      [key]: Math.round(next * 100) / 100,
    };
    this.pushPrayerScalePreview();
  }

  onSleepScaleInput(key: keyof SleepModeScale, percent: number): void {
    const next = Math.min(this.scaleMax, Math.max(this.scaleMin, percent / 100));
    this.sleepModeScale = {
      ...this.sleepModeScale,
      [key]: Math.round(next * 100) / 100,
    };
    this.pushSleepScalePreview();
  }

  onClockScaleTyped(key: keyof ClockPanelScale, raw: number | string | null): void {
    if (raw === '' || raw === null || raw === undefined) return;
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    this.onClockScaleInput(key, num);
  }

  onPrayerScaleTyped(key: keyof PrayerPanelScale, raw: number | string | null): void {
    if (raw === '' || raw === null || raw === undefined) return;
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    this.onPrayerScaleInput(key, num);
  }

  onSleepScaleTyped(key: keyof SleepModeScale, raw: number | string | null): void {
    if (raw === '' || raw === null || raw === undefined) return;
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    this.onSleepScaleInput(key, num);
  }

  resetClockPanelScale(): void {
    this.clockPanelScale = { ...DEFAULT_CLOCK_PANEL_SCALE };
    this.pushClockScalePreview();
  }

  resetPrayerPanelScale(): void {
    this.prayerPanelScale = { ...DEFAULT_PRAYER_PANEL_SCALE };
    this.prayerPanelShift = DEFAULT_PRAYER_PANEL_SHIFT;
    this.pushPrayerScalePreview();
    this.pushPrayerShiftPreview();
  }

  /**
   * Slider is Left → Right on the board.
   * Landscape: when the clock is on the left, dragging left widens the prayer grid.
   * Portrait: no side-by-side clock, so Left/Right maps straight to column balance.
   */
  get prayerShiftSlider(): number {
    // Portrait column math grows the time columns when --prayer-shift rises; invert
    // the slider so Left/Right matches what people expect from the landscape control.
    if (this.isPortraitBoard()) return -this.prayerPanelShift;
    return this.panelLeft ? -this.prayerPanelShift : this.prayerPanelShift;
  }

  onPrayerShiftSlider(raw: number | string): void {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    if (this.isPortraitBoard()) {
      this.prayerPanelShift = normalizePrayerPanelShift(-n);
    } else {
      const towardClock = this.panelLeft ? -n : n;
      this.prayerPanelShift = normalizePrayerPanelShift(towardClock);
    }
    this.pushPrayerShiftPreview();
  }

  /** Portrait (or auto + device portrait): shift adjusts prayer columns, not clock share. */
  private isPortraitBoard(): boolean {
    if (this.screenLayout === 'portrait') return true;
    if (this.screenLayout === 'landscape') return false;
    return typeof window !== 'undefined' && window.matchMedia('(orientation: portrait)').matches;
  }

  resetPrayerPanelShift(): void {
    this.prayerPanelShift = DEFAULT_PRAYER_PANEL_SHIFT;
    this.pushPrayerShiftPreview();
  }

  resetSleepModeScale(): void {
    this.sleepModeScale = { ...DEFAULT_SLEEP_MODE_SCALE };
    this.pushSleepScalePreview();
  }

  openClockSizingStudio(): void {
    this.sizingStudio = 'clock';
    this.syncPreviewFrames();
  }

  openPrayerSizingStudio(): void {
    this.sizingStudio = 'prayer';
    this.pushPrayerScalePreview();
  }

  openSleepSizingStudio(): void {
    this.sizingStudio = 'sleep';
    this.pushSleepScalePreview();
  }

  closeSizingStudio(): void {
    this.sizingStudio = null;
  }

  /** Push current settings into a preview iframe (same tab — storage events do not reach it). */
  onPreviewFrameLoad(event: Event): void {
    this.syncPreviewFrame(event.target as HTMLIFrameElement | null);
  }

  private syncPreviewFrames(): void {
    this.syncPreviewFrame(this.prayerPreviewFrame?.nativeElement ?? null);
    this.syncPreviewFrame(this.clockPreviewFrame?.nativeElement ?? null);
    this.syncPreviewFrame(this.sleepPreviewFrame?.nativeElement ?? null);
  }

  private syncPreviewFrame(iframe: HTMLIFrameElement | null): void {
    const settings = this.settingsService.getSettings();
    iframe?.contentWindow?.postMessage(
      {
        type: 'prayer-settings-sync',
        settings,
      },
      window.location.origin
    );
  }

  private pushClockScalePreview(): void {
    this.settingsService.previewClockPanelScale(this.clockPanelScale);
    this.syncPreviewFrames();
  }

  private pushPrayerScalePreview(): void {
    this.settingsService.previewPrayerPanelScale(this.prayerPanelScale);
    this.syncPreviewFrames();
  }

  private pushPrayerShiftPreview(): void {
    this.settingsService.previewPrayerPanelShift(this.prayerPanelShift);
    this.syncPreviewFrames();
  }

  private pushSleepScalePreview(): void {
    this.settingsService.previewSleepModeScale(this.sleepModeScale);
    this.syncPreviewFrames();
  }

  reloadDisplay(): void {
    window.location.assign('/');
  }

  /** Offline Pi kiosk: leave Chromium so the desktop Wi-Fi menu is reachable. */
  exitToDesktop(): void {
    fetch('/__stop-kiosk')
      .catch(() => undefined)
      .finally(() => {
        // Give the stop script a moment; window may close when Chromium exits.
      });
  }

  save(): void {
    let coords: PrayerSettings['coords'];
    let timezone = this.timezone;
    let cityId: string | undefined;
    if (this.selectedCityId !== OTHER_CITY_ID) {
      const city = CITIES.find((c) => c.id === this.selectedCityId);
      if (city) {
        coords = { lat: city.lat, lng: city.lng };
        timezone = city.timezone;
        cityId = city.id;
      } else {
        coords = this.parseCoords();
        cityId = undefined;
      }
    } else {
      coords = this.parseCoords();
      cityId = undefined;
    }
    const next: PrayerSettings = {
      coords,
      method: this.method,
      asr: this.asr,
      mosqueIqamahSource: this.favoriteMosqueSlugs[0] ?? 'off',
      favoriteMosqueSlugs: [...this.favoriteMosqueSlugs],
      mosqueIqamahState: this.mosqueIqamahState || undefined,
      mosqueIqamahCity: this.mosqueIqamahCity || undefined,
      fajrAngle: this.fajrAngle,
      ishaAngle: this.ishaAngle,
      timezone,
      panelLeft: this.panelLeft,
      prayerPanelShift: normalizePrayerPanelShift(this.prayerPanelShift),
      nightMode: this.nightMode,
      sleepMode: this.sleepMode,
      prayerBanAlert: this.prayerBanAlert,
      weatherEffects: this.weatherEffects,
      screenLayout: this.screenLayout,
      displayLanguage: this.displayLanguage,
      clockPanelScale: { ...this.clockPanelScale },
      sleepModeScale: { ...this.sleepModeScale },
      prayerPanelScale: { ...this.prayerPanelScale },
      dayClockColor: this.dayClockColor,
      nightClockColor: this.nightClockColor,
      dayBackground: this.dayBackground,
      nightBackground: this.nightBackground,
      simpleDayClockColor: this.simpleDayClockColor,
      simpleNightClockColor: this.simpleNightClockColor,
      simpleDayBackground: this.simpleDayBackground,
      simpleNightBackground: this.simpleNightBackground,
      colorRotation: this.colorRotation,
      cityId,
    };
    this.settingsService.saveSettings(next);
    window.location.assign('/');
  }

  onMosqueStateChange(): void {
    const cities = this.mosqueIqamahCities;
    if (!cities.includes(this.mosqueIqamahCity)) {
      this.mosqueIqamahCity = cities.length === 1 ? cities[0] : '';
    }
    this.rebuildMosqueOptions();
  }

  onMosqueCityChange(): void {
    this.rebuildMosqueOptions();
  }

  onMosqueSelect(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const slug = select.value;
    select.value = '';
    if (!slug) return;
    this.toggleFavoriteMosque(slug);
  }

  isFavoriteMosque(slug: string): boolean {
    return this.favoriteMosqueSlugs.includes(slug);
  }

  toggleFavoriteMosque(slug: string): void {
    if (this.isFavoriteMosque(slug)) {
      this.favoriteMosqueSlugs = this.favoriteMosqueSlugs.filter((item) => item !== slug);
      return;
    }
    if (this.favoriteMosqueSlugs.length >= FAVORITE_MOSQUE_LIMIT) return;
    this.favoriteMosqueSlugs = [...this.favoriteMosqueSlugs, slug];
  }

  favoriteMosqueName(slug: string): string {
    return this.mosqueCatalog.find((mosque) => mosque.slug === slug)?.name ?? slug;
  }

  private loadMosqueOptions(): void {
    this.mosqueIqamahService.listMosques().subscribe((mosques) => {
      this.mosqueCatalog = mosques;
      const selected = mosques.find((mosque) => mosque.slug === this.favoriteMosqueSlugs[0]);
      if (selected?.state) this.mosqueIqamahState = selected.state;
      if (selected) this.mosqueIqamahCity = selected.city?.trim() || 'Other';
      if (!this.mosqueIqamahState) {
        const states = this.mosqueIqamahStates;
        this.mosqueIqamahState = states.includes('MI') ? 'MI' : states[0] || '';
      }
      if (this.mosqueIqamahState && !this.mosqueIqamahCities.includes(this.mosqueIqamahCity)) {
        this.mosqueIqamahCity = this.mosqueIqamahCities.length === 1 ? this.mosqueIqamahCities[0] : '';
      }
      this.rebuildMosqueOptions();
    });
  }

  private rebuildMosqueOptions(): void {
    const cityMosques = mosquesInCity(this.mosqueCatalog, this.mosqueIqamahState, this.mosqueIqamahCity);
    this.mosqueIqamahOptions = cityMosques.map((mosque) => ({
      value: mosque.slug,
      label: this.mosqueIqamahService.mosqueCityOptionLabel(mosque),
    }));
  }

  private parseCoords(): PrayerSettings['coords'] {
    const lat = Number(this.lat);
    const lng = Number(this.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90) return null;
    if (lng < -180 || lng > 180) return null;
    return { lat, lng };
  }
}
