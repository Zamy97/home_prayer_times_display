import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, combineLatest, of, timer } from 'rxjs';
import { catchError, map, retry, startWith, switchMap, tap } from 'rxjs/operators';

/** 'off' hides the column; any other value is a mosque slug from the API. */
export type MosqueIqamahSource = 'off' | string;

export type MosqueOption = {
  slug: string;
  name: string;
  city?: string;
  state?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
};

export const FAVORITE_MOSQUE_LIMIT = 5;

export type NextMosqueIqamah = {
  key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  time: string;
  ampm: string;
  atMs: number;
};

export type MosqueIqamahTimes = {
  slug: string;
  name: string;
  date: string;
  fajr?: string;
  dhuhr?: string;
  asr?: string;
  maghrib?: string;
  isha?: string;
};

type TimePair = { adhan?: string | null; iqamah?: string | null };

type MosqueTimesResponse = {
  mosque?: { slug?: string; name?: string };
  today?: {
    date?: string;
    fajr?: TimePair;
    dhuhr?: TimePair;
    asr?: TimePair;
    maghrib?: TimePair;
    isha?: TimePair;
  };
};

const TIMES_CACHE_KEY = 'mosqueIqamah.v4';
const TIMES_CACHE_KEY_V1 = 'mosqueIqamah.v1';
const TIMES_CACHE_KEY_V2 = 'mosqueIqamah.v2';
const TIMES_CACHE_KEY_V3 = 'mosqueIqamah.v3';
const LIST_CACHE_KEY = 'mosqueList.v4';
const LIST_CACHE_KEY_V3 = 'mosqueList.v3';
const FALLBACK_MOSQUES: MosqueOption[] = [
  { slug: 'iona', name: 'IONA Masjid', city: 'Warren', state: 'MI', address: '28630 Ryan Rd' },
  { slug: 'furqaan', name: 'Masjid Al-Furqaan', city: 'Warren', state: 'MI', address: '27643 Schoenherr Rd' },
  { slug: 'darul-uloom', name: 'Darul Uloom Michigan', city: 'Warren', state: 'MI', address: '2446 12 Mile Rd' },
  { slug: 'mii', name: 'Michigan Islamic Institute', city: 'Warren', state: 'MI', address: '28111 Imperial Dr' },
  { slug: 'taqwa', name: 'Masjid Al-Taqwa', city: 'Warren', state: 'MI', address: '27130 Campbell Rd' },
  { slug: 'fath', name: 'Masjid Al Fath', city: 'Warren', state: 'MI', address: '24703 Ryan Rd' },
  { slug: 'mcm', name: 'MCM Masjid', city: 'Sterling Heights', state: 'MI', address: '38810 Ryan Rd' },
  { slug: 'amda', name: 'AMDA', city: 'Sterling Heights', state: 'MI', address: '44760 Ryan Rd' },
];
/** Posted Furqaan Maghrib iqamah is “10 minutes after sunset”, not a clock time.
 *  AthanPlus monthly sheets print Sunset; iqamah is sunset + 5. */
const MAGHRIB_IQAMAH_AFTER_SUNSET_MIN: Record<string, number> = {
  furqaan: 10,
  'darul-uloom': 5,
  mii: 5,
  taqwa: 5,
  fath: 5,
  mcm: 5,
  amda: 5,
  uthman: 5,
  iagd: 5,
  flint: 5,
  kalamazoo: 5,
  'taqwa-aa': 5,
  lansing: 5,
  icl: 5,
  'wali-mahmoud': 5,
  mca: 5,
  'mas-tarbiyah': 5,
  canton: 5,
  'grand-blanc': 5,
  'mcm-ica': 5,
  ibrahim: 5,
  mcws: 5,
  'al-salaam': 5,
  rayyan: 5,
  'jamiah-troy': 5,
  mmi: 5,
  'gr-masjid': 5,
  shelby: 5,
  coldwater: 5,
  albanian: 5,
  'al-falah': 10,
  saginaw: 5,
  ucc: 10,
  baic: 5,
  'as-salaam': 10,
  mccd: 10,
  'sunnah-gr': 15,
  'alnoor-melvindale': 10,
  tcic: 5,
};
/** Render free-tier cold start is often 30–50s; keep today’s cached times, never yesterday. */
const FETCH_RETRY_COUNT = 4;

type StoredDays = {
  slug: string;
  days: Record<string, MosqueIqamahTimes>;
};

type StoredDaysBySlug = {
  bySlug: Record<string, Record<string, MosqueIqamahTimes>>;
};

const IQAMAH_ORDER: Array<NextMosqueIqamah['key']> = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export function isMosqueSlug(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value);
}

export function isMosqueIqamahSource(value: unknown): value is MosqueIqamahSource {
  return value === 'off' || isMosqueSlug(value);
}

export function isMosquePlaceFilter(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 80;
}

export function normalizeFavoriteMosqueSlugs(
  value: unknown,
  fallbackSource?: MosqueIqamahSource
): string[] {
  const raw = Array.isArray(value) ? value : [];
  const slugs: string[] = [];
  for (const item of raw) {
    if (!isMosqueSlug(item) || slugs.includes(item)) continue;
    slugs.push(item);
    if (slugs.length >= FAVORITE_MOSQUE_LIMIT) break;
  }
  if (!slugs.length && fallbackSource && fallbackSource !== 'off' && isMosqueSlug(fallbackSource)) {
    slugs.push(fallbackSource);
  }
  return slugs;
}

export function milesBetween(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatMiles(miles: number): string {
  if (!Number.isFinite(miles) || miles < 0) return '';
  if (miles < 10) return `${miles.toFixed(1)} mi`;
  return `${Math.round(miles)} mi`;
}

export function formatIqamahCountdown(diffMs: number): string {
  if (diffMs <= 0) return 'now';
  const totalMin = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMin / 60);
  const minutes = totalMin % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (totalMin > 0) return `${totalMin} min`;
  return `${Math.max(1, Math.ceil(diffMs / 1000))}s`;
}

export function mosqueStateOptions(mosques: MosqueOption[]): string[] {
  return uniqueSorted(mosques.map((mosque) => mosque.state?.trim()).filter(isPresent));
}

export function mosqueCityOptions(mosques: MosqueOption[], state: string): string[] {
  return uniqueSorted(
    mosques
      .filter((mosque) => samePlace(mosque.state, state))
      .map((mosque) => mosque.city?.trim() || 'Other')
  );
}

export function mosquesInCity(mosques: MosqueOption[], state: string, city: string): MosqueOption[] {
  if (!state.trim() || !city.trim()) return [];
  return mosques.filter(
    (mosque) => samePlace(mosque.state, state) && samePlace(mosque.city?.trim() || 'Other', city)
  );
}

function isPresent(value: string | undefined): value is string {
  return !!value;
}

function samePlace(left: string | undefined, right: string): boolean {
  return (left ?? '').trim().toLowerCase() === right.trim().toLowerCase();
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

@Injectable({ providedIn: 'root' })
export class MosqueIqamahService {
  private readonly http = inject(HttpClient);

  listMosques(): Observable<MosqueOption[]> {
    const cached = this.mergeKnownMosques(this.readListCache());
    const remote$ = this.http.get<MosqueOption[]>('/api/mosques').pipe(
      map((rows) => this.mergeKnownMosques(this.normalizeList(rows))),
      tap((list) => {
        if (list.length) this.writeListCache(list);
      }),
      catchError(() => of(cached))
    );
    return remote$.pipe(startWith(cached));
  }

  loadFavorites(
    slugs: string[],
    date = this.todayKey()
  ): Observable<Array<MosqueIqamahTimes | null>> {
    const wanted = normalizeFavoriteMosqueSlugs(slugs);
    if (!wanted.length) return of([]);
    return combineLatest(wanted.map((slug) => this.loadToday(slug, date)));
  }

  loadToday(source: MosqueIqamahSource, date = this.todayKey()): Observable<MosqueIqamahTimes | null> {
    if (source === 'off' || !isMosqueSlug(source)) return of(null);
    const exact = this.readDay(source, date);
    const remote$ = this.fetchDay(source, date).pipe(
      retry({
        count: FETCH_RETRY_COUNT,
        delay: (_err, retryCount) => timer(Math.min(4000 * 2 ** (retryCount - 1), 40000)),
      }),
      switchMap((times) => {
        if (times) this.writeDay(source, times);
        const resolved = times ?? exact;
        if (!times || !resolved) return of(resolved);
        // Emit today first so the board can show the next remaining iqamah,
        // then emit again after tomorrow is cached for the post-Isha Fajr roll.
        return this.prefetchNextDay(source, times.date).pipe(
          map(() => resolved),
          startWith(resolved)
        );
      }),
      catchError(() => of(exact))
    );
    return remote$.pipe(startWith(exact));
  }

  formatIqamah(value?: string | null): { time: string; ampm: string } | null {
    if (!value) return null;
    const [hRaw, mRaw] = value.split(':');
    const hour24 = Number(hRaw);
    const minute = Number(mRaw);
    if (!Number.isFinite(hour24) || !Number.isFinite(minute)) return null;
    const ampm = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 || 12;
    return { time: `${hour12}:${String(minute).padStart(2, '0')}`, ampm };
  }

  /**
   * Use the posted Maghrib iqamah when the mosque publishes one.
   * Furqaan does not — their sheet is sunset + 10 minutes.
   */
  resolveMaghribIqamah(
    slug: string | undefined,
    posted?: string | null,
    sunsetAtMs?: number | null
  ): { time: string; ampm: string } | null {
    const fromSheet = this.formatIqamah(posted);
    if (fromSheet) return fromSheet;
    const minutes = slug ? MAGHRIB_IQAMAH_AFTER_SUNSET_MIN[slug] : undefined;
    if (minutes == null || sunsetAtMs == null || !Number.isFinite(sunsetAtMs)) return null;
    return this.formatIqamahFromMs(sunsetAtMs + minutes * 60_000);
  }

  private formatIqamahFromMs(ms: number): { time: string; ampm: string } | null {
    const at = new Date(ms);
    const hh = String(at.getHours()).padStart(2, '0');
    const mm = String(at.getMinutes()).padStart(2, '0');
    return this.formatIqamah(`${hh}:${mm}`);
  }

  /** Names people actually use on the iqamah column (not just the first word). */
  private static readonly COLUMN_LABELS: Record<string, string> = {
    iona: 'IONA',
    furqaan: 'AL FURQAAN',
    'darul-uloom': 'DARUL ULOOM MI',
    mii: 'MII',
    taqwa: 'AL TAQWA',
    fath: 'AL FATH',
    mcm: 'MCM',
    amda: 'AMDA',
    uthman: 'UTHMAN',
    iagd: 'IAGD',
    flint: 'FLINT IC',
    kalamazoo: 'KIC',
    'taqwa-aa': 'AL TAQWA AA',
    lansing: 'LANSING',
    icl: 'ICL',
    'wali-mahmoud': 'WALI MAHMOUD',
    mca: 'MCA',
    'mas-tarbiyah': 'MAS TARBIYAH',
    canton: 'CIC',
    'grand-blanc': 'GRAND BLANC',
    'mcm-ica': 'MCM ICA',
    ibrahim: 'IBRAHIM',
    tawheed: 'TAWHEED',
    'tawheed-novi': 'TAWHEED NOVI',
    'tawheed-southfield': 'TAWHEED SF',
    mcws: 'MCWS',
    unity: 'UNITY',
    ams: 'AMS',
    'al-salaam': 'AL SALAAM',
    icd: 'ICD',
    umma: 'UMMA',
    rayyan: 'RAYYAN',
    'jamiah-troy': 'JAMIAH TROY',
    'bilal-canton': 'BILAL CANTON',
    'bilal-ypsi': 'BILAL YPSI',
    mmi: 'MMI',
    'dar-al-salam': 'DAR AL SALAM',
    sic: 'SIC',
    'al-falah': 'AL FALAH',
    ihw: 'IHW',
    saginaw: 'SAGINAW',
    'gr-masjid': 'GR MASJID',
    shelby: 'SHELBY',
    coldwater: 'COLDWATER',
    albanian: 'ALBANIAN',
    midland: 'MIDLAND',
    mdlc: 'MDLC',
    altaqwa: 'ALTAQWA',
    alnour: 'ALNOUR',
    ucc: 'UCC',
    baic: 'BAIC',
    'alfath-lp': 'AL FATH LP',
    'as-salaam': 'AS SALAAM',
    mccd: 'MCCD',
    'sunnah-gr': 'SUNNAH GR',
    'alnoor-melvindale': 'ALNOOR MEL',
    tcic: 'TCIC',
    'darul-quran': 'DARUL QURAN',
    'al-ihsaan': 'AL IHSAAN',
    'al-islah': 'AL-ISLAH',
    cdr: 'CDR',
    tawbah: 'TAWBAH',
  };

  /** Short kiosk label for the iqamah column header (fits like STARTS). */
  columnLabel(name?: string, slug?: string): string {
    const known = slug ? MosqueIqamahService.COLUMN_LABELS[slug] : undefined;
    if (known) return known;
    const cleaned = (name || '')
      .replace(/\b(masjid|mosque|islamic (center|institute)( of)?)\b/gi, ' ')
      .replace(/[-_]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return (cleaned || slug || 'IQAMAH').toUpperCase();
  }

  mosqueOptionLabel(mosque: MosqueOption): string {
    const place = [mosque.city, mosque.state].filter((part) => !!part?.trim()).join(', ');
    const street = mosque.address?.trim();
    if (place && street) return `${mosque.name}, ${place} — ${street}`;
    if (place) return `${mosque.name}, ${place}`;
    if (street) return `${mosque.name} — ${street}`;
    return mosque.name;
  }

  mosqueCityOptionLabel(mosque: MosqueOption): string {
    const street = mosque.address?.trim();
    return street ? `${mosque.name} — ${street}` : mosque.name;
  }

  nextIqamah(
    times: MosqueIqamahTimes | null | undefined,
    now: Date,
    tomorrowFajr?: string | null
  ): NextMosqueIqamah | null {
    if (!times) return null;
    for (const key of IQAMAH_ORDER) {
      const formatted = this.formatIqamah(times[key]);
      const atMs = this.iqamahAtMs(times[key], times.date);
      if (!formatted || atMs == null) continue;
      if (now.getTime() < atMs) {
        return { key, time: formatted.time, ampm: formatted.ampm, atMs };
      }
    }
    const fajr = this.formatIqamah(tomorrowFajr);
    if (!fajr || !tomorrowFajr) return null;
    const tomorrow = this.shiftDateKey(times.date, 1);
    const atMs = this.iqamahAtMs(tomorrowFajr, tomorrow);
    if (atMs == null) return null;
    return { key: 'fajr', time: fajr.time, ampm: fajr.ampm, atMs };
  }

  peekDay(source: string, date: string): MosqueIqamahTimes | null {
    return this.readDay(source, date);
  }

  private iqamahAtMs(value: string | undefined, date: string): number | null {
    if (!value) return null;
    const [hRaw, mRaw] = value.split(':');
    const hour = Number(hRaw);
    const minute = Number(mRaw);
    const [y, m, d] = date.split('-').map(Number);
    if (![hour, minute, y, m, d].every(Number.isFinite)) return null;
    return new Date(y, m - 1, d, hour, minute, 0, 0).getTime();
  }

  private todayKey(date = new Date()): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private shiftDateKey(date: string, days: number): string {
    const [y, m, d] = date.split('-').map(Number);
    const next = new Date(y, m - 1, d);
    next.setDate(next.getDate() + days);
    return this.todayKey(next);
  }

  private fetchDay(source: string, date: string): Observable<MosqueIqamahTimes | null> {
    const url =
      `/api/mosques/${encodeURIComponent(source)}/times` +
      `?date=${encodeURIComponent(date)}&days=0`;
    return this.http.get<MosqueTimesResponse>(url).pipe(map((res) => this.fromResponse(source, date, res)));
  }

  private prefetchNextDay(source: string, todayDate: string): Observable<MosqueIqamahTimes | null> {
    const nextDate = this.shiftDateKey(todayDate, 1);
    const cached = this.readDay(source, nextDate);
    if (cached) return of(cached);
    return this.fetchDay(source, nextDate).pipe(
      retry({
        count: 2,
        delay: () => timer(10000),
      }),
      map((times) => {
        if (times) this.writeDay(source, times);
        return times;
      }),
      catchError(() => of(null))
    );
  }

  private fromResponse(
    source: MosqueIqamahSource,
    date: string,
    res: MosqueTimesResponse
  ): MosqueIqamahTimes | null {
    const slug = res.mosque?.slug || source;
    const today = res.today;
    if (!isMosqueSlug(slug) || slug !== source) return null;
    if (!today?.date || today.date !== date) return null;
    const mapped: MosqueIqamahTimes = {
      slug,
      name: res.mosque?.name || source,
      date: today.date,
      fajr: today.fajr?.iqamah ?? undefined,
      dhuhr: today.dhuhr?.iqamah ?? undefined,
      asr: today.asr?.iqamah ?? undefined,
      maghrib: this.maghribIqamah(source, today.maghrib),
      isha: today.isha?.iqamah ?? undefined,
    };
    if (!mapped.fajr && !mapped.dhuhr && !mapped.asr && !mapped.maghrib && !mapped.isha) {
      return null;
    }
    return mapped;
  }

  private maghribIqamah(source: string, pair?: TimePair): string | undefined {
    const extra = MAGHRIB_IQAMAH_AFTER_SUNSET_MIN[source];
    if (extra != null && pair?.adhan) {
      return this.addMinutes(pair.adhan, extra);
    }
    return pair?.iqamah ?? undefined;
  }

  private addMinutes(value: string, minutes: number): string | undefined {
    const [hRaw, mRaw] = value.split(':');
    const hour = Number(hRaw);
    const minute = Number(mRaw);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return undefined;
    const total = hour * 60 + minute + minutes;
    const wrapped = ((total % 1440) + 1440) % 1440;
    const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const mm = String(wrapped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  /** Keep known masjids visible if a stale CDN/API list only has IONA + Furqaan. */
  private mergeKnownMosques(rows: MosqueOption[]): MosqueOption[] {
    const bySlug = new Map<string, MosqueOption>();
    for (const row of rows) {
      if (row?.slug) bySlug.set(row.slug, row);
    }
    const merged: MosqueOption[] = [];
    for (const known of FALLBACK_MOSQUES) {
      const remote = bySlug.get(known.slug);
      merged.push(remote ? this.fillFromKnown(known, remote) : known);
      bySlug.delete(known.slug);
    }
    for (const extra of bySlug.values()) {
      merged.push(extra);
    }
    return merged;
  }

  private fillFromKnown(known: MosqueOption, remote: MosqueOption): MosqueOption {
    return {
      slug: remote.slug,
      name: remote.name || known.name,
      city: remote.city || known.city,
      state: remote.state || known.state,
      address: remote.address || known.address,
      latitude: remote.latitude ?? known.latitude,
      longitude: remote.longitude ?? known.longitude,
    };
  }

  private normalizeList(rows: MosqueOption[] | null | undefined): MosqueOption[] {
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((row) => isMosqueSlug(row?.slug) && typeof row?.name === 'string' && row.name.trim())
      .map((row) => {
        const mosque: MosqueOption = { slug: row.slug, name: row.name.trim() };
        if (typeof row.city === 'string' && row.city.trim()) mosque.city = row.city.trim();
        if (typeof row.state === 'string' && row.state.trim()) mosque.state = row.state.trim();
        if (typeof row.address === 'string' && row.address.trim()) mosque.address = row.address.trim();
        if (typeof row.latitude === 'number' && Number.isFinite(row.latitude)) {
          mosque.latitude = row.latitude;
        }
        if (typeof row.longitude === 'number' && Number.isFinite(row.longitude)) {
          mosque.longitude = row.longitude;
        }
        return mosque;
      });
  }

  private readListCache(): MosqueOption[] {
    try {
      const raw = localStorage.getItem(LIST_CACHE_KEY) ?? localStorage.getItem(LIST_CACHE_KEY_V3);
      if (!raw) return [];
      return this.normalizeList(JSON.parse(raw) as MosqueOption[]);
    } catch {
      return [];
    }
  }

  private writeListCache(list: MosqueOption[]): void {
    try {
      localStorage.setItem(LIST_CACHE_KEY, JSON.stringify(list));
    } catch {
      // ignore quota / private mode
    }
  }

  private readDay(source: string, date: string): MosqueIqamahTimes | null {
    return this.readStore().bySlug[source]?.[date] ?? null;
  }

  private writeDay(source: string, times: MosqueIqamahTimes): void {
    const store = this.readStore();
    const days = { ...(store.bySlug[source] ?? {}) };
    days[times.date] = { ...times, slug: source };
    const keep = new Set([
      this.shiftDateKey(times.date, -1),
      times.date,
      this.shiftDateKey(times.date, 1),
    ]);
    for (const key of Object.keys(days)) {
      if (!keep.has(key)) delete days[key];
    }
    store.bySlug[source] = days;
    this.writeStore(store);
  }

  private readStore(): StoredDaysBySlug {
    try {
      const raw = localStorage.getItem(TIMES_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredDaysBySlug;
        if (parsed?.bySlug && typeof parsed.bySlug === 'object') {
          return { bySlug: parsed.bySlug };
        }
      }
      const migrated: StoredDaysBySlug = { bySlug: {} };
      const previousV3 = localStorage.getItem(TIMES_CACHE_KEY_V3);
      if (previousV3) {
        const parsed = JSON.parse(previousV3) as StoredDays;
        if (isMosqueSlug(parsed?.slug) && parsed.days && typeof parsed.days === 'object') {
          migrated.bySlug[parsed.slug] = parsed.days;
        }
      } else {
        const previousV2 = localStorage.getItem(TIMES_CACHE_KEY_V2);
        if (previousV2) {
          const parsed = JSON.parse(previousV2) as StoredDays;
          if (isMosqueSlug(parsed?.slug) && parsed.days && typeof parsed.days === 'object') {
            migrated.bySlug[parsed.slug] = parsed.days;
          }
        } else {
          const legacy = localStorage.getItem(TIMES_CACHE_KEY_V1);
          if (legacy) {
            const old = JSON.parse(legacy) as MosqueIqamahTimes;
            if (isMosqueSlug(old?.slug) && typeof old.date === 'string') {
              migrated.bySlug[old.slug] = { [old.date]: old };
            }
          }
        }
      }
      if (Object.keys(migrated.bySlug).length) this.writeStore(migrated);
      return migrated;
    } catch {
      return { bySlug: {} };
    }
  }

  private writeStore(store: StoredDaysBySlug): void {
    try {
      localStorage.setItem(TIMES_CACHE_KEY, JSON.stringify(store));
    } catch {
      // ignore quota / private mode
    }
  }
}
