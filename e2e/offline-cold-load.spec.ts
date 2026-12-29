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
/** Данные, которые офлайн читаются из кэша сервис-воркера. */
const OFFLINE_DATA = ['/data/ingredient-knowledge.json.gz', '/data/products-packed.json.gz'];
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
 * (`/data/*.json.gz`) намеренно исключены из precache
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

/**
 * База CosIng лежит в IndexedDB уже разобранной: её скачивает первый визит, ещё
 * до того, как сервис-воркер возьмёт страницу под контроль. Сначала смотрим
 * список баз: open() несуществующей создал бы пустую и помешал приложению.
 */
async function cosingIsStored(page: import('@playwright/test').Page): Promise<boolean> {
  return page.evaluate(async () => {
    const name = 'inci-cosing-cache';
    if (!(await indexedDB.databases()).some((db) => db.name === name)) return false;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const stored = await new Promise<number>((resolve) => {
      if (!db.objectStoreNames.contains('decoded')) return resolve(0);
      const request = db.transaction('decoded').objectStore('decoded').count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(0);
    });
    db.close();
    return stored > 0;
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

    // Пока воркер не взял страницу под контроль, запросы идут мимо его кэша.
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
        timeout: 60_000,
      })
      .toBe(true);

    // Не «подождали секунду», а доказали: воркер активен И данные уже в кэше.
    // Датасеты не в precache и сохраняются при первом использовании, поэтому
    // проходим экраны, которым они нужны.
    await page.goto(`${ORIGIN}/match`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('match-mode-find')).toBeVisible({ timeout: 20_000 });
    // Уйти с экрана раньше, чем каталог докачался, значит оборвать загрузку.
    await expect
      .poll(() => cachedPaths(page), { timeout: 60_000 })
      .toEqual(expect.arrayContaining(OFFLINE_DATA));
    await page.goto(`${ORIGIN}/ingredient/Niacinamide`, { waitUntil: 'domcontentloaded' });
    await waitForAppBoot(page);
    await expect(page.locator('h1').first()).toContainText(/niacinamide|ниацинамид/i, {
      timeout: 20_000,
    });
    await page.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' });
    await waitForAppBoot(page);

    await expect
      .poll(
        async () => {
          const paths = await cachedPaths(page);
          const has = (re: RegExp) => paths.some((p) => re.test(p));
          return (
            has(/\/index\.html$/) &&
            has(/\/assets\/index-[^/]+\.js$/) &&
            OFFLINE_DATA.every((dataset) => paths.includes(dataset)) &&
            (await cosingIsStored(page))
          );
        },
        {
          timeout: 120_000,
          message: 'JSON-датасеты и shell не попали в кэш — офлайн был бы лотереей',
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
