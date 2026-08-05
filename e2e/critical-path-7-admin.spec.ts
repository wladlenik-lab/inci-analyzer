import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { seedAppState, baseSeedState, waitForAppBoot } from './helpers';

/**
 * The admin gate (RequireAuth adminOnly + AdminScreen) checks store fields
 * `isAuthenticated` / `account.isAdmin`. Neither is persisted (partialize in
 * appStore.ts excludes them) — they are restored at boot from the Supabase
 * session (App.tsx restoreSession → onLogin → hydrateFromBackend). Seeding
 * them into `inci-analyzer-storage` therefore has no effect; instead we mock
 * the Supabase backend at the network edge (same approach as
 * guest-to-user-migration.spec.ts) and seed a real supabase-js session.
 */

const SUPABASE_URL = 'https://aruqajvwpilrwnhihpgh.supabase.co';
const USER_ID = 'e2e-admin-user';
const EMAIL = 'admin@test.com';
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

function mockSupabaseBackend(page: Page, options: { isAdmin: boolean }): Promise<unknown[]> {
  const { isAdmin } = options;
  const profileRow = {
    id: 1,
    user_id: USER_ID,
    email: EMAIL,
    skin_type: 'normal',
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
    cosmetic_bag: [],
    routine_cards: [],
    is_premium: true,
    is_admin: isAdmin,
    auth_provider: 'email',
    created_at: '2024-01-01T00:00:00Z',
    updated_at: new Date().toISOString(),
  };

  return Promise.all([
    // Token refresh (only hit if the seeded session nears expiry — be safe).
    page.route(`${SUPABASE_URL}/auth/v1/token**`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token: ACCESS_TOKEN,
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          refresh_token: 'e2e-fake-refresh-token',
          user: MOCK_USER,
        }),
      });
    }),

    // supabase.auth.getUser() during hydrateFromBackend / loadProfile.
    page.route(`${SUPABASE_URL}/auth/v1/user**`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_USER),
      });
    }),

    page.route(`${SUPABASE_URL}/auth/v1/logout**`, async (route) => {
      await route.fulfill({ status: 204, body: '' });
    }),

    page.route(`${SUPABASE_URL}/rest/v1/user_profiles**`, async (route) => {
      const request = route.request();
      const method = request.method();
      const url = request.url();

      // Writes (profile sync / premium toggle) — accept silently.
      if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
        await route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
        return;
      }

      // Admin dashboard user list: select=user_id,email,...&order=...&limit=...
      if (url.includes('user_id%2C') || url.includes('user_id,')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Content-Range': '0-0/*' },
          body: JSON.stringify([profileRow]),
        });
        return;
      }

      // Account lookup (.maybeSingle): select=id,is_premium,is_admin,...
      if (url.includes('is_admin')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Content-Range': '0-0/*' },
          body: JSON.stringify([
            {
              id: profileRow.id,
              is_premium: profileRow.is_premium,
              is_admin: profileRow.is_admin,
              created_at: profileRow.created_at,
              auth_provider: profileRow.auth_provider,
            },
          ]),
        });
        return;
      }

      // Full profile row (.single() expects a bare object).
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Content-Range': '0-0/*' },
        body: JSON.stringify(profileRow),
      });
    }),
  ]);
}

/**
 * Boots the app as a logged-in user whose profile row carries `is_admin`.
 * Logs in through the REAL login form against the mocked backend (same path
 * the green guest-to-user-migration spec exercises): supabase-js persists the
 * session itself and the app runs onLogin → hydrateFromBackend. Hand-writing
 * the sb-*-auth-token key and reloading proved unreliable (the session was
 * not picked up), the form flow is deterministic.
 * Resolves once hydrateFromBackend populated store.account (the is_admin
 * account lookup is the last Supabase call before set({ account })).
 */
async function loginAs(page: Page, isAdmin: boolean): Promise<void> {
  await mockSupabaseBackend(page, { isAdmin });
  await seedAppState(page, baseSeedState());

  await page.goto('/login');
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', 'testpassword123');

  await Promise.all([
    page.waitForResponse(
      (resp) => resp.url().includes('/rest/v1/user_profiles') && resp.url().includes('is_admin'),
      { timeout: 15000 },
    ),
    page.click('button[type="submit"]'),
  ]);

  // Successful login redirects to home; store.account is populated by now.
  await page.waitForURL(/\/$|\/#/, { timeout: 10000 });
  await waitForAppBoot(page);
}

/**
 * Navigates to /admin INSIDE the SPA (history API + popstate), without a full
 * page load. A hard navigation would race App.tsx restoreSession: RequireAuth
 * sees isAuthenticated=false for a moment and bounces to /login even though
 * the Supabase session is persisted (see the product-bug note in the report).
 */
async function gotoAdminSpa(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.history.pushState({}, '', '/admin');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

test.describe('Critical Path 7: Admin Panel', () => {
  test('should display admin dashboard with stats', async ({ page }) => {
    await loginAs(page, true);
    await gotoAdminSpa(page);

    // Check admin panel loads
    await expect(page.locator('text=Админ-панель')).toBeVisible({ timeout: 10000 });

    // Check stat cards. «Пользователи» appears 3× (tab button, stat card
    // label, table header) — use role-scoped / .first() locators to stay
    // strict-mode safe.
    await expect(page.getByRole('button', { name: 'Пользователи' })).toBeVisible();
    await expect(page.locator('text=Premium').first()).toBeVisible();
    await expect(page.locator('text=Анализов').first()).toBeVisible();
    await expect(page.locator('text=Сегодня').first()).toBeVisible();
  });

  test('should redirect non-admin user to home', async ({ page }) => {
    await loginAs(page, false);
    await gotoAdminSpa(page);

    // Should redirect to home
    await expect(page).toHaveURL('/', { timeout: 10000 });
  });
});
