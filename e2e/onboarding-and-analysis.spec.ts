import { test, expect, type Page } from '@playwright/test';
import { seedAppState, baseSeedState, waitForAppBoot, blockThirdPartyHosts } from './helpers';

/**
 * E2E Test Suite: Critical User Journeys for INCI Analyzer
 *
 * Covers:
 * 1. Onboarding completion
 * 2. Input → Analyze → Result flow
 * 3. Result screen elements and share button
 * 4. History persistence after save
 * 5. Navigation via BottomTabs
 * 6. Basic offline handling
 */

/** Full profile used by the suites that skip onboarding via a store seed. */
const FULL_PROFILE = {
  language: 'ru',
  skinType: 'normal',
  sensitivity: 'low',
  pregnancy: false,
  concerns: [],
  allergies: [],
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  theme: 'system',
  haptics: true,
};

/**
 * Click a product-type card on the subcategory screen and assert that the
 * app navigated to /input. Firefox intermittently swallows the card click
 * (the click lands on the button but the route does not change), so verify
 * the navigation explicitly and re-click once as a fallback.
 */
async function clickCategoryCard(page: Page, name: string): Promise<void> {
  // Scope by the card's exact heading text — a regex on the full accessible
  // name is ambiguous (e.g. /Крем/ also matches «Крем для глаз»). Note:
  // getByRole('button', { has }) does not apply the filter here, but
  // locator('button').filter({ has }) does (verified empirically).
  const card = page.locator('button').filter({
    has: page.getByRole('heading', { name, exact: true }),
  });
  await card.click();
  try {
    await expect(page).toHaveURL(/.*input/, { timeout: 5000 });
  } catch {
    await card.click();
    await expect(page).toHaveURL(/.*input/);
  }
}

/**
 * На Windows и Android у Chromium есть системное окно «Поделиться», и до
 * копирования дело не доходит. Здесь проверяется именно запасной путь.
 */
async function withoutNativeShare(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
}

test.describe('Onboarding & First Analysis', () => {
  test.beforeEach(async ({ page }) => {
    // До первой же навигации: этот beforeEach делает goto + reload ещё до сида,
    // а обе навигации ждут `load`. С живым telegram.org это стоило ~21 c на
    // каждую, и тесты «Face → Serum → результат» не доезжали до проверки.
    await blockThirdPartyHosts(page);
    // Clear localStorage so onboarding starts fresh
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test('completes onboarding and lands on home', async ({ page }) => {
    await page.goto('/');

    // The deck was reworked: slide-progress dots carry aria-labels like
    // «Далее 1»…«Далее 8», so the old click-by-text loop matched the dots
    // instead of the CTA. Skip straight to the consent slide instead — the
    // journey under test is consent + finish, not the slide count.
    await page.getByRole('button', { name: 'Пропустить' }).click();

    // Three consent checkboxes on the final slide (legal.acceptText /
    // legal.acceptMedical / legal.acceptDataTransfer).
    await page.getByText('Я прочитал(а) и принимаю').click();
    await page.getByText('Я понимаю, что анализ носит информационный характер').click();
    await page
      .getByText(
        'Я согласен(на) на обработку и (при входе в аккаунт) трансграничную передачу данных',
      )
      .click();

    // Final CTA is «Начать» (onboarding.start), not «Готово» anymore.
    await page.getByRole('button', { name: 'Начать' }).click();

    // Home is the root route '/' (there is no /home path) — onboarding done
    // means the router renders the home screen at the bare base URL.
    await expect(page).toHaveURL('/');
    await expect(page.locator('h1', { hasText: 'INCI Analyzer' })).toBeVisible();
  });

  test('navigates Face → Serum → inputs composition → gets result', async ({ page }) => {
    // Skip onboarding via a versioned, race-proof store seed.
    await seedAppState(page, baseSeedState({ profile: FULL_PROFILE }));

    // Tap Face category
    await page.locator('text=Лицо').first().click();
    await expect(page).toHaveURL(/.*subcategory/);

    // Tap Serum
    await clickCategoryCard(page, 'Сыворотка');

    // Type composition
    const textarea = page.locator('textarea').first();
    await textarea.fill('Water, Niacinamide, Hyaluronic Acid, Glycerin');

    // Click Analyze
    await page.locator('button:has-text("Анализировать")').click();

    // Result screen should appear
    await expect(page).toHaveURL(/.*result/, { timeout: 15000 });
    // «Анализ» appears in 3 elements on the result screen (h1, section h3,
    // score label) — scope to the h1 to stay strict-mode safe.
    await expect(page.locator('h1', { hasText: 'Анализ' })).toBeVisible();
    await expect(page.getByText('Сыворотка').first()).toBeVisible();
  });

  test('share button copies link to clipboard', async ({ page, context, browserName }) => {
    // Only Chromium implements the clipboard-read/clipboard-write permissions
    // in Playwright: WebKit AND Firefox reject context.grantPermissions with
    // "Unknown permission: clipboard-read/write", so the clipboard fallback
    // cannot be exercised there.
    test.skip(
      browserName !== 'chromium',
      `${browserName} has no clipboard permissions in Playwright`,
    );

    // Grant clipboard permissions
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await withoutNativeShare(page);

    await seedAppState(page, baseSeedState({ profile: FULL_PROFILE }));

    await page.locator('text=Лицо').first().click();
    await expect(page).toHaveURL(/.*subcategory/);
    await clickCategoryCard(page, 'Сыворотка');
    await page.locator('textarea').first().fill('Water, Retinol, Glycerin');
    await page.locator('button:has-text("Анализировать")').click();

    await expect(page).toHaveURL(/.*result/, { timeout: 15000 });

    // Click share
    const shareBtn = page.locator('button[aria-label="Поделиться анализом"]').first();
    await shareBtn.click();

    // If navigator.share unavailable, clipboard fallback should show toast.
    // Current product strings: 'Ссылка на полный анализ скопирована' /
    // 'Ссылка скопирована (доступен только предпросмотр)'.
    await expect(page.getByText(/скопирована/)).toBeVisible({ timeout: 5000 });

    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toContain('/analysis/');
  });

  test('saves analysis and persists in history', async ({ page }) => {
    await seedAppState(page, baseSeedState({ profile: FULL_PROFILE }));

    await page.locator('text=Лицо').first().click();
    await expect(page).toHaveURL(/.*subcategory/);
    await clickCategoryCard(page, 'Крем');
    await page.locator('textarea').first().fill('Water, Shea Butter, Dimethicone');
    await page.locator('button:has-text("Анализировать")').click();

    await expect(page).toHaveURL(/.*result/, { timeout: 15000 });

    // Stage 2: the result screen auto-saves; there is no separate Save button.
    // Wait for the persisted history metadata before navigating away.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            try {
              const raw = localStorage.getItem('inci-analyzer-storage');
              const parsed = raw ? JSON.parse(raw) : null;
              return parsed?.state?.historyMeta?.length ?? 0;
            } catch {
              return 0;
            }
          }),
        { timeout: 15_000 },
      )
      .toBeGreaterThan(0);

    // The redesigned result screen has no bottom tabs; go home directly.
    await page.goto('/');
    await expect(page).toHaveURL('/');

    // Go to history via visible navigation (DesktopSidebar / Home header link)
    await page
      .locator('button:visible')
      .filter({ hasText: /История|Вся история/ })
      .first()
      .click();
    await expect(page).toHaveURL(/.*history/);
    await expect(page.getByText(/Крем/).first()).toBeVisible();
  });

  test('bottom tabs navigate correctly', async ({ page }) => {
    await seedAppState(page, baseSeedState({ profile: FULL_PROFILE }));

    const tabs = [
      { label: 'Уход', url: '/cosmeticbag' },
      { label: 'Подбор', url: '/match' },
      { label: 'Топы', url: '/tops' },
      { label: 'Профиль', url: '/profile' },
      { label: 'Анализ', url: '/' },
    ];

    for (const tab of tabs) {
      // Desktop renders DesktopSidebar and hides BottomTabs (lg:hidden);
      // mobile renders BottomTabs and hides DesktopSidebar (hidden lg:flex).
      // Matching visible buttons verifies whichever primary nav chrome is active.
      const tabBtn = page
        .locator('button:visible')
        .filter({ hasText: new RegExp(`^${tab.label}$`) })
        .first();
      await expect(tabBtn).toBeVisible();
      await tabBtn.click();
      await expect(page).toHaveURL(new RegExp(`.*${tab.url.replace('/', '')}`));
    }
  });
});

test.describe('InputScreen edge cases', () => {
  test.beforeEach(async ({ page }) => {
    await seedAppState(page, baseSeedState({ profile: FULL_PROFILE }));

    await page.locator('text=Лицо').first().click();
    await expect(page).toHaveURL(/.*subcategory/);

    // Firefox intermittently swallows the Тонер card click (the click lands
    // but the route does not change — observed as the page staying on the
    // subcategory grid). clickCategoryCard asserts navigation and retries.
    await clickCategoryCard(page, 'Тонер');

    // Wait until the input screen actually rendered — otherwise slow boots
    // leave the tests clicking on the subcategory screen (seen on Firefox).
    await expect(page.locator('textarea').first()).toBeVisible({ timeout: 10000 });
  });

  test('paste button works when clipboard has text', async ({ page, context, browserName }) => {
    // Same limitation as the share test: Playwright's WebKit AND Firefox
    // reject grantPermissions for clipboard-read/clipboard-write with
    // "Unknown permission".
    test.skip(
      browserName !== 'chromium',
      `${browserName} has no clipboard permissions in Playwright`,
    );
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await withoutNativeShare(page);
    await page.evaluate(async () => {
      await navigator.clipboard.writeText('Water, Glycerin');
    });

    await page.locator('button:has-text("Вставить")').click();
    const textarea = page.locator('textarea').first();
    await expect(textarea).toHaveValue(/Water, Glycerin/);
  });

  test('analyze button disabled when textarea empty', async ({ page }) => {
    const btn = page.locator('button:has-text("Анализировать")').first();
    await expect(btn).toBeDisabled();
  });

  test('clear button empties textarea', async ({ page }) => {
    const textarea = page.locator('textarea').first();
    await textarea.fill('Water, Glycerin');
    await page.locator('button:has-text("Очистить")').click();
    await expect(textarea).toHaveValue('');
  });
});

test.describe('Offline handling', () => {
  test('shows offline banner when network is down', async ({ page }) => {
    await seedAppState(page, baseSeedState({ profile: FULL_PROFILE }));
    // Cutting the network mid-import crashes into the ErrorBoundary on slow
    // projects; make sure the app fully booted before going offline.
    await waitForAppBoot(page);

    // The webServer runs `npm run dev`, where the service worker is NOT
    // registered (main.tsx registers it only in PROD), so reloading while
    // offline fails with ERR_INTERNET_DISCONNECTED on every browser. The
    // OfflineBanner reacts to the `offline` event directly (useOnlineStatus),
    // so setOffline(true) alone is enough to surface it — no reload needed.
    await page.context().setOffline(true);

    // Actual banner copy: 'Нет сети — приложение работает в офлайн-режиме'.
    await expect(page.locator('text=Нет сети')).toBeVisible({ timeout: 10000 });

    await page.context().setOffline(false);
  });
});
