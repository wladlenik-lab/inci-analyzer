/**
 * Offline cold-load на ПРОДАКШЕН-сборке.
 *
 * Почему отдельный файл и отдельный сервер: сервис-воркер регистрируется только
 * в production (`main.tsx`), а dev-сервер его не отдаёт вовсе. Поэтому прежняя
 * offline-спека в critical-path-8 могла проверить только баннер «нет сети» —
 * живой кэш (workbox precache) она не касалась, и «холодная загрузка офлайн»
 * оставалась непроверенной.
 *
 * Здесь всё честно:
 *   1) поднимаем `vite preview` на собранном dist (если dist нет — собираем);
 *   2) ждём АКТИВАЦИИ воркера и наполнения precache, а не «надеяемся, что успело»;
 *   3) режем сеть и перезагружаем страницу, а затем идём в ленивые маршруты —
 *      туда, где офлайн рвётся чаще всего: импорт чанка маршрута и JSON базы
 *      знаний, который вообще не ходит в сеть только если закеширован.
 *
 * Только Chromium: на WebKit `context.setOffline()` не рассылает событие
 * `offline`, и проверка превратилась бы в лотерею (тот же вывод уже зафиксирован
 * в critical-path-8). Событийную часть там же и покрывает баннер-тест.
 */
import { test, expect } from '@playwright/test';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { baseSeedState, PERSIST_VERSION, waitForAppBoot } from './helpers';

/**
 * Порт привязан к PID воркера, а НЕ фиксирован. Раньше при живом порту 4173
 * тест переиспользовал чужой `vite preview`: он мог быть поднят от прошлой
 * сборки и отдавать старый `index.html` с уже несуществующими чанками
 * (падение «Failed to fetch dynamically imported module: …cosing-data-….js»
 * в полном прогоне 23.10.2026). Свой порт у каждого прогона убирает класс.
 */
const PORT = 4300 + (process.pid % 500);
const ORIGIN = `http://localhost:${PORT}`;
const VITE_BIN = path.resolve(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
const DIST_INDEX = path.resolve(process.cwd(), 'dist', 'index.html');
const DIST_ASSETS = path.resolve(process.cwd(), 'dist', 'assets');
/**
 * Данные лежат в двух копиях: воркер тянет cosing-compiled-*.js, а main-thread
 * fallback — cosing-data-*.js (manualChunks), плюс ingredient-knowledge-*.js
 * у каждого своя. В обычном визите приложение грузит только один путь, но
 * офлайн должно пережить падение/таймаут воркера и уйти в fallback. Поэтому
 * перед офлайн-фазой прогреваем ОБЕ копии и требуем их в кэше — иначе тест
 * зависит от того, какой путь выберет загрузчик под нагрузкой.
 */
const DATA_CHUNKS_PATTERN = /^(?:cosing-(?:data|compiled)|ingredient-knowledge)-[^/]+\.js$/;
/** Считаем ПОСЛЕ beforeAll: на чистом checkout dist ещё может не существовать. */
function dataChunks(): string[] {
  return existsSync(DIST_ASSETS)
    ? readdirSync(DIST_ASSETS).filter((n) => DATA_CHUNKS_PATTERN.test(n))
    : [];
}
const ERROR_BOUNDARY_COPY = /что-то пошло не так/i;

let server: ChildProcess | undefined;

function newestMtime(dir: string): number {
  let newest = 0;
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) newest = Math.max(newest, newestMtime(p));
    else if (/\.(ts|tsx|css|json|html)$/.test(name)) newest = Math.max(newest, st.mtimeMs);
  }
  return newest;
}

/**
 * dist старше исходников — значит спека меряла бы прошлый бандл и молчала об
 * этом. Пересобираем, а не доверяем времени прогрева веб-сервера.
 */
function distIsStale(): boolean {
  if (!existsSync(DIST_INDEX)) return true;
  const built = statSync(DIST_INDEX).mtimeMs;
  const sources = Math.max(
    newestMtime(path.resolve(process.cwd(), 'src')),
    statSync(path.resolve(process.cwd(), 'index.html')).mtimeMs,
    statSync(path.resolve(process.cwd(), 'vite.config.ts')).mtimeMs,
  );
  return sources > built;
}

async function portIsUp(): Promise<boolean> {
  try {
    const res = await fetch(`${ORIGIN}/index.html`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForPort(limitMs: number): Promise<void> {
  const deadline = Date.now() + limitMs;
  while (Date.now() < deadline) {
    if (await portIsUp()) return;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`vite preview так и не отдал ${ORIGIN}`);
}

/**
 * Пути, реально лежащие в кэшах воркера. Важно: тяжёлые датасеты
 * (cosing-data/cosing-compiled) намеренно исключены из precache
 * (`globIgnores` в vite.config.ts) и кэшируются runtime при первом
 * использовании. Поэтому смотрим ВСЕ кэши, а не только precache.
 */
async function cachedPaths(page: import('@playwright/test').Page): Promise<string[]> {
  return page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const out: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) out.push(new URL(request.url).pathname);
    }
    return out;
  });
}

test.describe('Offline cold-load (production precache)', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'offline-навигация через сервис-воркер проверяется на одном движке (WebKit не шлёт событие offline)',
  );

  // Сборка + прогрев кэша — это минуты, а не секунды.
  test.setTimeout(600_000);

  test.beforeAll(async () => {
    // Собранный и свежий dist — условие осмысленности теста. В CI задача E2E
    // идёт без сборки, поэтому собираем сами; молча «скипнуть» значит оставить
    // фичу непроверенной, поэтому здесь мы падаем с внятным сообщением.
    if (distIsStale()) {
      // vite напрямую (не через npm): без оболочки, одна и та же команда на
      // Windows и Linux.
      const built = spawnSync(process.execPath, [VITE_BIN, 'build'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 540_000,
      });
      if (built.status !== 0) {
        throw new Error(
          `не удалось собрать production-бандл: ${String(built.stderr ?? '').slice(-2000)}`,
        );
      }
    }
    expect(existsSync(DIST_INDEX)).toBe(true);

    // Порт уникален для прогона: переиспользование чужого preview от прошлой
    // сборки давало старый index.html и 404 на новые чанки. Поэтому всегда свой
    // сервер и явная ошибка, если порт всё-таки занят (strictPort).
    server = spawn(
      process.execPath,
      [VITE_BIN, 'preview', '--port', String(PORT), '--strictPort'],
      { cwd: process.cwd(), stdio: 'ignore', env: process.env },
    );
    server.on('error', (error) => {
      throw new Error(`vite preview не стартовал: ${error.message}`);
    });
    await waitForPort(120_000);
  });

  test.afterAll(() => {
    server?.kill();
    server = undefined;
  });

  test('после визита в сети приложение полностью открывается без сети', async ({
    page,
    context,
  }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (error) => consoleErrors.push(error.message));

    // Сид в localStorage до бутстрапа: иначе zustand перетирает его своим
    // пустым состоянием (см. комментарий в e2e/helpers.ts). Ключ повторяется
    // литералом намеренно: addInitScript сериализует только тело функции и
    // один аргумент, замыкания на константы из Node в странице нет.
    await page.addInitScript(
      (payload) => localStorage.setItem('inci-analyzer-storage', JSON.stringify(payload)),
      { state: baseSeedState(), version: PERSIST_VERSION },
    );

    await page.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' });
    await waitForAppBoot(page);
    // Без сида приложение уезжает в онбординг, и офлайн-проверка стала бы
    // проверкой заглушки. Пути на старте — только '/', иначе тест пустой.
    expect(new URL(page.url()).pathname, 'сид не применился — приложение ушло из «/»').toBe('/');

    // Не «подождали секунду», а доказали: воркер активен И данные уже в кэше.
    // Тяжёлые датасеты не в precache (globIgnores) и кэшируются runtime, причём
    // в двух копиях: cosing-compiled-*.js — путь воркера, cosing-data-*.js —
    // main-thread fallback. Обычный визит грузит только один путь; офлайн же
    // обязан пережить падение/таймаут воркера. Реальный флейк 23.10.2026: сеть
    // резали, пока 5,6-МБ чанк ещё качался, воркер офлайн уходил в fallback и
    // падал на никогда не скачанном втором чанке.
    await page.goto(`${ORIGIN}/match`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('match-mode-find')).toBeVisible({ timeout: 20_000 });
    await page.goto(`${ORIGIN}/ingredient/Niacinamide`, { waitUntil: 'domcontentloaded' });
    await waitForAppBoot(page);
    await expect(page.locator('h1').first()).toContainText(/niacinamide|ниацинамид/i, {
      timeout: 20_000,
    });
    await page.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' });
    await waitForAppBoot(page);

    // Догружаем вторую копию данных через страницу: fetch идёт через SW и
    // попадает в runtime-кэш так же, как при реальном fallback.
    const files = dataChunks();
    expect(files.length, 'в dist нет ни одного чанка данных — сборка не та').toBeGreaterThanOrEqual(
      3,
    );
    await page.evaluate(async (list: string[]) => {
      await Promise.all(
        list.map((file) => fetch(`/assets/${file}`).then((r) => (r.ok ? r.arrayBuffer() : null))),
      );
    }, files);

    await expect
      .poll(
        async () => {
          const paths = await cachedPaths(page);
          const has = (re: RegExp) => paths.some((p) => re.test(p));
          return (
            has(/\/index\.html$/) &&
            has(/\/assets\/index-[^/]+\.js$/) &&
            has(/\/assets\/cosing-data-[^/]+\.js$/) &&
            has(/\/assets\/cosing-compiled-[^/]+\.js$/) &&
            has(/\/assets\/ingredient-knowledge-[^/]+\.js$/)
          );
        },
        {
          timeout: 120_000,
          message: 'данные обоих путей не попали в кэш — офлайн был бы лотереей',
        },
      )
      .toBe(true);

    const cached = await cachedPaths(page);
    // 107 записей precache + runtime-датасеты; нижняя граница — чтобы тест не
    // трескался от лишнего чанка, но ловил сломанный glob (пустой кэш).
    expect(cached.length, 'кэш воркера подозрительно пуст').toBeGreaterThanOrEqual(40);

    await context.setOffline(true);
    expect(
      await page.evaluate(() => navigator.onLine),
      'сеть не отрезана — тест стал бы пустым',
    ).toBe(false);

    // 1) Холодная перезагрузка корня: shell + главный бандл из кэша.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForAppBoot(page);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'История' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(ERROR_BOUNDARY_COPY);
    // Воркер реально контролирует страницу — значит ответ пришёл из кэша.
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    // Честность UI: сеть отрезана и приложение это говорит.
    await expect(page.getByText(/Нет сети|офлайн-режиме/i)).toBeVisible({ timeout: 10_000 });

    // 2) Ленивый маршрут: чанк «Мэтча» тоже обязан лежать в precache.
    await page.goto(`${ORIGIN}/match`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('match-mode-find')).toBeVisible({ timeout: 20_000 });

    // 3) Страница вещества: ленивый чанк + JSON базы знаний (5+ МБ) офлайн.
    await page.goto(`${ORIGIN}/ingredient/Niacinamide`, { waitUntil: 'domcontentloaded' });
    await waitForAppBoot(page);
    await expect(page.locator('h1').first()).toContainText(/niacinamide|ниацинамид/i, {
      timeout: 20_000,
    });

    await expect(page.locator('body')).not.toContainText(ERROR_BOUNDARY_COPY);
    expect(consoleErrors, `страница падала офлайн: ${consoleErrors.join(' | ')}`).toEqual([]);

    await context.setOffline(false);
  });
});
