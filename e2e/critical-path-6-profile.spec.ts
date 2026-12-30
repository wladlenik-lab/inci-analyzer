import { test, expect, type Page } from '@playwright/test';
import { baseSeedState, blockThirdPartyHosts, seedAppState } from './helpers';

test.describe('Critical Path 6: Profile Screen', () => {
  test.beforeEach(async ({ page }) => {
    // Сторонние хосты не должны влиять на событие `load` (см. helpers).
    await blockThirdPartyHosts(page);
    // zustand persist hydrates asynchronously, so an early store write can
    // clobber a freshly seeded localStorage — seed → reload → verify, retry.
    for (let attempt = 0; attempt < 5; attempt++) {
      await page.goto('/');
      // Let this boot's hydration + persist writes settle first: a late async
      // write from the app would otherwise clobber the seed we set next.
      // Routes render only after hydration, so an <h1> means the boot finished.
      await page
        .waitForFunction(() => !!document.querySelector('h1'), undefined, { timeout: 30000 })
        .catch(() => {});
      await page.waitForTimeout(500);
      await page.evaluate(() => {
        localStorage.setItem(
          'inci-analyzer-storage',
          JSON.stringify({
            state: {
              onboardingCompleted: true,
              privacyAccepted: true,
              privacyVersion: '1.0',
              privacyAcceptedDate: new Date().toISOString(),
              profile: { language: 'ru', skinType: 'normal', concerns: [], theme: 'system' },
              history: [],
            },
            version: 5,
          }),
        );
      });
      await page.reload();
      await page.waitForTimeout(400);
      const survived = await page.evaluate(() => {
        const raw = localStorage.getItem('inci-analyzer-storage');
        try {
          return raw ? JSON.parse(raw)?.state?.onboardingCompleted === true : false;
        } catch {
          return false;
        }
      });
      if (survived) break;
    }
  });

  test('профиль не падает, если сохранённый profile беднее дефолтов', async ({ page }) => {
    // Слепую зону раньше не ловили по двум причинам: сид выше всегда отдаёт
    // `concerns: []`, а version 5 проходит через migrate, который мержит
    // DEFAULT_PROFILE. Но пользователь с записью ТЕКУЩЕЙ версии (гость, или
    // поле, добавленное без bumped версии) мимо migrate не идёт — и 08.10.2026
    // вкладка «Профиль» падала целиком на profile.concerns.map.
    await page.setViewportSize({ width: 390, height: 844 });
    await seedAppState(page, baseSeedState({ profile: { language: 'ru' } }));

    await page.goto('/profile');
    await expect(page.getByTestId('skin-profile-section')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('text=/Что-то пошло не так/i')).toHaveCount(0);
    // Незаполненное зовёт указать, а не падает.
    await expect(page.getByTestId('profile-row-concerns')).toContainText('Указать');
  });

  test('should display profile sections (skin + hair forms, no notifications tab)', async ({
    page,
  }) => {
    await page.goto('/profile');

    await expect(page.getByTestId('skin-profile-section')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('hair-profile-section')).toBeVisible();
    await expect(page.getByTestId('profile-preferences')).toBeVisible();
    await expect(page.getByText('Уведомления', { exact: true })).toHaveCount(0);
  });

  const answer = async (page: Page, question: string, value: string) => {
    await page.getByTestId(`profile-row-${question}`).click();
    await page.getByTestId(`profile-answer-${value}`).click();
    await page.getByTestId('profile-question-save').click();
    await expect(page.getByTestId('profile-question')).toHaveCount(0);
  };
  const stored = (page: Page, field: string) =>
    page.evaluate((key) => {
      const raw = localStorage.getItem('inci-analyzer-storage');
      return raw ? (JSON.parse(raw)?.state?.profile?.[key] ?? null) : null;
    }, field);

  test('тип кожи: все варианты на экране, ответ сохраняется', async ({ page }) => {
    await page.goto('/profile');
    await page.getByTestId('profile-row-skinType').click();
    for (const name of ['Нормальная', 'Сухая', 'Жирная', 'Комбинированная', 'Чувствительная'])
      await expect(
        page.getByTestId('profile-question').getByText(name, { exact: true }),
      ).toBeVisible();
    await page.keyboard.press('Escape');

    await answer(page, 'skinType', 'oily');
    await expect(page.getByTestId('profile-row-skinType')).toContainText('Жирная');
    await expect.poll(() => stored(page, 'skinType'), { timeout: 5000 }).toBe('oily');
  });

  test('волосы: тип открывает вопрос о завитке', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.getByTestId('profile-row-curlType')).toHaveCount(0);
    await answer(page, 'hairType', 'curly');
    await answer(page, 'curlType', '3b');
    await expect(page.getByTestId('profile-row-curlType')).toContainText('3B');
    await expect.poll(() => stored(page, 'curlType'), { timeout: 5000 }).toBe('3b');
  });

  test('should toggle dark mode', async ({ page }) => {
    await page.goto('/profile');

    // Find and click dark theme option
    await page.click('text=Тёмная');

    // Verify dark class is applied to html
    const hasDarkClass = await page.evaluate(() =>
      document.documentElement.classList.contains('dark'),
    );
    expect(hasDarkClass).toBe(true);
  });

  test('should open subscription plans modal', async ({ page }) => {
    await page.goto('/profile');

    // Click the subscription section card button (shows the tier label «Базовый»)
    await page.getByRole('button', { name: /Базовый/ }).click();

    // Plans modal shows the subscriptions title
    await expect(page.getByText('Подписки', { exact: true })).toBeVisible();
  });

  test('allergies editor persists a safety-critical allergy', async ({ page }) => {
    await page.goto('/profile');
    await page.getByTestId('profile-row-allergies').click();
    // «Добавить» не нажимаем: набранное всё равно должно сохраниться.
    await page.getByLabel('Добавить аллергию').fill('Fragrance');
    await page.getByTestId('profile-question-save').click();
    await expect(page.getByTestId('profile-row-allergies')).toContainText('Fragrance');
    await expect(async () => {
      const stored = await page.evaluate(() => {
        const raw = localStorage.getItem('inci-analyzer-storage');
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed?.state?.profile?.allergies ?? [];
      });
      expect(stored).toContain('Fragrance');
    }).toPass({ timeout: 5000 });
  });

  test('should redirect unauthenticated user from profile to onboarding', async ({ page }) => {
    // Clear any auth state. Clearing in the OLD page is racy: a late async
    // zustand persist write from the still-running document can restore the
    // envelope after removeItem but before the navigation commits. An
    // addInitScript wipe runs before any app code on the NEW document, so
    // the fresh boot deterministically starts un-onboarded.
    await page.evaluate(() => {
      localStorage.removeItem('user');
      localStorage.removeItem('inci-analyzer-storage');
    });
    await page.addInitScript(() => {
      localStorage.removeItem('user');
      localStorage.removeItem('inci-analyzer-storage');
    });

    await page.goto('/profile');

    // Should redirect to onboarding because onboardingCompleted is false
    await expect(page).toHaveURL(/\/onboarding/);
  });
});
