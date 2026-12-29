/**
 * Weather Service — получение текущей погоды для dew point анализа и UV index
 *
 * Использует Open-Meteo API (бесплатно, без API key):
 * https://open-meteo.com/
 *
 * Flow:
 * 1. Запрашиваем геолокацию пользователя (если разрешено)
 * 2. Запрашиваем текущую температуру, влажность и UV index по координатам
 * 3. Конвертируем °C → °F и возвращаем
 *
 * Кэширование (offline-first PWA):
 * - In-memory кэш с TTL ~1 час — повторные вызовы (в т.ч. из роутера
 *   анализа) не делают повторных запросов к API.
 * - Последняя погода (включая uvIndex) сохраняется в localStorage —
 *   при сетевой ошибке читаем её.
 * - При полном отсутствии данных — сезонная оценка UV по широте/месяцу
 *   (isEstimated: true, чтобы правила деградировали до info-уровня).
 */

import { analyzeDewPoint, type DewPointAnalysis } from './dewPointService';

export interface WeatherData {
  tempF: number;
  tempC: number;
  humidity: number;
  dewPoint: number;
  dewPointAnalysis: DewPointAnalysis;
  location?: string;
  source: 'api' | 'seasonal_estimate' | 'none';
  /** Текущий UV index (0-11+). null/undefined если данных нет. */
  uvIndex?: number | null;
  /**
   * true если uvIndex (и прочие значения) получены из сезонной оценки,
   * а не из API/кэша. Правила должны деградировать до info-уровня.
   */
  isEstimated?: boolean;
}

const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';

/**
 * Таймаут запроса к Open-Meteo.
 *
 * Погода — необязательный контекст (дальше идут фолбэки на localStorage и
 * сезонную оценку), но роутер анализа её ждёт. Без таймаута висящий запрос
 * блокировал ВЕСЬ разбор: на сетях, где api.open-meteo.com недоступен или
 * медленный, кнопка «Анализировать» выглядела мёртвой десятки секунд (пока не
 * отвалится TCP). Замер в e2e: с выданной геолокацией тест не дожидался
 * перехода на /result за 15 с, а без неё (быстрый отказ) — доезжал за 2 с.
 */
const WEATHER_FETCH_TIMEOUT_MS = 6000;

/**
 * Сколько разбор готов ждать погоду целиком: разрешение, координаты и ответ API.
 * `timeout` у геолокации время ответа человека НЕ считает, и незамеченный запрос
 * разрешения вешал разбор средств для волос навсегда.
 */
const WEATHER_WAIT_MS = 4000;

/** TTL in-memory кэша — ~1 час */
const WEATHER_CACHE_TTL_MS = 60 * 60 * 1000;
/** Ключ localStorage для последней погоды (offline fallback) */
const WEATHER_STORAGE_KEY = 'inci_weather_last';
/** Широта по умолчанию для сезонной оценки UV, если геолокация недоступна */
const DEFAULT_FALLBACK_LATITUDE = 45;

interface CachedWeather {
  data: WeatherData;
  savedAt: number;
}

interface StoredWeather {
  data: WeatherData;
  lat: number | null;
  savedAt: number;
}

let memoryCache: CachedWeather | null = null;

/**
 * Сбросить in-memory кэш (используется в тестах и при принудительном
 * обновлении погоды). localStorage при этом НЕ очищается.
 */
export function clearWeatherCache(): void {
  memoryCache = null;
}

/**
 * Выбрать актуальный UV index из ответа Open-Meteo.
 *
 * Приоритет: hourly-значение, совпадающее с current.time (оба в таймзоне
 * локации) → ближайшее к текущему моменту hourly-значение → daily[0].
 */
function pickCurrentUvIndex(data: {
  current?: { time?: string };
  hourly?: { time?: string[]; uv_index?: Array<number | null> };
  daily?: { uv_index_max?: Array<number | null>; uv_index?: Array<number | null> };
}): number | null {
  const times = data.hourly?.time;
  const values = data.hourly?.uv_index;

  if (Array.isArray(times) && Array.isArray(values)) {
    // Точное совпадение с current.time (одна таймзона, часовой шаг)
    const currentTime = data.current?.time;
    if (typeof currentTime === 'string') {
      const idx = times.indexOf(currentTime.slice(0, 13) + ':00');
      const v = idx >= 0 ? values[idx] : undefined;
      if (typeof v === 'number' && Number.isFinite(v)) return v;
    }

    // Ближайшее к текущему моменту значение.
    // null-значения пропускаются БЕЗ продвижения bestDelta, иначе null-час
    // маскирует валидные соседние значения и берётся завышенный daily[0].
    const now = Date.now();
    let best: number | null = null;
    let bestDelta = Infinity;
    for (let i = 0; i < times.length; i++) {
      const t = Date.parse(times[i]);
      if (Number.isNaN(t)) continue;
      const v = values[i];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      const delta = Math.abs(t - now);
      if (delta < bestDelta) {
        bestDelta = delta;
        best = v;
      }
    }
    if (best !== null) return best;
  }

  // Fallback на дневной UV index (первый = сегодня).
  // Open-Meteo в daily принимает только uv_index_max (audit M4: daily=uv_index → 400).
  const daily = data.daily?.uv_index_max ?? data.daily?.uv_index;
  if (Array.isArray(daily)) {
    const v = daily.find((x) => typeof x === 'number' && Number.isFinite(x));
    if (typeof v === 'number') return v;
  }

  return null;
}

/**
 * Получить текущую погоду через Open-Meteo API
 */
async function fetchWeatherFromApi(lat: number, lon: number): Promise<WeatherData | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEATHER_FETCH_TIMEOUT_MS);
  try {
    const url =
      `${OPEN_METEO_URL}?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m` +
      `&hourly=uv_index&daily=uv_index_max&timezone=auto`;
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    if (!res.ok) return null;

    const data = await res.json();
    const tempC = data.current?.temperature_2m;
    const humidity = data.current?.relative_humidity_2m;

    if (typeof tempC !== 'number' || typeof humidity !== 'number') return null;

    const tempF = (tempC * 9) / 5 + 32;
    const dewPointAnalysis = analyzeDewPoint(tempF, humidity);

    return {
      tempF,
      tempC,
      humidity,
      dewPoint: dewPointAnalysis.currentDewPoint,
      dewPointAnalysis,
      source: 'api',
      uvIndex: pickCurrentUvIndex(data),
    };
  } catch {
    // Сюда же попадает обрыв по таймауту (AbortError): возвращаем null, и
    // вызывающий код уходит на сохранённую погоду или сезонную оценку.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Сезонная оценка пикового UV index по широте и дате.
 *
 * Упрощённая модель ясного неба: склонение солнца по дню года,
 * зенитный угол в полдень = |широта − склонение|, UVI ≈ 11·cos(зенит).
 */
export function estimateSeasonalUvIndex(lat: number, date: Date = new Date()): number {
  const startOfYear = Date.UTC(date.getFullYear(), 0, 0);
  const now = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfYear = Math.floor((now - startOfYear) / 86400000);

  const declination = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const zenithRad = (Math.abs(lat - declination) * Math.PI) / 180;
  const uvi = Math.max(0, 11 * Math.cos(zenithRad));

  return Math.round(uvi * 10) / 10;
}

function writeStoredWeather(entry: StoredWeather): void {
  try {
    localStorage.setItem(WEATHER_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // localStorage может быть недоступен (private mode, quota) — не критично
  }
}

function readStoredWeather(): StoredWeather | null {
  try {
    const raw = localStorage.getItem(WEATHER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredWeather;
    if (!parsed || typeof parsed !== 'object' || !parsed.data) return null;
    if (typeof parsed.data.tempF !== 'number' || typeof parsed.data.humidity !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Получить геолокацию пользователя
 */
function getUserLocation(): Promise<{ lat: number; lon: number } | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      // Десятая доля градуса (~10 км): влажности и UV этого хватает, а точный
      // адрес человека стороннему сервису знать незачем.
      (pos) =>
        resolve({
          lat: Math.round(pos.coords.latitude * 10) / 10,
          lon: Math.round(pos.coords.longitude * 10) / 10,
        }),
      () => resolve(null),
      { timeout: 8000, maximumAge: 300000 },
    );
  });
}

/**
 * Получить текущие погодные данные для dew point анализа и UV index.
 *
 * Priority:
 * 1. In-memory кэш (TTL ~1 час) — повторных запросов к API нет
 * 2. Open-Meteo API по геолокации (если разрешено) → сохраняется в кэш и localStorage
 * 3. Последняя сохранённая погода из localStorage (offline / сетевая ошибка)
 * 4. Сезонная оценка (isEstimated: true, включая сезонный UV по широте/месяцу)
 *
 * Возвращает null только если useSeasonalFallback = false и данных нет.
 */
export async function getCurrentWeatherData(
  useSeasonalFallback = true,
): Promise<WeatherData | null> {
  // 1. In-memory кэш
  if (memoryCache && Date.now() - memoryCache.savedAt < WEATHER_CACHE_TTL_MS) {
    return memoryCache.data;
  }

  // 2. Геолокация + API. Не успели за WEATHER_WAIT_MS — идём дальше, а поздний
  // ответ ляжет в кэш и достанется следующему разбору.
  let location: { lat: number; lon: number } | null = null;
  const loadLive = async (): Promise<WeatherData | null> => {
    location = await getUserLocation();
    if (!location) return null;
    const apiData = await fetchWeatherFromApi(location.lat, location.lon);
    if (apiData) {
      memoryCache = { data: apiData, savedAt: Date.now() };
      writeStoredWeather({ data: apiData, lat: location.lat, savedAt: Date.now() });
    }
    return apiData;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const live = await Promise.race([
    loadLive(),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), WEATHER_WAIT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
  if (live) return live;

  // 3. Offline fallback — последняя сохранённая погода (включая uvIndex)
  const stored = readStoredWeather();
  if (stored) {
    memoryCache = { data: stored.data, savedAt: Date.now() };
    return stored.data;
  }

  // 4. Сезонная оценка (winter default + сезонный UV)
  if (useSeasonalFallback) {
    const month = new Date().getMonth();
    const tempF = month >= 11 || month <= 2 ? 35 : month >= 6 && month <= 8 ? 75 : 55;
    const humidity = month >= 11 || month <= 2 ? 65 : month >= 6 && month <= 8 ? 75 : 60;
    const dewPointAnalysis = analyzeDewPoint(tempF, humidity);
    // Если геолокация была получена, но API упал — используем реальную
    // широту; иначе широта по умолчанию
    const uvLatitude = (location as { lat: number } | null)?.lat ?? DEFAULT_FALLBACK_LATITUDE;

    const fallback: WeatherData = {
      tempF,
      tempC: ((tempF - 32) * 5) / 9,
      humidity,
      dewPoint: dewPointAnalysis.currentDewPoint,
      dewPointAnalysis,
      source: 'seasonal_estimate',
      uvIndex: estimateSeasonalUvIndex(uvLatitude),
      isEstimated: true,
    };
    // Кэшируем сезонный фолбэк в памяти, чтобы при отказе геолокации/сети
    // повторные разборы и переключение категории не висели по 5–6 секунд.
    memoryCache = { data: fallback, savedAt: Date.now() };
    return fallback;
  }

  return null;
}

/**
 * Удобный доступ к текущему UV index.
 *
 * Использует общий кэш weatherService: не делает повторных запросов к API
 * и не запрашивает геолокацию заново.
 *
 * @returns { value, estimated } — estimated=true при сезонной оценке;
 *          null если UV index получить невозможно (useSeasonalFallback
 *          отключён и нет ни API, ни кэша).
 */
export async function getUvIndex(): Promise<{ value: number; estimated: boolean } | null> {
  const weather = await getCurrentWeatherData(true);
  if (!weather || typeof weather.uvIndex !== 'number' || !Number.isFinite(weather.uvIndex)) {
    return null;
  }
  return { value: weather.uvIndex, estimated: weather.isEstimated === true };
}

/**
 * Синхронная версия — возвращает сезонную оценку без API call.
 * Используется когда async не возможен.
 */
export function getSeasonalWeatherSync(): WeatherData {
  const month = new Date().getMonth();
  const tempF = month >= 11 || month <= 2 ? 35 : month >= 6 && month <= 8 ? 75 : 55;
  const humidity = month >= 11 || month <= 2 ? 65 : month >= 6 && month <= 8 ? 75 : 60;
  const dewPointAnalysis = analyzeDewPoint(tempF, humidity);

  return {
    tempF,
    tempC: ((tempF - 32) * 5) / 9,
    humidity,
    dewPoint: dewPointAnalysis.currentDewPoint,
    dewPointAnalysis,
    source: 'seasonal_estimate',
    uvIndex: estimateSeasonalUvIndex(DEFAULT_FALLBACK_LATITUDE),
    isEstimated: true,
  };
}
