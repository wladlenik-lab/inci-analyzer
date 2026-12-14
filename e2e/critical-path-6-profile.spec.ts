import { test, expect } from '@playwright/test';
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
    await expect(page.locator('text=/Мой профиль кожи/i')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('text=/Что-то пошло не так/i')).toHaveCount(0);
    // Чипы проблем рендерятся пустым списком, а не падением.
    await expect(page.getByRole('button', { name: /добавить/i }).first()).toBeVisible();
  });

  test('should display profile sections (skin + hair forms, no notifications tab)', async ({
    page,
  }) => {
    await page.goto('/profile');

    // Main sections (the Notifications section was removed — no assert for it)
    await expect(page.locator('text=/Мой профиль кожи/i')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('text=/Мой профиль волос/i')).toBeVisible();
    // Stage 5: secondary settings live behind a progressive disclosure summary.
    await page.getByTestId('profile-preferences').locator('summary').click();
    await expect(page.locator('text=/Настройки анализа/i')).toBeVisible();
    await expect(page.locator('text=/Внешний вид/i')).toBeVisible();
  });

  test('skin form: skin type select exposes all options', async ({ page }) => {
    await page.goto('/profile');

    // Open the skin type Radix select (trigger shows the current value)
    await expect(page.getByText('Нормальная').first()).toBeVisible({ timeout: 8000 });
    await page.getByText('Нормальная').first().click();

    // Options are rendered in the portal listbox
    await expect(page.getByText('Сухая', { exact: true })).toBeVisible();
    await expect(page.getByText('Жирная', { exact: true })).toBeVisible();
    await expect(page.getByText('Комбинированная', { exact: true })).toBeVisible();

    // Pick "Жирная" — the change is persisted by the real updateProfile flow
    await page.getByText('Жирная', { exact: true }).click();

    await expect(async () => {
      const skinType = await page.evaluate(() => {
        const raw = localStorage.getItem('inci-analyzer-storage');
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed?.state?.profile?.skinType ?? null;
      });
      expect(skinType).toBe('oily');
    }).toPass({ timeout: 5000 });
  });

  test('hair form: hair type select works', async ({ page }) => {
    await page.goto('/profile');

    await expect(page.locator('text=/Мой профиль волос/i')).toBeVisible({ timeout: 8000 });
    // Open the collapsed hair questionnaire before interacting with its select.
    await page.getByTestId('hair-profile-details').locator('summary').click();
    // Open the hair type select via its row (label «Тип волос» + combobox trigger)
    const hairRow = page
      .locator('div', { has: page.getByText('Тип волос', { exact: true }) })
      .filter({ has: page.locator('button[role="combobox"]') })
      .last();
    await hairRow.locator('button[role="combobox"]').click();

    await expect(page.getByText('Прямые', { exact: true })).toBeVisible();
    await expect(page.getByText('Волнистые', { exact: true })).toBeVisible();
    await expect(page.getByText('Кудрявые', { exact: true })).toBeVisible();
  });

  test('should toggle dark mode', async ({ page }) => {
    await page.goto('/profile');

    // Theme picker lives inside the progressive settings group.
    await page.getByTestId('profile-preferences').locator('summary').click();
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
    const allergies = page.getByTestId('profile-allergies');
    await expect(allergies).toBeVisible({ timeout: 8000 });
    await page.getByLabel('Добавить аллергию').fill('Fragrance');
    await allergies.getByRole('button', { name: 'Добавить' }).click();
    await expect(allergies.getByText('Fragrance')).toBeVisible();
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
