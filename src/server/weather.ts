export interface WeatherAlertItem {
  id: string;
  category: 'weather';
  severity: 'info' | 'warning' | 'danger';
  title: string;
  description: string;
  actionTip: string;
}

export interface LiveWeatherResponse {
  isLive: boolean;
  isStale?: boolean;
  source: string;
  location: string;
  coordinates: { latitude: number; longitude: number };
  fetchedAt: string;
  temperature: number;
  tempMin: number;
  tempMax: number;
  humidity: number;
  rainfallMm: number;
  rainProbability: number;
  windSpeed: number;
  windDirectionDeg: number;
  weatherCode: number;
  condition: string;
  conditionIcon: string;
  farmingAdvice: {
    irrigation: string;
    spraying: string;
    fertilizer: string;
    harvest: string;
  };
  generatedAlerts: WeatherAlertItem[];
  forecast: Array<{
    date: string;
    day: string;
    tempMax: number;
    tempMin: number;
    rainProb: number;
    rainMm: number;
    windMax: number;
    condition: string;
    icon: string;
  }>;
}

interface CacheEntry {
  data: LiveWeatherResponse;
  expiresAt: number;
}

const weatherCache = new Map<string, CacheEntry>();
const USER_AGENT = 'RythuSathiAgriPlatform/1.0 (https://agristudio.local)';

function decodeWmoCode(code: number): { label: string; icon: string } {
  if (code === 0) return { label: 'Clear Sky', icon: '☀️' };
  if (code === 1 || code === 2) return { label: 'Partly Cloudy', icon: '⛅' };
  if (code === 3) return { label: 'Overcast', icon: '☁️' };
  if (code === 45 || code === 48) return { label: 'Fog / Mist', icon: '🌫️' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', icon: '🌦️' };
  if (code >= 61 && code <= 67) return { label: 'Rain', icon: '🌧️' };
  if (code >= 80 && code <= 82) return { label: 'Rain Showers', icon: '🌧️' };
  if (code >= 95 && code <= 99) return { label: 'Thunderstorm', icon: '⛈️' };
  return { label: 'Variable Weather', icon: '🌤️' };
}

function decodeMetSymbol(symbol: string): { label: string; icon: string; estRainProb: number } {
  const s = (symbol || '').toLowerCase();
  if (s.includes('thunder')) return { label: 'Thunderstorm', icon: '⛈️', estRainProb: 85 };
  if (s.includes('heavyrain')) return { label: 'Heavy Rain', icon: '🌧️', estRainProb: 90 };
  if (s.includes('rainshowers')) return { label: 'Rain Showers', icon: '🌦️', estRainProb: 70 };
  if (s.includes('lightrain')) return { label: 'Light Rain', icon: '🌦️', estRainProb: 60 };
  if (s.includes('rain')) return { label: 'Rain', icon: '🌧️', estRainProb: 75 };
  if (s.includes('fog')) return { label: 'Fog / Mist', icon: '🌫️', estRainProb: 15 };
  if (s.includes('cloudy')) return { label: 'Cloudy', icon: '☁️', estRainProb: 25 };
  if (s.includes('partlycloudy')) return { label: 'Partly Cloudy', icon: '⛅', estRainProb: 15 };
  if (s.includes('fair')) return { label: 'Mostly Clear', icon: '🌤️', estRainProb: 5 };
  return { label: 'Clear Sky', icon: '☀️', estRainProb: 0 };
}

async function geocodeLocation(queries: string[]): Promise<{
  latitude: number;
  longitude: number;
  displayName: string;
}> {
  for (const q of queries) {
    const clean = q.trim();
    if (!clean) continue;

    // 1. Try Open-Meteo Geocoding
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=3&language=en&format=json`;
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const json = (await res.json()) as {
          results?: Array<{ latitude: number; longitude: number; name: string; admin1?: string; country_code?: string }>;
        };
        const inIndia = json.results?.find((r) => r.country_code === 'IN') || json.results?.[0];
        if (inIndia) {
          return {
            latitude: inIndia.latitude,
            longitude: inIndia.longitude,
            displayName: [inIndia.name, inIndia.admin1].filter(Boolean).join(', '),
          };
        }
      }
    } catch {
      // fall through to Nominatim
    }

    // 2. Fallback to OpenStreetMap Nominatim
    try {
      const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=1&q=${encodeURIComponent(clean)}`;
      const res = await fetch(nomUrl, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const arr = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
        if (arr[0]) {
          return {
            latitude: Number(arr[0].lat),
            longitude: Number(arr[0].lon),
            displayName: arr[0].display_name.split(',').slice(0, 2).join(', ').trim(),
          };
        }
      }
    } catch {
      // try next query
    }
  }
  throw new Error('Could not geocode the requested location.');
}

function buildAdvisoriesAndAlerts(params: {
  displayName: string;
  currentTemp: number;
  currentHumidity: number;
  currentPrecipMm: number;
  todayMax: number;
  todayRainProb: number;
  tomorrowRainProb: number;
  todayRainMm: number;
  tomorrowRainMm: number;
  maxWindNext48: number;
}) {
  const generatedAlerts: WeatherAlertItem[] = [];
  if (params.tomorrowRainMm >= 25 || params.todayRainMm >= 25) {
    generatedAlerts.push({
      id: 'wx_heavy_rain',
      category: 'weather',
      severity: 'danger',
      title: `Heavy Rainfall Alert (${Math.max(params.tomorrowRainMm, params.todayRainMm)} mm expected)`,
      description: `Significant rainfall is forecast around ${params.displayName}. Clear field drainage bunds, avoid top-dressing Urea, and protect harvested produce.`,
      actionTip: 'Pause irrigation & chemical spraying; clear drainage channels.',
    });
  } else if (params.todayRainProb >= 55 || params.tomorrowRainProb >= 55) {
    generatedAlerts.push({
      id: 'wx_rain_prob',
      category: 'weather',
      severity: 'warning',
      title: `Rain Likely (${Math.max(params.todayRainProb, params.tomorrowRainProb)}% probability)`,
      description: `Showers are likely in ${params.displayName} over the next 24-48 hours. Postpone foliar sprays and delay scheduled irrigation to save water.`,
      actionTip: 'Postpone pesticide/foliar spray until dry weather returns.',
    });
  }

  if (params.todayMax >= 38) {
    generatedAlerts.push({
      id: 'wx_heat',
      category: 'weather',
      severity: 'warning',
      title: `High Temperature Stress (${params.todayMax}°C)`,
      description: `Daytime temperatures reaching ${params.todayMax}°C can cause moisture stress during flowering. Schedule irrigation in early morning or late evening.`,
      actionTip: 'Irrigate during cooler morning/evening hours; consider mulching.',
    });
  }

  if (params.maxWindNext48 >= 25) {
    generatedAlerts.push({
      id: 'wx_wind',
      category: 'weather',
      severity: 'warning',
      title: `Strong Wind Advisory (${Math.round(params.maxWindNext48)} km/h)`,
      description: `Gusty winds up to ${Math.round(params.maxWindNext48)} km/h expected. Avoid pesticide spraying to prevent spray drift and check tall crops for lodging.`,
      actionTip: 'Avoid spraying during windy hours.',
    });
  }

  if (params.currentHumidity >= 82) {
    generatedAlerts.push({
      id: 'wx_humidity',
      category: 'weather',
      severity: 'info',
      title: `High Humidity Fungal/Bacterial Risk (${Math.round(params.currentHumidity)}%)`,
      description: `High relative humidity favors leaf blight and blast infections. Inspect crop leaves early in the morning and avoid excess nitrogen.`,
      actionTip: 'Scout leaves for early spots; maintain field aeration.',
    });
  }

  const hasNearRain = params.todayRainProb >= 50 || params.tomorrowRainProb >= 50 || params.currentPrecipMm > 0.5;
  const farmingAdvice = {
    irrigation: hasNearRain
      ? `Rain probability is ${Math.max(params.todayRainProb, params.tomorrowRainProb)}%. Delay routine irrigation and verify soil moisture first.`
      : params.todayMax >= 36
        ? `Warm dry conditions (${params.todayMax}°C). Irrigate early morning or evening to reduce evaporation loss.`
        : 'Normal moisture conditions. Irrigate according to crop growth stage and soil moisture.',
    spraying: hasNearRain || params.maxWindNext48 >= 22
      ? 'Avoid pesticide or foliar nutrient spraying today due to expected rain washout or wind drift.'
      : 'Conditions are generally suitable for calm morning/evening spraying if field pests exceed threshold.',
    fertilizer: hasNearRain
      ? 'Postpone surface Urea top-dressing until heavy showers pass to prevent runoff and leaching losses.'
      : 'Moist (non-waterlogged) soil conditions are suitable for scheduled split nutrient application.',
    harvest: hasNearRain
      ? 'Keep harvested grain covered with waterproof tarpaulins and ensure drying yards have drainage.'
      : 'Dry harvest window available; monitor moisture content before bagging.',
  };

  return { generatedAlerts, farmingAdvice };
}

async function fetchFromOpenMeteo(geo: { latitude: number; longitude: number; displayName: string }, locationLabel: string): Promise<LiveWeatherResponse> {
  const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${geo.latitude}&longitude=${geo.longitude}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=Asia%2FKolkata&forecast_days=5`;
  const res = await fetch(forecastUrl, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) {
    throw new Error(`Open-Meteo returned HTTP ${res.status}`);
  }

  const raw = (await res.json()) as {
    current: {
      temperature_2m: number;
      relative_humidity_2m: number;
      precipitation: number;
      weather_code: number;
      wind_speed_10m: number;
      wind_direction_10m: number;
    };
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_sum: number[];
      precipitation_probability_max: number[];
      wind_speed_10m_max: number[];
    };
  };

  const currentWmo = decodeWmoCode(raw.current.weather_code);
  const todayMax = Math.round(raw.daily.temperature_2m_max[0] ?? raw.current.temperature_2m);
  const todayMin = Math.round(raw.daily.temperature_2m_min[0] ?? raw.current.temperature_2m - 6);
  const todayRainProb = Math.round(raw.daily.precipitation_probability_max[0] ?? 0);
  const tomorrowRainProb = Math.round(raw.daily.precipitation_probability_max[1] ?? 0);
  const todayRainMm = Number((raw.daily.precipitation_sum[0] ?? 0).toFixed(1));
  const tomorrowRainMm = Number((raw.daily.precipitation_sum[1] ?? 0).toFixed(1));
  const maxWindNext48 = Math.max(
    raw.current.wind_speed_10m,
    raw.daily.wind_speed_10m_max[0] ?? 0,
    raw.daily.wind_speed_10m_max[1] ?? 0
  );

  const { generatedAlerts, farmingAdvice } = buildAdvisoriesAndAlerts({
    displayName: geo.displayName,
    currentTemp: raw.current.temperature_2m,
    currentHumidity: raw.current.relative_humidity_2m,
    currentPrecipMm: raw.current.precipitation ?? 0,
    todayMax,
    todayRainProb,
    tomorrowRainProb,
    todayRainMm,
    tomorrowRainMm,
    maxWindNext48,
  });

  const forecast = raw.daily.time.map((dateStr, idx) => {
    const wmo = decodeWmoCode(raw.daily.weather_code[idx] ?? 0);
    const dt = new Date(`${dateStr}T00:00:00+05:30`);
    const day = idx === 0 ? 'Today' : idx === 1 ? 'Tomorrow' : dt.toLocaleDateString('en-IN', { weekday: 'short' });
    return {
      date: dateStr,
      day,
      tempMax: Math.round(raw.daily.temperature_2m_max[idx] ?? 0),
      tempMin: Math.round(raw.daily.temperature_2m_min[idx] ?? 0),
      rainProb: Math.round(raw.daily.precipitation_probability_max[idx] ?? 0),
      rainMm: Number((raw.daily.precipitation_sum[idx] ?? 0).toFixed(1)),
      windMax: Math.round(raw.daily.wind_speed_10m_max[idx] ?? 0),
      condition: wmo.label,
      icon: wmo.icon,
    };
  });

  return {
    isLive: true,
    source: 'Open-Meteo Live Weather & Geocoding API (open-meteo.com)',
    location: locationLabel || geo.displayName,
    coordinates: { latitude: geo.latitude, longitude: geo.longitude },
    fetchedAt: new Date().toISOString(),
    temperature: Math.round(raw.current.temperature_2m),
    tempMin: todayMin,
    tempMax: todayMax,
    humidity: Math.round(raw.current.relative_humidity_2m),
    rainfallMm: Number((raw.current.precipitation ?? 0).toFixed(1)),
    rainProbability: todayRainProb,
    windSpeed: Math.round(raw.current.wind_speed_10m),
    windDirectionDeg: Math.round(raw.current.wind_direction_10m),
    weatherCode: raw.current.weather_code,
    condition: currentWmo.label,
    conditionIcon: currentWmo.icon,
    farmingAdvice,
    generatedAlerts,
    forecast,
  };
}

async function fetchFromMetNorway(geo: { latitude: number; longitude: number; displayName: string }, locationLabel: string): Promise<LiveWeatherResponse> {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${geo.latitude.toFixed(4)}&lon=${geo.longitude.toFixed(4)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`MET Norway API returned HTTP ${res.status}`);
  }

  const raw = (await res.json()) as {
    properties: {
      timeseries: Array<{
        time: string;
        data: {
          instant: {
            details: {
              air_temperature: number;
              relative_humidity: number;
              wind_speed: number;
              wind_from_direction: number;
            };
          };
          next_1_hours?: {
            summary?: { symbol_code?: string };
            details?: { precipitation_amount?: number };
          };
          next_6_hours?: {
            summary?: { symbol_code?: string };
            details?: { precipitation_amount?: number };
          };
        };
      }>;
    };
  };

  const series = raw.properties?.timeseries || [];
  if (series.length === 0) throw new Error('Empty MET Norway timeseries');

  const nowEntry = series[0];
  const curTemp = Math.round(nowEntry.data.instant.details.air_temperature);
  const curHum = Math.round(nowEntry.data.instant.details.relative_humidity);
  const curWindKmh = Math.round((nowEntry.data.instant.details.wind_speed || 0) * 3.6);
  const curWindDeg = Math.round(nowEntry.data.instant.details.wind_from_direction || 0);
  const curPrecip = Number((nowEntry.data.next_1_hours?.details?.precipitation_amount ?? 0).toFixed(1));
  const curSym = nowEntry.data.next_1_hours?.summary?.symbol_code || nowEntry.data.next_6_hours?.summary?.symbol_code || 'clearsky_day';
  const decodedCur = decodeMetSymbol(curSym);

  // Aggregate by IST date (UTC+5:30) for next 5 days
  const byDay = new Map<
    string,
    { temps: number[]; winds: number[]; precip: number; maxRainProb: number; symbols: string[] }
  >();
  for (const item of series) {
    const utcMs = Date.parse(item.time);
    const istDate = new Date(utcMs + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    if (!byDay.has(istDate)) {
      if (byDay.size >= 5) continue;
      byDay.set(istDate, { temps: [], winds: [], precip: 0, maxRainProb: 0, symbols: [] });
    }
    const bucket = byDay.get(istDate)!;
    bucket.temps.push(item.data.instant.details.air_temperature);
    bucket.winds.push((item.data.instant.details.wind_speed || 0) * 3.6);
    const p1 = item.data.next_1_hours?.details?.precipitation_amount;
    const p6 = item.data.next_6_hours?.details?.precipitation_amount;
    bucket.precip += p1 != null ? p1 : p6 != null ? p6 / 6 : 0;
    const sym = item.data.next_1_hours?.summary?.symbol_code || item.data.next_6_hours?.summary?.symbol_code || '';
    if (sym) {
      bucket.symbols.push(sym);
      const dec = decodeMetSymbol(sym);
      if (dec.estRainProb > bucket.maxRainProb) bucket.maxRainProb = dec.estRainProb;
    }
  }

  const dayEntries = Array.from(byDay.entries()).slice(0, 5);
  const forecast = dayEntries.map(([dateStr, b], idx) => {
    const midSym = b.symbols[Math.floor(b.symbols.length / 2)] || curSym;
    const dec = decodeMetSymbol(midSym);
    const dt = new Date(`${dateStr}T00:00:00+05:30`);
    const day = idx === 0 ? 'Today' : idx === 1 ? 'Tomorrow' : dt.toLocaleDateString('en-IN', { weekday: 'short' });
    return {
      date: dateStr,
      day,
      tempMax: Math.round(Math.max(...b.temps)),
      tempMin: Math.round(Math.min(...b.temps)),
      rainProb: b.maxRainProb,
      rainMm: Number(b.precip.toFixed(1)),
      windMax: Math.round(Math.max(...b.winds)),
      condition: dec.label,
      icon: dec.icon,
    };
  });

  const todayF = forecast[0];
  const tomorrowF = forecast[1];
  const { generatedAlerts, farmingAdvice } = buildAdvisoriesAndAlerts({
    displayName: geo.displayName,
    currentTemp: curTemp,
    currentHumidity: curHum,
    currentPrecipMm: curPrecip,
    todayMax: todayF?.tempMax ?? curTemp,
    todayRainProb: todayF?.rainProb ?? decodedCur.estRainProb,
    tomorrowRainProb: tomorrowF?.rainProb ?? 0,
    todayRainMm: todayF?.rainMm ?? curPrecip,
    tomorrowRainMm: tomorrowF?.rainMm ?? 0,
    maxWindNext48: Math.max(curWindKmh, todayF?.windMax ?? 0, tomorrowF?.windMax ?? 0),
  });

  return {
    isLive: true,
    source: 'MET Norway Live Weather API (api.met.no)',
    location: locationLabel || geo.displayName,
    coordinates: { latitude: geo.latitude, longitude: geo.longitude },
    fetchedAt: new Date().toISOString(),
    temperature: curTemp,
    tempMin: todayF?.tempMin ?? curTemp - 5,
    tempMax: todayF?.tempMax ?? curTemp,
    humidity: curHum,
    rainfallMm: curPrecip,
    rainProbability: todayF?.rainProb ?? decodedCur.estRainProb,
    windSpeed: curWindKmh,
    windDirectionDeg: curWindDeg,
    weatherCode: 0,
    condition: decodedCur.label,
    conditionIcon: decodedCur.icon,
    farmingAdvice,
    generatedAlerts,
    forecast,
  };
}

export async function fetchLiveWeather(params: {
  village?: string;
  mandal?: string;
  district?: string;
  state?: string;
  forceRefresh?: boolean;
}): Promise<LiveWeatherResponse> {
  const district = (params.district || 'Karimnagar').trim();
  const state = (params.state || 'Telangana').trim();
  const village = (params.village || '').trim();
  const mandal = (params.mandal || '').trim();
  const cacheKey = `${village}|${mandal}|${district}|${state}`.toLowerCase();

  const cached = weatherCache.get(cacheKey);
  if (!params.forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const geo = await geocodeLocation([village, mandal, district, state, 'Hyderabad']);
    const locationLabel = [village, mandal, geo.displayName].filter(Boolean).join(', ');

    let payload: LiveWeatherResponse;
    try {
      payload = await fetchFromOpenMeteo(geo, locationLabel);
    } catch {
      payload = await fetchFromMetNorway(geo, locationLabel);
    }

    weatherCache.set(cacheKey, {
      data: payload,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    return payload;
  } catch (err) {
    if (cached) {
      return {
        ...cached.data,
        isLive: false,
        isStale: true,
      };
    }
    throw err;
  }
}
