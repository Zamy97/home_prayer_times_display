/**
 * Weather proxy: free Open-Meteo first; OpenWeather One Call 3.0 only
 * if Open-Meteo fails. Keeps displays working without burning paid quota.
 *
 * Env:
 *   OPENWEATHER_API_KEY   — optional fallback when Open-Meteo fails
 *   WEATHER_PROVIDER      — "openmeteo" (default) | "openweather"
 *                           "openweather" skips Open-Meteo and uses OWM only
 *   WEATHER_CACHE_SECONDS — CDN cache TTL (default 600 = 10 min)
 */
const DEFAULT_CACHE_SECONDS = 600;

function cacheSeconds() {
  const n = Number(process.env.WEATHER_CACHE_SECONDS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_CACHE_SECONDS;
}

function setOkCache(res) {
  const s = cacheSeconds();
  res.setHeader(
    'Cache-Control',
    `public, s-maxage=${s}, stale-while-revalidate=${Math.min(s, 600)}`
  );
}

function asTemp(value) {
  return typeof value === 'number' && !Number.isNaN(value) ? value : null;
}

/** Map OpenWeather condition id → soft board overlay. */
function effectFromOpenWeatherId(id) {
  if (typeof id !== 'number' || !Number.isFinite(id)) return 'none';
  if (id >= 200 && id < 300) return 'storm';
  if (id >= 300 && id < 600) return 'rain';
  if (id >= 600 && id < 700) return 'snow';
  if (id >= 700 && id < 800) return 'clouds';
  if (id === 800) return 'sun';
  if (id >= 801 && id <= 804) return 'clouds';
  return 'none';
}

/** Map Open-Meteo WMO weather_code → soft board overlay. */
function effectFromOpenMeteoCode(code) {
  if (typeof code !== 'number' || !Number.isFinite(code)) return 'none';
  if (code === 0 || code === 1) return 'sun';
  if (code === 2 || code === 3 || code === 45 || code === 48) return 'clouds';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return 'snow';
  if (code >= 95 && code <= 99) return 'storm';
  return 'none';
}

async function fetchOpenMeteo(lat, lon) {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${encodeURIComponent(String(lat))}` +
    `&longitude=${encodeURIComponent(String(lon))}` +
    '&current=temperature_2m,apparent_temperature,weather_code' +
    '&temperature_unit=fahrenheit';

  const upstream = await fetch(url);
  if (!upstream.ok) {
    const err = new Error(`Open-Meteo ${upstream.status}`);
    err.status = upstream.status;
    throw err;
  }
  const data = await upstream.json();
  const temp = asTemp(data?.current?.temperature_2m);
  if (temp === null) throw new Error('Open-Meteo temp missing');
  const weatherCode = data?.current?.weather_code;
  return {
    temp,
    feelsLike: asTemp(data?.current?.apparent_temperature),
    effect: effectFromOpenMeteoCode(weatherCode),
    source: 'openmeteo',
  };
}

async function fetchOpenWeather(lat, lon, key) {
  const url =
    'https://api.openweathermap.org/data/3.0/onecall' +
    `?lat=${encodeURIComponent(String(lat))}` +
    `&lon=${encodeURIComponent(String(lon))}` +
    '&exclude=minutely,hourly,daily,alerts' +
    '&units=imperial' +
    `&appid=${encodeURIComponent(key)}`;

  const upstream = await fetch(url);
  if (!upstream.ok) {
    const err = new Error(`OWM ${upstream.status}`);
    err.status = upstream.status;
    throw err;
  }
  const data = await upstream.json();
  const temp = asTemp(data?.current?.temp);
  if (temp === null) throw new Error('OWM temp missing');
  const weatherId = data?.current?.weather?.[0]?.id;
  return {
    temp,
    feelsLike: asTemp(data?.current?.feels_like),
    effect: effectFromOpenWeatherId(weatherId),
    source: 'openweather',
  };
}

/** Free Open-Meteo first; paid OWM only when needed (or forced via env). */
async function resolveTemp(lat, lon) {
  const provider = (process.env.WEATHER_PROVIDER || 'openmeteo').toLowerCase();
  const key = process.env.OPENWEATHER_API_KEY?.trim();

  if (provider === 'openweather') {
    if (!key) throw new Error('OPENWEATHER_API_KEY required for openweather provider');
    return fetchOpenWeather(lat, lon, key);
  }

  try {
    return await fetchOpenMeteo(lat, lon);
  } catch {
    if (!key) throw new Error('Open-Meteo failed and no OpenWeather key configured');
    return fetchOpenWeather(lat, lon, key);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET');
    return res.end(JSON.stringify({ error: 'Method not allowed' }));
  }

  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon ?? req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'lat and lon are required' }));
  }

  try {
    const { temp, feelsLike, effect, source } = await resolveTemp(lat, lon);
    res.statusCode = 200;
    setOkCache(res);
    return res.end(JSON.stringify({ temp, feelsLike, effect, source }));
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 502;
    return res.end(JSON.stringify({ error: 'Weather request failed' }));
  }
};
