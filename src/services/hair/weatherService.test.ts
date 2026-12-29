/**
 * Weather Service Tests
 *
 * Покрывает:
 * - парсинг ответа Open-Meteo с uv_index
 * - in-memory кэш (повторный вызов без повторного fetch, TTL ~1 час)
 * - offline fallback из localStorage при сетевой ошибке
 * - сезонный fallback UV (isEstimated: true) при полном отсутствии данных
 * - контракт getUvIndex()
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getCurrentWeatherData,
  getUvIndex,
  estimateSeasonalUvIndex,
  clearWeatherCache,
} from './weatherService';

const STORAGE_KEY = 'inci_weather_last';

type GeoSuccess = (pos: GeolocationPosition) => void;
type GeoError = (err: GeolocationPositionError) => void;

function mockGeolocation(lat = 55.75, lon = 37.61): void {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: vi.fn((success: GeoSuccess) =>
        success({ coords: { latitude: lat, longitude: lon } } as GeolocationPosition),
      ),
    },
  });
}

function mockGeolocationDenied(): void {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: vi.fn((_success: GeoSuccess, error?: GeoError) =>
        error?.({ code: 1, message: 'denied' } as GeolocationPositionError),
      ),
    },
  });
}

/** Валидный ответ Open-Meteo с current + hourly/daily uv_index */
function apiResponse(tempC: number, humidity: number, uv: number) {
  const hourKey = new Date().toISOString().slice(0, 13) + ':00';
  return {
    latitude: 55.75,
    longitude: 37.61,
    current: { time: hourKey, temperature_2m: tempC, relative_humidity_2m: humidity },
    hourly: { time: [hourKey], uv_index: [uv] },
    daily: { time: [hourKey.slice(0, 10)], uv_index: [Math.min(11, uv + 2)] },
  };
}

function mockFetchSuccess(payload: unknown): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    json: async () => payload,
  })) as ReturnType<typeof vi.fn>;
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function mockFetchNetworkError(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => {
    throw new TypeError('Failed to fetch');
  }) as ReturnType<typeof vi.fn>;
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('weatherService', () => {
  beforeEach(() => {
    clearWeatherCache();
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
    clearWeatherCache();
    localStorage.clear();
  });

  describe('парсинг ответа Open-Meteo', () => {
    it('парсит temperature, humidity и uv_index из ответа API', async () => {
      mockGeolocation();
      const fetchMock = mockFetchSuccess(apiResponse(20, 60, 6.4));

      const weather = await getCurrentWeatherData();

      expect(weather).not.toBeNull();
      expect(weather!.source).toBe('api');
      expect(weather!.tempC).toBe(20);
      expect(weather!.tempF).toBeCloseTo(68, 5);
      expect(weather!.humidity).toBe(60);
      expect(weather!.uvIndex).toBe(6.4);
      expect(weather!.isEstimated).toBeUndefined();

      // Запрос включает hourly и daily uv_index
      const requestedUrl = String(fetchMock.mock.calls[0][0]);
      expect(requestedUrl).toContain('hourly=uv_index');
      expect(requestedUrl).toContain('daily=uv_index');
      expect(requestedUrl).toContain('current=temperature_2m,relative_humidity_2m');
    });

    it('возвращает uvIndex=null если в ответе нет uv_index (старый формат)', async () => {
      mockGeolocation();
      mockFetchSuccess({
        current: { temperature_2m: 15, relative_humidity_2m: 50 },
      });

      const weather = await getCurrentWeatherData();

      expect(weather).not.toBeNull();
      expect(weather!.source).toBe('api');
      expect(weather!.uvIndex).toBeNull();
    });

    it('использует daily uv_index если hourly отсутствует', async () => {
      mockGeolocation();
      mockFetchSuccess({
        current: { temperature_2m: 25, relative_humidity_2m: 40 },
        daily: { uv_index: [8.2] },
      });

      const weather = await getCurrentWeatherData();

      expect(weather!.uvIndex).toBe(8.2);
    });

    it('null-час не маскирует соседнее валидное hourly-значение (не уходим в завышенный daily[0])', async () => {
      mockGeolocation();
      const pad = (n: number) => String(n).padStart(2, '0');
      const now = new Date();
      // Время в локальной таймзоне (формат Open-Meteo timezone=auto)
      const localTime = (offsetMin: number) => {
        const d = new Date(now.getTime() + offsetMin * 60000);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      };
      mockFetchSuccess({
        current: { time: localTime(0), temperature_2m: 20, relative_humidity_2m: 50 },
        hourly: {
          time: [localTime(-20), localTime(40)],
          uv_index: [3.5, null], // ближайший час — null, валидное значение дальше
        },
        daily: { uv_index: [9.0] },
      });

      const weather = await getCurrentWeatherData();

      expect(weather!.uvIndex).toBe(3.5);
    });

    it('если все hourly-значения null — fallback на daily[0]', async () => {
      mockGeolocation();
      const hourKey = new Date().toISOString().slice(0, 13) + ':00';
      mockFetchSuccess({
        current: { temperature_2m: 20, relative_humidity_2m: 50 },
        hourly: { time: [hourKey], uv_index: [null] },
        daily: { uv_index: [7.5] },
      });

      const weather = await getCurrentWeatherData();

      expect(weather!.uvIndex).toBe(7.5);
    });
  });

  describe('in-memory кэш', () => {
    it('повторный вызов отдаёт кэш без повторного fetch', async () => {
      mockGeolocation();
      const fetchMock = mockFetchSuccess(apiResponse(22, 65, 5.1));

      const first = await getCurrentWeatherData();
      const second = await getCurrentWeatherData();
      const uv = await getUvIndex();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      // Геолокация тоже запрашивается один раз — кэш переиспользуется
      expect(navigator.geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
      expect(second).toEqual(first);
      expect(uv).toEqual({ value: 5.1, estimated: false });
    });

    it('после истечения TTL (~1 час) делает новый запрос', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-08-04T10:00:00Z'));

      mockGeolocation();
      const fetchMock = mockFetchSuccess(apiResponse(21, 55, 4.0));

      await getCurrentWeatherData();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Ещё в пределах TTL — без нового запроса
      vi.setSystemTime(new Date('2026-08-04T10:59:00Z'));
      await getCurrentWeatherData();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // TTL истёк — новый запрос
      vi.setSystemTime(new Date('2026-08-04T11:01:00Z'));
      await getCurrentWeatherData();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('успешный fetch сохраняет погоду (включая uvIndex) в localStorage', async () => {
      mockGeolocation();
      mockFetchSuccess(apiResponse(20, 60, 6.4));

      await getCurrentWeatherData();

      const raw = localStorage.getItem(STORAGE_KEY);
      expect(raw).not.toBeNull();
      const stored = JSON.parse(raw!);
      expect(stored.data.uvIndex).toBe(6.4);
      expect(stored.lat).toBe(55.8);
    });
  });

  describe('offline fallback из localStorage', () => {
    it('при сетевой ошибке читает последнюю сохранённую погоду', async () => {
      mockGeolocation();

      // 1. Успешный запрос — погода (с uvIndex) уходит в localStorage
      mockFetchSuccess(apiResponse(18, 70, 3.3));
      const online = await getCurrentWeatherData();
      expect(online!.uvIndex).toBe(3.3);

      // 2. Сбрасываем in-memory кэш, сеть падает
      clearWeatherCache();
      const fetchMock = mockFetchNetworkError();

      const offline = await getCurrentWeatherData();

      expect(fetchMock).toHaveBeenCalledTimes(1); // запрос пробовали
      expect(offline).not.toBeNull();
      expect(offline!.uvIndex).toBe(3.3);
      expect(offline!.tempC).toBe(18);
      expect(offline!.humidity).toBe(70);
    });

    it('getUvIndex при сетевой ошибке отдаёт сохранённый uvIndex из localStorage', async () => {
      mockGeolocation();
      mockFetchSuccess(apiResponse(18, 70, 7.7));
      await getCurrentWeatherData();

      clearWeatherCache();
      mockFetchNetworkError();

      const uv = await getUvIndex();

      expect(uv).toEqual({ value: 7.7, estimated: false });
    });
  });

  describe('сезонный fallback UV', () => {
    it('при ошибке сети и пустом localStorage — сезонная оценка с isEstimated', async () => {
      mockGeolocation(10, 20); // низкая широта → высокий UV
      mockFetchNetworkError();

      const weather = await getCurrentWeatherData();

      expect(weather).not.toBeNull();
      expect(weather!.source).toBe('seasonal_estimate');
      expect(weather!.isEstimated).toBe(true);
      expect(typeof weather!.uvIndex).toBe('number');
      expect(weather!.uvIndex!).toBeGreaterThanOrEqual(0);
    });

    it('getUvIndex помечает сезонную оценку как estimated', async () => {
      mockGeolocationDenied();
      mockFetchNetworkError();

      const uv = await getUvIndex();

      expect(uv).not.toBeNull();
      expect(uv!.estimated).toBe(true);
      expect(Number.isFinite(uv!.value)).toBe(true);
    });
  });

  describe('estimateSeasonalUvIndex', () => {
    it('летом на экваторе UV высокий', () => {
      const uv = estimateSeasonalUvIndex(0, new Date(2026, 5, 21)); // июнь
      expect(uv).toBeGreaterThan(9);
    });

    it('зимой за полярным кругом UV низкий', () => {
      const uv = estimateSeasonalUvIndex(70, new Date(2026, 11, 21)); // декабрь
      expect(uv).toBeLessThan(2);
    });

    it('значения в пределах физически разумного диапазона', () => {
      for (let lat = -90; lat <= 90; lat += 15) {
        for (let month = 0; month < 12; month++) {
          const uv = estimateSeasonalUvIndex(lat, new Date(2026, month, 15));
          expect(uv).toBeGreaterThanOrEqual(0);
          expect(uv).toBeLessThanOrEqual(12);
        }
      }
    });
  });

  describe('таймаут запроса к Open-Meteo', () => {
    /**
     * Регрессия: роутер анализа ждёт погоду, а запрос к api.open-meteo.com шёл
     * без таймаута. На сетях, где хост недоступен, разбор зависал до TCP-таймаута
     * (десятки секунд) — в e2e это выглядело как «нажали Анализировать, ничего не
     * произошло». Проверяем, что запрос уходит с сигналом, обрывается и не держит
     * вызывающий код: дальше срабатывает сезонный фолбэк.
     */
    it('обрывает висящий запрос и не блокирует анализ', async () => {
      vi.useFakeTimers();
      mockGeolocation();
      const hanging = vi.fn(
        (_url: string, init?: { signal?: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      );
      vi.stubGlobal('fetch', hanging);

      const pending = getCurrentWeatherData();
      await vi.advanceTimersByTimeAsync(6000);
      const weather = await pending;

      expect(hanging).toHaveBeenCalledTimes(1);
      expect(hanging.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
      // Данные не получены — значит источник не API, а фолбэк, и вызов завершился.
      expect(weather?.source).not.toBe('api');
    });

    it('незамеченный запрос разрешения не вешает разбор, а поздний ответ пригодится', async () => {
      vi.useFakeTimers();
      const fetchMock = mockFetchSuccess(apiResponse(20, 50, 3));
      let allow: GeoSuccess = () => {};
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: { getCurrentPosition: vi.fn((success: GeoSuccess) => (allow = success)) },
      });
      const waiting = getCurrentWeatherData();
      await vi.advanceTimersByTimeAsync(4000);
      expect((await waiting)?.source).toBe('seasonal_estimate');

      allow({ coords: { latitude: 55.7558, longitude: 37.6173 } } as GeolocationPosition);
      await vi.advanceTimersByTimeAsync(0);
      vi.useRealTimers();
      expect((await getCurrentWeatherData())?.source).toBe('api');
      // Стороннему сервису уходит район, а не точный адрес.
      expect(String(fetchMock.mock.calls[0][0])).toContain('latitude=55.8&longitude=37.6&');
    });
  });
});
