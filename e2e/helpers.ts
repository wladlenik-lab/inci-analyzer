import type { Page } from '@playwright/test';

/**
 * Shared e2e helpers: deterministic seeding of the zustand-persisted store.
 *
 * Why the seed must land BEFORE boot: the store uses `skipHydration` + a
 * debounced (300ms) localStorage writer. Writing the seed AFTER the app has
 * booted leaves the in-memory state empty, and the next debounced persist write
 * overwrites the injected payload — so a `setItem → reload → poll` scheme races
 * and intermittently loses the seed (the flaky critical-path-2/8/onboarding
 * `seedAppState` timeouts). Instead we register an addInitScript that plants
 * the payload before any app code runs, so zustand rehydrates it and the store's
 * own writes then MATCH it. Guarded on "storage empty" so later navigations
 * never reset in-test changes.
 */

export const STORAGE_KEY = 'inci-analyzer-storage';
export const PERSIST_VERSION = 7;

/** Minimal v5-compatible seed state; spread `overrides` on top. */
export function baseSeedState(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    onboardingCompleted: true,
    privacyAccepted: true,
    privacyVersion: '1.0',
    privacyAcceptedDate: new Date().toISOString(),
    profile: { language: 'ru' },
    history: [],
    ...overrides,
  };
}

/** Runs in-page: the seed counts as alive when onboardingCompleted survived. */
function seedAlive(): boolean {
  const raw = localStorage.getItem('inci-analyzer-storage');
  try {
    return raw ? JSON.parse(raw)?.state?.onboardingCompleted === true : false;
  } catch {
    return false;
  }
}

/**
 * Обрывает запросы к сторонним хостам, от которых не зависит ни одно assertion.
 *
 * Зачем: `page.goto()` по умолчанию ждёт события `load`, а его задерживают все
 * подресурсы — включая Telegram Mini App SDK в index.html. Когда telegram.org
 * недоступен, запрос отваливается только по TCP-таймауту (замер: ~21 с), и тесты
 * с несколькими навигациями упирались в лимит 60 с с ошибкой «page.goto timeout»,
 * хотя приложение было целиком рабочим. Доступность чужого хоста не должна
 * решать исход нашего прогона.
 */
export async function blockThirdPartyHosts(page: Page): Promise<void> {
  await page.route('https://telegram.org/**', (route) => route.abort());
}

/** Waits until the app finished booting (routes render only after hydration). */
export async function waitForAppBoot(page: Page): Promise<void> {
  // 30с, а не 15: под полной параллельной нагрузкой (6 проектов × тяжёлый
  // CPU-разбор) гидрация Firefox выходила за 15с, и падал не продукт, а сид —
  // «page.waitForFunction Timeout 15000ms» в onboarding-and-analysis 24.10.2026.
  await page.waitForFunction(() => !!document.querySelector('h1'), undefined, {
    timeout: 30000,
  });
}

/**
 * Seeds the persisted app state deterministically by planting the payload in
 * localStorage BEFORE the first navigation (see file header), then boots and
 * verifies the seed survived hydration.
 */
export async function seedAppState(page: Page, state: Record<string, unknown>): Promise<void> {
  const envelope = { state, version: PERSIST_VERSION };

  // Plant the seed BEFORE every navigation so zustand rehydrates it and the
  // store's debounced writes then match it. Unconditional (overwrite): some
  // specs warm localStorage in a beforeEach (goto → clear → reload leaves the
  // app's own default there), so a "only if empty" guard would skip planting
  // and the real seed would never land. Every full navigation re-applies the
  // seed; SPA route changes do not re-run init scripts, so in-test state built
  // after the last goto survives.
  await page.addInitScript((data) => {
    localStorage.setItem('inci-analyzer-storage', JSON.stringify(data));
  }, envelope);

  await blockThirdPartyHosts(page);
  await page.goto('/');
  await waitForAppBoot(page);
  // The seed must be reflected in the (re)written persisted payload.
  await page.waitForFunction(seedAlive, undefined, { timeout: 30000 });
}
