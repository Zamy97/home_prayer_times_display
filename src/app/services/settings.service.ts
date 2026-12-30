import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { DisplayLanguage, isDisplayLanguage } from '../data/display-labels';
import { PrayTimeMethod } from '../lib/praytime';
import {
  MosqueIqamahSource,
  isMosqueIqamahSource,
  isMosquePlaceFilter,
  normalizeFavoriteMosqueSlugs,
} from './mosque-iqamah.service';

export type { MosqueIqamahSource, DisplayLanguage };

export type AsrMethod = 'Standard' | 'Hanafi';

/**
 * Fajr twilight angle override.
 * - 'method' : use the selected calculation method's Fajr angle
 * - number   : override (e.g. 18 for Athan+-style Fajr 18°)
 */
export type FajrAngleOption = 'method' | 15 | 18;

/**
 * Isha twilight angle override.
 * - 'method' : use the selected calculation method's Isha angle
 * - number   : override (e.g. 15 for Athan+-style Isha 15°)
 */
export type IshaAngleOption = 'method' | 15 | 17 | 18;

function isFajrAngleOption(value: unknown): value is FajrAngleOption {
  return value === 'method' || value === 15 || value === 18;
}

function isIshaAngleOption(value: unknown): value is IshaAngleOption {
  return value === 'method' || value === 15 || value === 17 || value === 18;
}

/**
 * Night mode display preference:
 * - 'off'  : always use the normal (light) layout
 * - 'on'   : always use the dark night layout
 * - 'auto' : dark night layout automatically between sunset and sunrise
 */
export type NightMode = 'off' | 'on' | 'auto';

/**
 * Screen layout preference:
 * - 'auto'      : portrait stack when the device is vertical, wall layout when horizontal
 * - 'landscape' : always wall layout (clock beside prayer grid)
 * - 'portrait'  : always stacked layout (clock on top)
 */
export type ScreenLayout = 'auto' | 'landscape' | 'portrait';

function isScreenLayout(value: unknown): value is ScreenLayout {
  return value === 'auto' || value === 'landscape' || value === 'portrait';
}

/** User-controlled size multipliers for the clock panel (1 = default). */
export type ClockPanelScale = {
  date: number;
  temp: number;
  /** Main clock when the hour is 1–9. */
  clock: number;
  /** Main clock when the hour is 10–12. */
  clockDouble: number;
  countdown: number;
  sun: number;
};

export const CLOCK_PANEL_SCALE_MIN = 0.6;
export const CLOCK_PANEL_SCALE_MAX = 2.5;
export const CLOCK_PANEL_SCALE_STEP = 0.02;

/** Shared min/max/step for clock and prayer panel sizing studios. */
export const PANEL_SCALE_MIN = CLOCK_PANEL_SCALE_MIN;
export const PANEL_SCALE_MAX = CLOCK_PANEL_SCALE_MAX;
export const PANEL_SCALE_STEP = CLOCK_PANEL_SCALE_STEP;

/**
 * Extra board width given to the prayer grid, in percentage points.
 * Positive slides the grid toward the clock so a mosque-iqamah column can fit.
 */
export const PRAYER_PANEL_SHIFT_MIN = -40;
export const PRAYER_PANEL_SHIFT_MAX = 40;
export const DEFAULT_PRAYER_PANEL_SHIFT = 0;

export function normalizePrayerPanelShift(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_PRAYER_PANEL_SHIFT;
  return Math.min(PRAYER_PANEL_SHIFT_MAX, Math.max(PRAYER_PANEL_SHIFT_MIN, Math.round(n)));
}

export const DEFAULT_CLOCK_PANEL_SCALE: ClockPanelScale = {
  date: 1,
  temp: 1,
  clock: 1,
  clockDouble: 1,
  countdown: 1,
  sun: 1,
};

/** Independent sizing for the sparse Sleep mode. */
export type SleepModeScale = {
  /** Sleep clock when the hour is 1–9. */
  clock: number;
  /** Sleep clock when the hour is 10–12. */
  clockDouble: number;
  /** Prayer / sunrise / sunset times on the fact cards. */
  facts: number;
  /** Labels on the fact cards (NEXT, SUNSET, FAJR, …). */
  labels: number;
};

export const DEFAULT_SLEEP_MODE_SCALE: SleepModeScale = {
  clock: 1,
  clockDouble: 1,
  facts: 1,
  labels: 1,
};

/** User-controlled size multipliers for the prayer grid. */
export type PrayerPanelScale = {
  names: number;
  times: number;
  labels: number;
  /** Next-iqamah times on favorite masjid cards (two or more favorites). */
  iqamahTimes: number;
};

export const DEFAULT_PRAYER_PANEL_SCALE: PrayerPanelScale = {
  names: 1,
  times: 1,
  labels: 1,
  iqamahTimes: 1,
};

/** One-time upgrade path for settings saved before per-element sizing sliders existed. */
const LEGACY_MONITOR_PRESETS: Record<
  string,
  { clock: ClockPanelScale; prayer: Omit<PrayerPanelScale, 'iqamahTimes'> }
> = {
  '14': {
    clock: { date: 0.74, temp: 0.78, clock: 1, clockDouble: 1, countdown: 0.74, sun: 0.74 },
    prayer: { names: 0.82, times: 0.82, labels: 0.82 },
  },
  '15': {
    clock: { date: 0.8, temp: 0.84, clock: 1, clockDouble: 1, countdown: 0.8, sun: 0.8 },
    prayer: { names: 0.86, times: 0.86, labels: 0.86 },
  },
  '16': {
    clock: { date: 0.84, temp: 0.87, clock: 1, clockDouble: 1, countdown: 0.84, sun: 0.84 },
    prayer: { names: 0.9, times: 0.9, labels: 0.9 },
  },
  '22': {
    clock: { date: 0.88, temp: 0.9, clock: 1, clockDouble: 1, countdown: 0.88, sun: 0.88 },
    prayer: { names: 0.92, times: 0.92, labels: 0.92 },
  },
  '23': {
    clock: { date: 0.94, temp: 0.95, clock: 1, clockDouble: 1, countdown: 0.94, sun: 0.94 },
    prayer: { names: 0.96, times: 0.96, labels: 0.96 },
  },
  '24': {
    clock: { date: 1, temp: 1, clock: 1, clockDouble: 1, countdown: 1, sun: 1 },
    prayer: { names: 1, times: 1, labels: 1 },
  },
  '27': {
    clock: { date: 1.08, temp: 0.96, clock: 1, clockDouble: 1, countdown: 1.1, sun: 1 },
    prayer: { names: 1.08, times: 1.08, labels: 1.08 },
  },
  '32': {
    clock: { date: 1.12, temp: 0.94, clock: 1, clockDouble: 1, countdown: 1.14, sun: 1 },
    prayer: { names: 1.12, times: 1.12, labels: 1.12 },
  },
};

function migrateLegacyMonitorPreset(monitorSize: unknown): {
  clock: ClockPanelScale;
  prayer: Omit<PrayerPanelScale, 'iqamahTimes'>;
} | null {
  if (typeof monitorSize !== 'string') return null;
  return LEGACY_MONITOR_PRESETS[monitorSize] ?? null;
}

function clampScale(value: number): number {
  return Math.round(Math.min(CLOCK_PANEL_SCALE_MAX, Math.max(CLOCK_PANEL_SCALE_MIN, value)) * 100) / 100;
}

function isClockPanelScale(value: unknown): value is ClockPanelScale {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o['date'] === 'number' &&
    typeof o['temp'] === 'number' &&
    typeof o['clock'] === 'number' &&
    typeof o['countdown'] === 'number' &&
    typeof o['sun'] === 'number'
  );
}

function normalizeClockPanelScale(scale: ClockPanelScale): ClockPanelScale {
  const clock = clampScale(scale.clock);
  return {
    date: clampScale(scale.date),
    temp: clampScale(scale.temp),
    clock,
    clockDouble: clampScale(scale.clockDouble ?? clock),
    countdown: clampScale(scale.countdown),
    sun: clampScale(scale.sun),
  };
}

function resolveClockPanelScale(parsed: {
  clockPanelScale?: unknown;
  monitorSize?: unknown;
}): ClockPanelScale {
  if (isClockPanelScale(parsed.clockPanelScale)) {
    return normalizeClockPanelScale(parsed.clockPanelScale);
  }
  const migrated = migrateLegacyMonitorPreset(parsed.monitorSize);
  if (migrated) {
    return normalizeClockPanelScale(migrated.clock);
  }
  return { ...DEFAULT_CLOCK_PANEL_SCALE };
}

function isSleepModeScale(value: unknown): value is SleepModeScale {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o['clock'] === 'number' &&
    typeof o['clockDouble'] === 'number' &&
    typeof o['facts'] === 'number'
  );
}

function normalizeSleepModeScale(scale: SleepModeScale | Record<string, unknown>): SleepModeScale {
  const labelsRaw = (scale as { labels?: unknown }).labels;
  return {
    clock: clampScale(Number((scale as SleepModeScale).clock)),
    clockDouble: clampScale(Number((scale as SleepModeScale).clockDouble)),
    facts: clampScale(Number((scale as SleepModeScale).facts)),
    labels: clampScale(typeof labelsRaw === 'number' ? labelsRaw : 1),
  };
}

function resolveSleepModeScale(parsed: { sleepModeScale?: unknown }): SleepModeScale {
  return isSleepModeScale(parsed.sleepModeScale)
    ? normalizeSleepModeScale(parsed.sleepModeScale)
    : { ...DEFAULT_SLEEP_MODE_SCALE };
}

function isPrayerPanelScale(value: unknown): value is PrayerPanelScale {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o['names'] === 'number' &&
    typeof o['times'] === 'number' &&
    typeof o['labels'] === 'number'
  );
}

function normalizePrayerPanelScale(
  scale: Omit<PrayerPanelScale, 'iqamahTimes'> & { iqamahTimes?: number }
): PrayerPanelScale {
  const times = clampScale(scale.times);
  return {
    names: clampScale(scale.names),
    times,
    labels: clampScale(scale.labels),
    // Older saves sized favorite iqamah times with the prayer-time slider.
    iqamahTimes: clampScale(typeof scale.iqamahTimes === 'number' ? scale.iqamahTimes : times),
  };
}

function resolvePrayerPanelScale(parsed: {
  prayerPanelScale?: unknown;
  monitorSize?: unknown;
}): PrayerPanelScale {
  if (isPrayerPanelScale(parsed.prayerPanelScale)) {
    return normalizePrayerPanelScale(parsed.prayerPanelScale);
  }
  const migrated = migrateLegacyMonitorPreset(parsed.monitorSize);
  if (migrated) {
    return normalizePrayerPanelScale(migrated.prayer);
  }
  return { ...DEFAULT_PRAYER_PANEL_SCALE };
}

/** Clock digit color on the light (day) layout */
export type DayClockColor =
  | 'black'
  | 'led-red'
  | 'navy'
  | 'charcoal'
  | 'slate'
  | 'brown'
  | 'green'
  | 'olive'
  | 'maroon'
  | 'burgundy'
  | 'blue'
  | 'indigo'
  | 'amber'
  | 'soft-gold'
  | 'copper'
  | 'orange'
  | 'coral'
  | 'rose'
  | 'pink'
  | 'hot-pink'
  | 'lilac'
  | 'purple'
  | 'mint'
  | 'teal'
  | 'sky-blue'
  | 'navy-blue';

/** Clock / accent color on the dark (night) layout */
export type NightClockColor =
  | 'amber'
  | 'red'
  | 'led-red'
  | 'crimson'
  | 'orange'
  | 'peach'
  | 'warm-white'
  | 'green'
  | 'emerald'
  | 'teal'
  | 'seafoam'
  | 'rose'
  | 'dim-white'
  | 'ice-blue'
  | 'sky-blue'
  | 'navy-blue'
  | 'pink'
  | 'hot-pink'
  | 'purple'
  | 'lilac'
  | 'lavender'
  | 'mint'
  | 'coral'
  | 'soft-gold'
  | 'lemon';

/** Light board / panel background (day + Always-simple daytime). */
export type DayBackground =
  | 'white'
  | 'black'
  | 'soft-white'
  | 'warm-cream'
  | 'cool-gray'
  | 'soft-blue'
  | 'soft-sage'
  | 'linen'
  | 'blush'
  | 'sand'
  | 'mist';

/** Dark board background (night + Sleep / Always after sunset). */
export type NightBackground =
  | 'black'
  | 'deep-navy'
  | 'charcoal'
  | 'warm-black'
  | 'deep-forest'
  | 'deep-plum'
  | 'deep-brown'
  | 'ink-blue'
  | 'graphite'
  | 'midnight';

export const DAY_CLOCK_COLOR_HEX: Record<DayClockColor, string> = {
  black: '#111111',
  'led-red': '#ff2a2a',
  navy: '#07233c',
  charcoal: '#3a3a3a',
  slate: '#334155',
  brown: '#5c3a21',
  green: '#1f4d2e',
  olive: '#4a5c28',
  maroon: '#6b1c2a',
  burgundy: '#7a1f3d',
  blue: '#1a3a6b',
  indigo: '#3730a3',
  amber: '#9a6018',
  'soft-gold': '#8a6518',
  copper: '#8a4b2a',
  orange: '#9a5018',
  coral: '#b04a38',
  rose: '#9a4058',
  pink: '#b03d80',
  'hot-pink': '#c41872',
  lilac: '#6848a8',
  purple: '#5a3d9a',
  mint: '#1a7560',
  teal: '#1a6565',
  'sky-blue': '#1565a0',
  'navy-blue': '#2a5298',
};

export const NIGHT_CLOCK_COLOR_HEX: Record<NightClockColor, string> = {
  amber: '#d68f47',
  red: '#b54a3c',
  'led-red': '#ff2a2a',
  crimson: '#e04560',
  orange: '#c46a2b',
  peach: '#e8a878',
  'warm-white': '#d4c4a8',
  green: '#4a8f5c',
  emerald: '#3ecf8e',
  teal: '#3d8a8a',
  seafoam: '#7ad4c0',
  rose: '#c47a8a',
  'dim-white': '#b8b8b8',
  'ice-blue': '#a8d4f0',
  'sky-blue': '#72cce8',
  'navy-blue': '#5a8fd4',
  pink: '#e8a0c4',
  'hot-pink': '#ff6eb8',
  purple: '#9b86d8',
  lilac: '#b8a0e8',
  lavender: '#c4b5fd',
  mint: '#6ecfb0',
  coral: '#e09078',
  'soft-gold': '#d4b870',
  lemon: '#e8d878',
};

export const DAY_BACKGROUND_HEX: Record<DayBackground, string> = {
  white: '#ffffff',
  black: '#000000',
  'soft-white': '#f6f6f3',
  'warm-cream': '#f3ebe0',
  'cool-gray': '#e8ecef',
  'soft-blue': '#e8eef6',
  'soft-sage': '#e6eee8',
  linen: '#efe8dc',
  blush: '#f3e8ea',
  sand: '#ebe4d6',
  mist: '#eef2f5',
};

export const NIGHT_BACKGROUND_HEX: Record<NightBackground, string> = {
  black: '#000000',
  'deep-navy': '#061525',
  charcoal: '#121212',
  'warm-black': '#0c0a08',
  'deep-forest': '#07140e',
  'deep-plum': '#120814',
  'deep-brown': '#140e0a',
  'ink-blue': '#081018',
  graphite: '#1a1c1e',
  midnight: '#020617',
};

const DAY_CLOCK_COLOR_VALUES = Object.keys(DAY_CLOCK_COLOR_HEX) as DayClockColor[];
const NIGHT_CLOCK_COLOR_VALUES = Object.keys(NIGHT_CLOCK_COLOR_HEX) as NightClockColor[];
const DAY_BACKGROUND_VALUES = Object.keys(DAY_BACKGROUND_HEX) as DayBackground[];
const NIGHT_BACKGROUND_VALUES = Object.keys(NIGHT_BACKGROUND_HEX) as NightBackground[];

function isDayClockColor(value: unknown): value is DayClockColor {
  return typeof value === 'string' && DAY_CLOCK_COLOR_VALUES.includes(value as DayClockColor);
}

function isNightClockColor(value: unknown): value is NightClockColor {
  return typeof value === 'string' && NIGHT_CLOCK_COLOR_VALUES.includes(value as NightClockColor);
}

function isDayBackground(value: unknown): value is DayBackground {
  return typeof value === 'string' && DAY_BACKGROUND_VALUES.includes(value as DayBackground);
}

function isNightBackground(value: unknown): value is NightBackground {
  return typeof value === 'string' && NIGHT_BACKGROUND_VALUES.includes(value as NightBackground);
}

/** When to cycle accent colors through the day/night palettes */
export type ColorRotation = 'off' | 'hourly';

function isColorRotation(value: unknown): value is ColorRotation {
  return value === 'off' || value === 'hourly';
}

/** Sparse layout: off, overnight Sleep only, or simple cards all day. */
export type SleepModeOption = 'off' | 'sleep' | 'always';

function isSleepModeOption(value: unknown): value is SleepModeOption {
  return value === 'off' || value === 'sleep' || value === 'always';
}

function resolveSleepModeOption(parsed: {
  sleepMode?: unknown;
  bedroomSimpleMode?: unknown;
}): SleepModeOption {
  if (isSleepModeOption(parsed.sleepMode)) return parsed.sleepMode;
  // Migrate older boolean / bedroomSimpleMode settings.
  if (parsed.sleepMode === true || parsed.bedroomSimpleMode === true) return 'sleep';
  return 'off';
}

export type PrayerSettings = {
  coords: { lat: number; lng: number } | null;
  method: PrayTimeMethod;
  asr: AsrMethod;
  /** Override Fajr angle; 'method' keeps the calculation method default. */
  fajrAngle: FajrAngleOption;
  /** Override Isha angle; 'method' keeps the calculation method default. */
  ishaAngle: IshaAngleOption;
  timezone: string; // IANA tz (e.g. America/Toronto)
  /** true = clock/date panel on left, false = on right */
  panelLeft: boolean;
  /**
   * Extra percentage of the board given to the prayer grid (taken from the clock).
   * 0 keeps the two-column split; positive makes room for mosque iqamah.
   */
  prayerPanelShift: number;
  /** When to switch to the dark night layout. Default off so existing kiosks stay light until chosen. */
  nightMode: NightMode;
  /**
   * Sparse simple layout:
   * - off: never
   * - sleep: 15 minutes after Isha until sunrise (Fajr / sunrise cards)
   * - always: big clock + next / following cards all day
   */
  sleepMode: SleepModeOption;
  /**
   * When true, replace the countdown + Jumu'ah area with a large
   * "do not pray" message during the three classical prohibited windows.
   */
  prayerBanAlert: boolean;
  /**
   * Soft rain / snow / clouds / sun overlays from current weather.
   * Kept subtle so board text stays readable.
   */
  weatherEffects: boolean;
  /** Independent typography multipliers for Sleep mode. */
  sleepModeScale: SleepModeScale;
  /** Wall vs stacked layout. Auto follows device orientation. */
  screenLayout: ScreenLayout;
  /**
   * Board label language for prayer names, sun labels, and dates.
   * Clock / countdown digits stay Western Arabic numerals.
   */
  displayLanguage: DisplayLanguage;
  /** Clock-panel typography multipliers (date, weather, clock, countdown, sunrise/sunset). */
  clockPanelScale: ClockPanelScale;
  /** Prayer-grid typography multipliers (names, times, column labels). */
  prayerPanelScale: PrayerPanelScale;
  /** Full-board clock digit color in the light (day) layout. */
  dayClockColor: DayClockColor;
  /** Full-board clock / accent when Night mode is on. */
  nightClockColor: NightClockColor;
  /** Full-board background in daytime. */
  dayBackground: DayBackground;
  /** Full-board background when Night mode is on. */
  nightBackground: NightBackground;
  /** Simple / Sleep / Always-simple clock color while the sun is up. */
  simpleDayClockColor: DayClockColor;
  /** Simple / Sleep / Always-simple clock color after sunset / overnight. */
  simpleNightClockColor: NightClockColor;
  /** Simple / Sleep board background while the sun is up. */
  simpleDayBackground: DayBackground;
  /** Simple / Sleep board background after sunset / overnight. */
  simpleNightBackground: NightBackground;
  /** Cycle accent colors every hour (day palette by day, night palette at night). */
  colorRotation: ColorRotation;
  /**
   * Overlay a mosque's posted iqamah under each calculated start time.
   * Home adhan stays from PrayTime; 'off' hides the second line.
   * Kept so older saves still load; favorites are the display source now.
   */
  mosqueIqamahSource: MosqueIqamahSource;
  /** Favorite masjid slugs shown as next-iqamah cards. Stored on this device. */
  favoriteMosqueSlugs: string[];
  /** Last mosque-iqamah state filter (settings picker only). */
  mosqueIqamahState?: string;
  /** Last mosque-iqamah city filter (settings picker only). */
  mosqueIqamahCity?: string;
  /** id from cities list, or empty string when using "Other" / manual coords */
  cityId?: string;
};

const DEFAULT_SETTINGS: PrayerSettings = {
  // Default location (ZIP 48015) so the app works out-of-the-box on kiosk devices.
  coords: { lat: 42.4788, lng: -83.0248 },
  method: 'ISNA',
  asr: 'Hanafi',
  fajrAngle: 'method',
  ishaAngle: 'method',
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  panelLeft: true,
  prayerPanelShift: DEFAULT_PRAYER_PANEL_SHIFT,
  nightMode: 'off',
  sleepMode: 'off',
  prayerBanAlert: true,
  weatherEffects: false,
  sleepModeScale: { ...DEFAULT_SLEEP_MODE_SCALE },
  screenLayout: 'auto',
  displayLanguage: 'en',
  clockPanelScale: { ...DEFAULT_CLOCK_PANEL_SCALE },
  prayerPanelScale: { ...DEFAULT_PRAYER_PANEL_SCALE },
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

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly storageKey = 'prayerSettings';
  private readonly previewChannel: BroadcastChannel | null =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('prayer-display-settings') : null;

  private readonly subject = new BehaviorSubject<PrayerSettings>(this.load());
  readonly settings$ = this.subject.asObservable();

  /** Today's sunrise/sunset instants, used by automatic night mode. */
  private sunriseAtMs: number | null = null;
  private sunsetAtMs: number | null = null;
  /** Today's Isha instant — used by optional Sleep mode. */
  private ishaAtMs: number | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      // Same-tab iframes (settings preview) — storage events do not fire in the document that wrote.
      this.previewChannel?.addEventListener('message', (event: MessageEvent<PrayerSettings>) => {
        if (event.data) {
          this.subject.next(this.parseStoredSettings(event.data));
        }
      });

      window.addEventListener('message', (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        if (event.data?.type !== 'prayer-settings-sync' || !event.data.settings) return;
        this.subject.next(this.parseStoredSettings(event.data.settings as Partial<PrayerSettings>));
      });

      // Other tabs / windows
      window.addEventListener('storage', (event) => {
        if (event.key !== this.storageKey || !event.newValue) return;
        try {
          this.subject.next(this.parseStoredSettings(JSON.parse(event.newValue)));
        } catch {
          // ignore malformed storage payloads
        }
      });
    }
  }

  getSettings(): PrayerSettings {
    return this.subject.value;
  }

  saveSettings(next: PrayerSettings): void {
    this.subject.next(next);
    this.persist(next);
    try {
      this.previewChannel?.postMessage(next);
    } catch {
      // ignore BroadcastChannel failures
    }
  }

  /** Live preview for clock-panel sliders — persists immediately so the preview iframe can follow. */
  previewClockPanelScale(scale: ClockPanelScale): void {
    const next = {
      ...this.getSettings(),
      clockPanelScale: normalizeClockPanelScale(scale),
    };
    this.saveSettings(next);
  }

  /** Live preview for the independent Sleep mode sizing studio. */
  previewSleepModeScale(scale: SleepModeScale): void {
    const next = {
      ...this.getSettings(),
      sleepModeScale: normalizeSleepModeScale(scale),
    };
    this.saveSettings(next);
  }

  /** Live preview for prayer-grid sliders — persists immediately so the preview iframe can follow. */
  previewPrayerPanelScale(scale: PrayerPanelScale): void {
    const next = {
      ...this.getSettings(),
      prayerPanelScale: normalizePrayerPanelScale(scale),
    };
    this.saveSettings(next);
  }

  /** Live preview for sliding the prayer grid left/right. */
  previewPrayerPanelShift(shift: number): void {
    const next = {
      ...this.getSettings(),
      prayerPanelShift: normalizePrayerPanelShift(shift),
    };
    this.saveSettings(next);
  }

  private persist(next: PrayerSettings): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(next));
    } catch {
      // ignore storage failures (private mode / full storage)
    }
  }

  setSunTimes(sunriseAtMs: number | null, sunsetAtMs: number | null): void {
    this.sunriseAtMs = sunriseAtMs;
    this.sunsetAtMs = sunsetAtMs;
  }

  setSleepIshaAtMs(ishaAtMs: number | null): void {
    this.ishaAtMs = ishaAtMs;
  }

  /**
   * Sparse simple layout is showing:
   * - always: all day
   * - sleep: only 15 minutes after Isha until sunrise
   */
  isSleepModeActive(now = new Date()): boolean {
    const mode = this.getSettings().sleepMode;
    if (mode === 'off') return false;
    if (mode === 'always') return true;
    return this.isOvernightSleepWindow(now);
  }

  /** Classic overnight Sleep window only (Isha+15 → sunrise). */
  isOvernightSleepWindow(now = new Date()): boolean {
    const t = now.getTime();
    if (this.sunriseAtMs != null && t < this.sunriseAtMs) return true;
    const fifteenMinutesAfterIsha =
      this.ishaAtMs == null ? null : this.ishaAtMs + 15 * 60 * 1000;
    return fifteenMinutesAfterIsha != null && t >= fifteenMinutesAfterIsha;
  }

  /** True when today's sunrise and sunset have been applied. */
  hasTodaySunTimes(now = new Date()): boolean {
    return (
      this.sunriseAtMs != null &&
      this.sunsetAtMs != null &&
      new Date(this.sunriseAtMs).toDateString() === now.toDateString()
    );
  }

  /**
   * True between today's sunrise and sunset (inclusive of daytime).
   * Used by Always-simple layout so daytime stays light until sunset.
   */
  isDaytimeBySun(now = new Date()): boolean {
    const nowMs = now.getTime();
    if (this.hasTodaySunTimes(now) && this.sunriseAtMs != null && this.sunsetAtMs != null) {
      return nowMs >= this.sunriseAtMs && nowMs < this.sunsetAtMs;
    }
    const hour = now.getHours();
    return hour >= 6 && hour < 18;
  }

  /** Dark theme for home or settings — night mode and/or Sleep mode. */
  isNightLayoutActive(now = new Date()): boolean {
    return this.isNightActive(now) || this.isSleepModeActive(now);
  }

  /**
   * Whether the dark night layout should be showing right now, based on the
   * saved setting (off / always on / automatic sunset→sunrise).
   */
  isNightActive(now = new Date()): boolean {
    const mode = this.getSettings().nightMode ?? 'off';
    if (mode === 'on') return true;
    if (mode !== 'auto') return false;

    const nowMs = now.getTime();
    if (this.hasTodaySunTimes(now) && this.sunriseAtMs != null && this.sunsetAtMs != null) {
      return nowMs < this.sunriseAtMs || nowMs >= this.sunsetAtMs;
    }

    // Times not ready yet: 8pm–6am local is a safe bedroom-hours fallback.
    const hour = now.getHours();
    return hour >= 20 || hour < 6;
  }

  /** Hex board background. `simple` uses Simple/Sleep palette; otherwise full board. */
  boardBackgroundHex(dark: boolean, simple = false): string {
    const s = this.getSettings();
    if (simple) {
      if (dark) {
        return NIGHT_BACKGROUND_HEX[s.simpleNightBackground] ?? NIGHT_BACKGROUND_HEX.black;
      }
      return DAY_BACKGROUND_HEX[s.simpleDayBackground] ?? DAY_BACKGROUND_HEX.white;
    }
    if (dark) {
      return NIGHT_BACKGROUND_HEX[s.nightBackground] ?? NIGHT_BACKGROUND_HEX.black;
    }
    return DAY_BACKGROUND_HEX[s.dayBackground] ?? DAY_BACKGROUND_HEX.white;
  }

  /**
   * Hex color for the clock.
   * `simple` uses Simple/Sleep day/night colors; otherwise the full-board colors.
   */
  clockColorHex(
    night = this.isNightActive(),
    hour = new Date().getHours(),
    simple = false
  ): string {
    const s = this.getSettings();
    const dayKey = simple ? s.simpleDayClockColor : s.dayClockColor;
    const nightKey = simple ? s.simpleNightClockColor : s.nightClockColor;
    if (s.colorRotation === 'hourly') {
      const key = this.rotatedClockColorKey(night, hour, simple);
      if (night) {
        return NIGHT_CLOCK_COLOR_HEX[key as NightClockColor] ?? NIGHT_CLOCK_COLOR_HEX.amber;
      }
      return DAY_CLOCK_COLOR_HEX[key as DayClockColor] ?? DAY_CLOCK_COLOR_HEX.black;
    }
    if (night) {
      return NIGHT_CLOCK_COLOR_HEX[nightKey] ?? NIGHT_CLOCK_COLOR_HEX.amber;
    }
    return DAY_CLOCK_COLOR_HEX[dayKey] ?? DAY_CLOCK_COLOR_HEX.black;
  }

  /**
   * Time color on dark navy cells. Night uses the night accent; day uses a
   * light mix so dark colors stay readable (white when the day color is black).
   */
  clockOnDarkHex(
    night = this.isNightActive(),
    hour = new Date().getHours(),
    simple = false
  ): string {
    if (night) return this.clockColorHex(true, hour, simple);
    const key = this.activeDayColorKey(hour, simple);
    if (key === 'black') return '#ffffff';
    return `color-mix(in srgb, ${this.clockColorHex(false, hour, simple)} 42%, #fff)`;
  }

  /** Day palette key currently in effect (respects hourly rotation when enabled). */
  private activeDayColorKey(hour: number, simple = false): DayClockColor {
    const s = this.getSettings();
    if (s.colorRotation === 'hourly') {
      return this.rotatedClockColorKey(false, hour, simple) as DayClockColor;
    }
    return (simple ? s.simpleDayClockColor : s.dayClockColor) ?? 'black';
  }

  private rotatedClockColorKey(
    night: boolean,
    hour: number,
    simple = false
  ): DayClockColor | NightClockColor {
    const s = this.getSettings();
    const keys = night ? NIGHT_CLOCK_COLOR_VALUES : DAY_CLOCK_COLOR_VALUES;
    const baseKey = night
      ? simple
        ? s.simpleNightClockColor
        : s.nightClockColor
      : simple
        ? s.simpleDayClockColor
        : s.dayClockColor;
    const baseIndex = keys.indexOf(baseKey as DayClockColor & NightClockColor);
    const normalizedHour = ((hour % 24) + 24) % 24;
    const index = baseIndex >= 0 ? (baseIndex + normalizedHour) % keys.length : normalizedHour % keys.length;
    return keys[index];
  }

  private load(): PrayerSettings {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return DEFAULT_SETTINGS;
      const parsed = JSON.parse(raw) as Partial<PrayerSettings> & { monitorSize?: unknown };
      const settings = this.parseStoredSettings(parsed);
      if ('monitorSize' in parsed) {
        // Upgrade old monitor-size preset to slider values and drop the obsolete key.
        this.persist(settings);
      }
      return settings;
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  private parseStoredSettings(
    parsed: Partial<PrayerSettings> & {
      monitorSize?: unknown;
      /** Legacy name used briefly before the feature was renamed Sleep mode. */
      bedroomSimpleMode?: unknown;
    }
  ): PrayerSettings {
    return {
      coords: parsed.coords ?? DEFAULT_SETTINGS.coords,
      method: (parsed.method as PrayTimeMethod) ?? DEFAULT_SETTINGS.method,
      asr: (parsed.asr as AsrMethod) ?? DEFAULT_SETTINGS.asr,
      fajrAngle: isFajrAngleOption(parsed.fajrAngle) ? parsed.fajrAngle : DEFAULT_SETTINGS.fajrAngle,
      ishaAngle: isIshaAngleOption(parsed.ishaAngle) ? parsed.ishaAngle : DEFAULT_SETTINGS.ishaAngle,
      timezone: parsed.timezone ?? DEFAULT_SETTINGS.timezone,
      panelLeft: parsed.panelLeft ?? DEFAULT_SETTINGS.panelLeft,
      prayerPanelShift: normalizePrayerPanelShift(parsed.prayerPanelShift),
      nightMode:
        parsed.nightMode === 'off' || parsed.nightMode === 'on' || parsed.nightMode === 'auto'
          ? parsed.nightMode
          : DEFAULT_SETTINGS.nightMode,
      sleepMode: resolveSleepModeOption(parsed),
      // Default on for existing installs that never had this key.
      prayerBanAlert: parsed.prayerBanAlert !== false,
      weatherEffects: parsed.weatherEffects === true,
      sleepModeScale: resolveSleepModeScale(parsed),
      screenLayout: isScreenLayout(parsed.screenLayout)
        ? parsed.screenLayout
        : DEFAULT_SETTINGS.screenLayout,
      displayLanguage: isDisplayLanguage(parsed.displayLanguage)
        ? parsed.displayLanguage
        : DEFAULT_SETTINGS.displayLanguage,
      clockPanelScale: resolveClockPanelScale(parsed),
      prayerPanelScale: resolvePrayerPanelScale(parsed),
      dayClockColor: isDayClockColor(parsed.dayClockColor)
        ? parsed.dayClockColor
        : DEFAULT_SETTINGS.dayClockColor,
      nightClockColor: isNightClockColor(parsed.nightClockColor)
        ? parsed.nightClockColor
        : DEFAULT_SETTINGS.nightClockColor,
      dayBackground: isDayBackground(parsed.dayBackground)
        ? parsed.dayBackground
        : DEFAULT_SETTINGS.dayBackground,
      nightBackground: isNightBackground(parsed.nightBackground)
        ? parsed.nightBackground
        : DEFAULT_SETTINGS.nightBackground,
      // New Simple/Sleep palettes: fall back to the matching full-board choice.
      simpleDayClockColor: isDayClockColor(parsed.simpleDayClockColor)
        ? parsed.simpleDayClockColor
        : isDayClockColor(parsed.dayClockColor)
          ? parsed.dayClockColor
          : DEFAULT_SETTINGS.simpleDayClockColor,
      simpleNightClockColor: isNightClockColor(parsed.simpleNightClockColor)
        ? parsed.simpleNightClockColor
        : isNightClockColor(parsed.nightClockColor)
          ? parsed.nightClockColor
          : DEFAULT_SETTINGS.simpleNightClockColor,
      simpleDayBackground: isDayBackground(parsed.simpleDayBackground)
        ? parsed.simpleDayBackground
        : isDayBackground(parsed.dayBackground)
          ? parsed.dayBackground
          : DEFAULT_SETTINGS.simpleDayBackground,
      simpleNightBackground: isNightBackground(parsed.simpleNightBackground)
        ? parsed.simpleNightBackground
        : isNightBackground(parsed.nightBackground)
          ? parsed.nightBackground
          : DEFAULT_SETTINGS.simpleNightBackground,
      colorRotation: isColorRotation(parsed.colorRotation)
        ? parsed.colorRotation
        : DEFAULT_SETTINGS.colorRotation,
      mosqueIqamahSource: isMosqueIqamahSource(parsed.mosqueIqamahSource)
        ? parsed.mosqueIqamahSource
        : DEFAULT_SETTINGS.mosqueIqamahSource,
      favoriteMosqueSlugs: normalizeFavoriteMosqueSlugs(
        parsed.favoriteMosqueSlugs,
        isMosqueIqamahSource(parsed.mosqueIqamahSource)
          ? parsed.mosqueIqamahSource
          : DEFAULT_SETTINGS.mosqueIqamahSource
      ),
      mosqueIqamahState: isMosquePlaceFilter(parsed.mosqueIqamahState)
        ? parsed.mosqueIqamahState.trim()
        : undefined,
      mosqueIqamahCity: isMosquePlaceFilter(parsed.mosqueIqamahCity)
        ? parsed.mosqueIqamahCity.trim()
        : undefined,
      cityId: typeof parsed.cityId === 'string' ? parsed.cityId : undefined,
    };
  }
}
