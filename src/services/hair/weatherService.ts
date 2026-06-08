/**
 * Weather Service — получение текущей погоды для dew point анализа
 *
 * Использует Open-Meteo API (бесплатно, без API key):
 * https://open-meteo.com/
 *
 * Flow:
 * 1. Запрашиваем геолокацию пользователя (если разрешено)
 * 2. Запрашиваем текущую температуру и влажность по координатам
 * 3. Конвертируем °C → °F и возвращаем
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
}

const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';

/**
 * Получить текущую погоду через Open-Meteo API
 */
async function fetchWeatherFromApi(lat: number, lon: number): Promise<WeatherData | null> {
  try {
    const url = `${OPEN_METEO_URL}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m`;
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) return null;

    const data = await res.json();
    const tempC = data.current?.temperature_2m;
    const humidity = data.current?.relative_humidity_2m;

    if (typeof tempC !== 'number' || typeof humidity !== 'number') return null;

    const tempF = (tempC * 9 / 5) + 32;
    const dewPointAnalysis = analyzeDewPoint(tempF, humidity);

    return {
      tempF,
      tempC,
      humidity,
      dewPoint: dewPointAnalysis.currentDewPoint,
      dewPointAnalysis,
      source: 'api',
    };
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
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => resolve(null),
      { timeout: 8000, maximumAge: 300000 }
    );
  });
}

/**
 * Получить текущие погодные данные для dew point анализа.
 *
 * Priority:
 * 1. Open-Meteo API по геолокации (если разрешено)
 * 2. Сезонная оценка по умолчанию (без API call)
 *
 * Возвращает null если пользователь отключил геолокацию и seasonal estimate
 * не нужна (можно определить по source === 'none').
 */
export async function getCurrentWeatherData(
  useSeasonalFallback = true
): Promise<WeatherData | null> {
  // Пробуем геолокацию + API
  const location = await getUserLocation();
  if (location) {
    const apiData = await fetchWeatherFromApi(location.lat, location.lon);
    if (apiData) return apiData;
  }

  // Fallback — сезонная оценка (winter default)
  if (useSeasonalFallback) {
    const month = new Date().getMonth();
    const tempF = month >= 11 || month <= 2 ? 35 : month >= 6 && month <= 8 ? 75 : 55;
    const humidity = month >= 11 || month <= 2 ? 65 : month >= 6 && month <= 8 ? 75 : 60;
    const dewPointAnalysis = analyzeDewPoint(tempF, humidity);

    return {
      tempF,
      tempC: (tempF - 32) * 5 / 9,
      humidity,
      dewPoint: dewPointAnalysis.currentDewPoint,
      dewPointAnalysis,
      source: 'seasonal_estimate',
    };
  }

  return null;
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
    tempC: (tempF - 32) * 5 / 9,
    humidity,
    dewPoint: dewPointAnalysis.currentDewPoint,
    dewPointAnalysis,
    source: 'seasonal_estimate',
  };
}
