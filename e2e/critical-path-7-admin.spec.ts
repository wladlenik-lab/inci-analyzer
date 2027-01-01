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

/**
 * Хост берём из того же окружения, что читает приложение (и dev-сервер, который
 * поднимает Playwright): в CI `VITE_SUPABASE_URL` = placeholder, потому что
 * секрета в репозитории нет. Захардкоженный URL здесь означало бы, что моки
 * никогда не совпадают с реальными запросами: POST на placeholder не перехвачен,
 * DNS не резолвится, `signInWithPassword` падает, и 12 тестов краснеют с
 * «Нет соединения с сервером» — краснел мок, а не продукт (проверено 03.11.2026).
 */
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://aruqajvwpilrwnhihpgh.supabase.co';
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

/** Таблицы, которыми управляет панель: запись видна следующему чтению, как в базе. */
async function mockContentTables(page: Page) {
  const tables: Record<string, Map<string, Record<string, unknown>>> = {
    articles: new Map(),
    catalog_overrides: new Map(),
    app_notice: new Map(),
  };
  const key = { articles: 'id', catalog_overrides: 'product_id', app_notice: 'id' } as const;
  for (const [name, rows] of Object.entries(tables)) {
    await page.route(`${SUPABASE_URL}/rest/v1/${name}**`, async (route) => {
      const request = route.request();
      const reply = (status: number, body: unknown) =>
        route.fulfill({
          status,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
          body: JSON.stringify(body),
        });
      if (request.method() === 'GET') return reply(200, [...rows.values()]);
      const id = new URL(request.url()).searchParams.get(key[name as keyof typeof key])?.slice(3);
      if (request.method() === 'DELETE') {
        rows.delete(id ?? '');
        return reply(200, []);
      }
      if (request.method() === 'POST' || request.method() === 'PATCH') {
        const row = request.postDataJSON() as Record<string, unknown>;
        const rowId = id ?? String(row[key[name as keyof typeof key]]);
        rows.set(rowId, { ...rows.get(rowId), ...row, updated_at: new Date().toISOString() });
        return reply(201, []);
      }
      return route.fallback();
    });
  }
  return tables;
}

/**
 * Navigates to /admin INSIDE the SPA (history API + popstate), without a full
 * page load. A hard navigation would race App.tsx restoreSession: RequireAuth
 * sees isAuthenticated=false for a moment and bounces to /login even though
 * the Supabase session is persisted (see the product-bug note in the report).
 */
async function gotoAdminSpa(page: Page, path = '/admin'): Promise<void> {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test.describe('Critical Path 7: Admin Panel', () => {
  test('should display admin dashboard with stats', async ({ page }) => {
    await loginAs(page, true);
    await gotoAdminSpa(page);

    // Check admin panel loads
    await expect(page.locator('text=Админ-панель')).toBeVisible({ timeout: 10000 });

    // Проверяем по data-testid, а не по тексту: подписи переводятся.
    for (const tab of [
      'overview',
      'articles',
      'products',
      'users',
      'ingredients',
      'curation',
      'notice',
      'errors',
    ]) {
      await expect(page.getByTestId(`admin-tab-${tab}`)).toBeVisible();
    }

    // Обзор открывается первым.
    await expect(page.getByTestId('admin-tab-overview')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('admin-stat-users')).toBeVisible();
  });

  /**
   * Кнопка «Перепроверить очередь» — единственный путь, которым закрываются
   * устаревшие строки (45 строк при нуле работы, 23.10.2026). До этого теста
   * механизм был доказан только юнит-тестом и живым вызовом RPC, но не кликом
   * в настоящем браузере.
   */
  test('«Перепроверить очередь» убирает только покрытые строки', async ({ page }) => {
    const purged: string[][] = [];
    await page.route(`${SUPABASE_URL}/rest/v1/rpc/**`, async (route) => {
      const fn = route.request().url().split('/rpc/')[1] ?? '';
      const body = (route.request().postDataJSON?.() ?? {}) as { p_names?: string[] };
      const json = (payload: unknown) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(payload),
        });

      if (fn === 'admin_dashboard_stats') {
        return json([
          {
            total_users: 1,
            premium_users: 0,
            new_users_7d: 0,
            admins: 1,
            shared_analyses_7d: 0,
            queue_pending: 2,
            error_events_24h: 0,
          },
        ]);
      }
      if (fn === 'admin_search_users') {
        return json([
          {
            user_id: USER_ID,
            email: EMAIL,
            created_at: '2024-01-01T00:00:00Z',
            is_premium: true,
            is_admin: true,
            auth_provider: 'email',
          },
        ]);
      }
      if (fn === 'admin_list_verification_queue') {
        return json([
          { name: 'dextrin', count: 5, status: 'pending' },
          { name: 'zzz-not-real', count: 1, status: 'pending' },
        ]);
      }
      if (fn === 'admin_purge_verification_entries') {
        purged.push(body.p_names ?? []);
        return json(1);
      }
      return json([]);
    });

    await loginAs(page, true);
    await gotoAdminSpa(page);
    await page.getByTestId('admin-tab-ingredients').click();

    await expect(page.getByRole('checkbox', { name: 'dextrin' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'zzz-not-real' })).toBeVisible();

    // P3: покрытая строка помечена, а объём работы на вкладке — только реальные
    // строки (1 из 2), а не весь размер очереди.
    await expect(page.getByText('покрыто базой')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('admin-tab-ingredients')).toContainText('1');

    await page.getByRole('button', { name: 'Перепроверить очередь' }).click();

    // Реестр грузится в браузере (5,6 МБ), затем имена резолвятся — даём время.
    await expect.poll(() => purged.length, { timeout: 60_000 }).toBe(1);
    // Ключевое: в RPC ушёл только dextrin (он expert), неизвестное имя — нет.
    expect(purged[0]).toEqual(['dextrin']);
    await expect(page.getByText(/Убрано уже проверенных строк/)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('checkbox', { name: 'dextrin' })).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: 'zzz-not-real' })).toBeVisible();
    // Покрытых строк больше нет — маркер исчез вместе с ними.
    await expect(page.getByText('покрыто базой')).toHaveCount(0);
  });

  /** Правка в панели должна дойти до экранов, которые видит человек. */
  test('админ пишет статью, скрывает средство и включает объявление', async ({ page }) => {
    const tables = await mockContentTables(page);
    await loginAs(page, true);
    await gotoAdminSpa(page, '/admin?tab=articles');

    await page.getByTestId('admin-article-new').click();
    await expect(page.getByTestId('admin-article-problems')).toBeVisible();
    await page.getByTestId('admin-article-title').fill('Статья из панели');
    await page.getByLabel('Вступление').fill('Её написал администратор, без релиза.');
    await page.getByTestId('admin-article-text').fill('Первый абзац.\n\nВторой абзац.');
    await page.getByRole('button', { name: 'Опубликовать' }).click();
    await expect(page.getByTestId('admin-article-row').first()).toContainText('Статья из панели');
    expect([...tables.articles.values()][0]).toMatchObject({
      status: 'published',
      body: ['Первый абзац.', 'Второй абзац.'],
    });

    await page.getByTestId('admin-tab-products').click();
    await page.getByTestId('admin-products-catalog').click();
    await page.getByTestId('admin-catalog-search').fill('snail 96');
    const row = page.getByTestId('admin-catalog-row').first();
    await expect(row).toContainText(/snail/i);
    await row.getByRole('button', { name: 'Скрыть из каталога' }).click();
    await expect.poll(() => tables.catalog_overrides.size).toBe(1);
    const [hiddenId] = [...tables.catalog_overrides.keys()];

    await page.getByTestId('admin-tab-notice').click();
    await page.getByTestId('admin-notice-textRu').fill('Добавили 500 фото в каталог');
    await page.getByRole('button', { name: 'Показать всем' }).click();
    await expect.poll(() => tables.app_notice.size).toBe(1);

    await page.goto('/');
    const notice = page.getByTestId('app-notice');
    await expect(notice).toContainText('Добавили 500 фото');
    await notice.getByRole('button', { name: 'Закрыть' }).click();
    await expect(notice).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('home-universal-cta')).toBeVisible();
    await expect(notice).toHaveCount(0);

    // Скрытого средства больше нет ни в поиске, ни по прямой ссылке.
    await page.goto(`/product/${encodeURIComponent(hiddenId)}`);
    await expect(page.getByTestId('product-card-scroll')).toHaveCount(0);

    await page.goto('/tops?view=hype');
    const article = [...tables.articles.keys()][0];
    await page.goto(`/article/${encodeURIComponent(article)}`);
    await expect(page.getByRole('heading', { name: 'Статья из панели' })).toBeVisible();
    await expect(page.getByText('Второй абзац.')).toBeVisible();
  });

  /**
   * Прямой заход на /admin (hard navigation) — прежний продуктовый баг, о котором
   * этот файл писал в комментарии обходной путь: RequireAuth решал по
   * негидратированному стору и выкидывал админа на /login, хотя сессия была.
   */
  test('hard navigation to /admin keeps the admin in the panel', async ({ page }) => {
    await loginAs(page, true);
    await page.goto('/admin');

    await expect(page.getByTestId('admin-tab-users')).toBeVisible({ timeout: 20000 });
    expect(page.url()).toContain('/admin');
  });

  test('should redirect non-admin user to home', async ({ page }) => {
    await loginAs(page, false);
    await gotoAdminSpa(page);

    // Should redirect to home
    await expect(page).toHaveURL('/', { timeout: 10000 });
  });

  /**
   * Выход из аккаунта. Проверка живёт здесь, а не в critical-path-3, потому
   * что рабочий вход с сессией умеет только этот файл (`loginAs` над мок-
   * бэкендом): гостевой «выйти» не существует, а фейковый хелпер на два файла
   * означал бы два расходящихся мока. До 18.10.2026 кнопки выхода в приложении
   * не было вовсе — на чужом устройстве оставалось только удалить аккаунт.
   */
  test('выход из аккаунта возвращает гостевой экран и не удаляет аккаунт', async ({ page }) => {
    await loginAs(page, true);
    await page.goto('/profile');

    const logoutRow = page.getByRole('button', { name: /Выйти из аккаунта/ });
    await expect(logoutRow).toBeVisible({ timeout: 15000 });
    await logoutRow.click();

    await expect(page.getByText('Выйти из аккаунта?')).toBeVisible();
    await page.getByTestId('logout-confirm').click();

    // Сессия закрыта настоящим вызовом Supabase (мок отдаёт 204)…
    await expect(page.getByRole('button', { name: /Войти в аккаунт/ })).toBeVisible({
      timeout: 15000,
    });
    // …и вместе с аккаунтом исчезли действия над ним: гостю нечего удалять.
    await expect(page.getByRole('button', { name: /Выйти из аккаунта/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Удалить аккаунт/ })).toHaveCount(0);
  });

  /**
   * Проклик 18.10.2026: вкладка жила в `useState`, и F5 возвращал админа на
   * «Пользователей» — посреди разбора очереди средств это теряло место работы.
   * Проверка именно на перезагрузке (не на «назад»), потому что панель
   * перезагружается сама после части действий.
   */
  test('выбранная вкладка переживает перезагрузку страницы', async ({ page }) => {
    await loginAs(page, true);
    await gotoAdminSpa(page);
    await expect(page.getByTestId('admin-tab-users')).toBeVisible({ timeout: 20000 });

    await page.getByTestId('admin-tab-products').click();
    await expect(page).toHaveURL(/tab=products/);

    await page.reload();
    await expect(page.getByTestId('admin-tab-products')).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId('admin-tab-products')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('admin-tab-users')).toHaveAttribute('aria-pressed', 'false');
  });

  /**
   * Пять вкладок не влезают в 390 px — лента скроллится. Активная вкладка
   * обязана оказываться в поле зрения целиком: до правки 18.10.2026 админ видел
   * обрезанный край (замер: x = −104 у активной «Пользователи»).
   *
   * Почему заход по адресу, а не кликом: клик Playwright сам подматывает ленту
   * к элементу, и проверка начала бы засчитывать чужую прокрутку. При заходе
   * на /admin?tab=… в схеме в поле зрения может быть только то, что привёл
   * эффект самой панели, — это и есть проверяемое поведение.
   */
  test.describe('активная вкладка видна целиком на 390 px', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    for (const tab of ['users', 'ingredients', 'curation', 'products', 'errors']) {
      test(`?tab=${tab} — вкладка в зоне экрана`, async ({ page }) => {
        await loginAs(page, true);
        await gotoAdminSpa(page, `/admin?tab=${tab}`);
        await expect(page.getByTestId(`admin-tab-${tab}`)).toBeVisible({ timeout: 20000 });
        await expect(page.getByTestId(`admin-tab-${tab}`)).toHaveAttribute('aria-pressed', 'true');

        const box = await page.getByTestId(`admin-tab-${tab}`).boundingBox();
        expect(box, 'вкладка не отрендерена').toBeTruthy();
        const { width } = page.viewportSize()!;
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      });
    }
  });
});
