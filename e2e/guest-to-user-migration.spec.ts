import { test, expect } from '@playwright/test';
import { blockThirdPartyHosts, PERSIST_VERSION, waitForAppBoot } from './helpers';

/**
 * Guest → registered user migration.
 *
 * The old spec simulated the merge by hand-editing localStorage (white-box).
 * This version drives the REAL application flow end-to-end:
 *   1. guest adds a product through the AddProductModal UI;
 *   2. guest logs in through the LoginScreen form;
 *   3. supabase-js HTTP calls are intercepted at the network edge (page.route),
 *      so the real onLogin → hydrateFromBackend merge logic runs unmodified;
 *   4. the merged cosmetic bag must contain BOTH the guest product and the
 *      cloud product, and the cloud profile field (skinType) must win.
 *
 * No real Supabase backend is required.
 */

// Хост — из окружения, как его видит приложение (см. комментарий в
// critical-path-7-admin.spec.ts): иначе под CI-плейсхолдером моки не совпадают.
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://aruqajvwpilrwnhihpgh.supabase.co';
const USER_ID = 'e2e-user-0001';
const EMAIL = 'guest@example.com';
const ACCESS_TOKEN = 'e2e-fake-access-token';

const MOCK_USER = {
  id: USER_ID,
  aud: 'authenticated',
  role: 'authenticated',
  email: EMAIL,
  email_confirmed_at: '2024-01-01T00:00:00Z',
  phone: '',
  confirmed_at: '2024-01-01T00:00:00Z',
  last_sign_in_at: new Date().toISOString(),
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  identities: [],
  created_at: '2024-01-01T00:00:00Z',
  updated_at: new Date().toISOString(),
};

const MOCK_SESSION = {
  access_token: ACCESS_TOKEN,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: 'e2e-fake-refresh-token',
  user: MOCK_USER,
};

/** Cloud profile row: skin_type differs from guest's, bag has a cloud product. */
const MOCK_PROFILE_ROW = {
  id: 42,
  user_id: USER_ID,
  email: EMAIL,
  first_name: 'Cloud',
  last_name: 'User',
  skin_type: 'oily',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strict_mode: false,
  show_unknown_ingredients: true,
  concentration_unit: 'percent',
  show_conflicts: true,
  language: 'ru',
  theme: 'system',
  haptics: true,
  analysis_focus: null,
  // Устоявшийся облачный профиль: ревизия > 0 и осознанная персонализация.
  // Без этих полей приложение считает строку «нетронутой» (serverIsPristine,
  // бета-аудит 11.12.2026) и честно оставляет локальные данные гостя.
  revision: 3,
  personalized: true,
  cosmetic_bag: [
    {
      id: 'cloud-prod-1',
      name: 'Cloud Serum',
      productType: 'serum',
      timeOfDay: 'pm',
      ingredients: [{ name: 'Retinol' }],
      rawComposition: 'Aqua, Retinol',
      addedAt: '2024-01-01T00:00:00.000Z',
    },
  ],
  routine_cards: [],
  is_premium: false,
  is_admin: false,
  auth_provider: 'email',
  created_at: '2024-01-01T00:00:00Z',
  updated_at: new Date().toISOString(),
};

/** Intercept all Supabase auth/REST traffic with deterministic mocks. */
async function mockSupabaseBackend(page: import('@playwright/test').Page) {
  // Сторонние хосты не должны влиять на событие `load` (см. helpers).
  await blockThirdPartyHosts(page);
  await page.route(`${SUPABASE_URL}/auth/v1/token**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_SESSION),
    });
  });

  await page.route(`${SUPABASE_URL}/auth/v1/user**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_USER),
    });
  });

  await page.route(`${SUPABASE_URL}/auth/v1/logout**`, async (route) => {
    await route.fulfill({ status: 204, body: '' });
  });

  await page.route(`${SUPABASE_URL}/rest/v1/user_profiles**`, async (route) => {
    const request = route.request();
    const method = request.method();
    const url = request.url();

    // Writes (upsert/sync of the merged profile back to backend) — accept.
    if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
      await route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
      return;
    }

    // Account lookup: select=id,is_premium,is_admin,created_at,auth_provider
    if (url.includes('is_premium')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: MOCK_PROFILE_ROW.id,
            is_premium: false,
            is_admin: false,
            created_at: MOCK_PROFILE_ROW.created_at,
            auth_provider: 'email',
          },
        ]),
      });
      return;
    }

    // Profile row (.single() expects a bare object).
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Content-Range': '0-0/*' },
      body: JSON.stringify(MOCK_PROFILE_ROW),
    });
  });
}

test.describe('Guest to User Migration', () => {
  test('guest adds a product via UI, logs in, and the product survives the merge', async ({
    page,
  }) => {
    // 1. Guest state: no products yet, onboarding done.
    // Сид ставим ДО первой навигации (addInitScript), а не в уже загруженное
    // приложение: дебаунс-запись стора (300 мс) могла лечь ПОВЕРХ только что
    // записанного localStorage, и после reload приложение уходило в /onboarding
    // (детерминированно на Mobile Safari, 24.10.2026). Одноразовый флаг в
    // sessionStorage не даёт сиду перезаписывать состояние на следующих goto.
    const seed = {
      state: {
        onboardingCompleted: true,
        privacyAccepted: true,
        privacyVersion: '1.0',
        privacyAcceptedDate: new Date().toISOString(),
        profile: { language: 'ru', skinType: 'dry', concerns: [] },
        cosmeticBag: [],
        history: [],
      },
      // Версия конверта — текущая (PERSIST_VERSION), а не забытая «5».
      version: PERSIST_VERSION,
    };
    const seedAlive = () => {
      const raw = localStorage.getItem('inci-analyzer-storage');
      try {
        return raw ? JSON.parse(raw)?.state?.onboardingCompleted === true : false;
      } catch {
        return false;
      }
    };
    await page.addInitScript((data) => {
      if (sessionStorage.getItem('e2e-seed-once')) return;
      sessionStorage.setItem('e2e-seed-once', '1');
      localStorage.setItem('inci-analyzer-storage', JSON.stringify(data));
    }, seed);
    await blockThirdPartyHosts(page);
    await page.goto('/');
    await waitForAppBoot(page);
    // Auto-retrying verification that the seed survived hydration.
    await page.waitForFunction(seedAlive, undefined, { timeout: 30000 });
    expect(new URL(page.url()).pathname, 'сид не применился — ушли в онбординг').toBe('/');

    // Сид должен выжить reload уже как состояние самого приложения
    // (init-скрипт больше не сеет: одноразовый флаг в sessionStorage).
    await page.reload();
    await waitForAppBoot(page);
    await page.waitForFunction(seedAlive, undefined, { timeout: 30000 });
    expect(new URL(page.url()).pathname, 'после reload потеряли онбординг').toBe('/');

    // 2. Guest adds a product through the real AddProductModal UI.
    await page.goto('/cosmeticbag');
    await page.getByTestId('bag-tab-products').click();
    await page.getByTestId('bag-add-inline').click();

    await page.getByPlaceholder('Например: The Ordinary Niacinamide').fill('Guest Cream');
    await page
      .getByPlaceholder('Aqua, Niacinamide, Zinc PCA, Glycerin...')
      .fill('Aqua, Glycerin, Niacinamide, Panthenol, Phenoxyethanol');

    // One-tap flow: parse + add happen atomically on a single button;
    // variant A — the modal closes itself after saving.
    await page.getByTestId('add-product-submit').click();

    // The guest product is visible on the products tab.
    // Первый парсинг состава ждёт холодного декода COSING (~5.8МБ в воркере),
    // поэтому даём запас по времени — поток корректен, просто медленный на старте.
    // Скоуп на строку товара: успешный тост тоже содержит «Guest Cream».
    await expect(page.getByTestId('item-row').getByText('Guest Cream')).toBeVisible({
      timeout: 30000,
    });

    // 3. Mock the Supabase backend, then log in through the real login form.
    await mockSupabaseBackend(page);

    await page.goto('/login');
    await page.fill('input[type="email"]', EMAIL);
    await page.fill('input[type="password"]', 'testpassword123');
    await page.click('button[type="submit"]');

    // Successful login redirects to home (real onLogin → hydrateFromBackend ran).
    await page.waitForURL(/\/$|\/#/, { timeout: 10000 });

    // 4. Merged bag: guest product preserved AND cloud product added.
    await page.goto('/cosmeticbag');
    await page.getByTestId('bag-tab-products').click();
    await expect(page.getByTestId('item-row').getByText('Guest Cream')).toBeVisible({
      timeout: 8000,
    });
    await expect(page.getByTestId('item-row').getByText('Cloud Serum')).toBeVisible({
      timeout: 8000,
    });

    // Profile merge: backend wins for non-empty fields (cloud skinType 'oily').
    const mergedSkinType = await page.evaluate(() => {
      const raw = localStorage.getItem('inci-analyzer-storage');
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.state?.profile?.skinType ?? null;
    });
    expect(mergedSkinType).toBe('oily');

    // Guest stays authenticated after the merge. isAuthenticated itself is
    // not persisted (the Supabase session is the source of truth), so check
    // the supabase-js session key in localStorage.
    const hasSession = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'));
      if (!key) return false;
      try {
        const parsed = JSON.parse(localStorage.getItem(key) ?? '');
        return !!parsed?.access_token;
      } catch {
        return false;
      }
    });
    expect(hasSession).toBe(true);
  });
});
