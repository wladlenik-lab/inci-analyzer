import { test, expect } from '@playwright/test';

const STORAGE_BOOTSTRAP = {
  state: {
    onboardingCompleted: true,
    privacyAccepted: true,
    privacyVersion: '1.0',
    privacyAcceptedDate: new Date().toISOString(),
    profile: { language: 'ru', skinType: 'normal', concerns: [] },
    history: [],
    cosmeticBag: [],
    scenarios: [],
    activeScenarioId: null,
  },
};

test.describe('Critical Path 4: Smart Cosmetic Bag', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate((bootstrap) => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify(bootstrap));
    }, STORAGE_BOOTSTRAP);
    await page.reload();
    await page.goto('/cosmeticbag');
  });

  test('should load cosmetic bag screen with scenario switcher', async ({ page }) => {
    await expect(page.getByTestId('scenario-switcher')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('cosmetic-bag-wizard')).toBeVisible();
  });

  test('should show AM, PM and Products tabs', async ({ page }) => {
    await expect(page.getByText('Утро')).toBeVisible();
    await expect(page.getByText('Вечер')).toBeVisible();
    await expect(page.getByText('Все')).toBeVisible();
  });

  test('should open and close routine wizard', async ({ page }) => {
    await page.getByTestId('cosmetic-bag-wizard').click();
    await expect(page.getByRole('heading', { name: 'Подобрать рутину' })).toBeVisible();
    await page.getByTestId('routine-wizard-close').click();
    await expect(page.getByTestId('routine-wizard-close')).toHaveCount(0);
  });

  test('should add wizard placeholders without duplicating on second run', async ({ page }) => {
    await page.getByTestId('cosmetic-bag-wizard').click();
    await page.getByText('Увлажнение').click();
    await page.getByTestId('routine-wizard-add').click();

    await expect(page.getByTestId('routine-wizard-add')).toHaveCount(0, { timeout: 5000 });

    const countAfterFirst = await page.evaluate(() => {
      const raw = localStorage.getItem('inci-analyzer-storage');
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.state?.cosmeticBag?.length ?? 0;
    });
    expect(countAfterFirst).toBeGreaterThan(0);

    await page.getByTestId('cosmetic-bag-wizard').click();
    await page.getByText('Увлажнение').click();
    await page.getByTestId('routine-wizard-add').click();

    const countAfterSecond = await page.evaluate(() => {
      const raw = localStorage.getItem('inci-analyzer-storage');
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.state?.cosmeticBag?.length ?? 0;
    });
    expect(countAfterSecond).toBe(countAfterFirst);
  });

  test('should create a new routine scenario', async ({ page }) => {
    await page.getByTestId('scenario-create').click();
    await page.locator('[data-testid="scenario-switcher"] input').fill('Летняя');
    await page.locator('[data-testid="scenario-switcher"] button[aria-label="Добавить"], [data-testid="scenario-switcher"] button[aria-label="Add"]').click();

    await expect(page.getByText('Летняя')).toBeVisible();
  });

  test('should clear cosmetic bag after confirmation', async ({ page }) => {
    page.on('dialog', (dialog) => dialog.accept());

    await page.getByTestId('cosmetic-bag-wizard').click();
    await page.getByText('Увлажнение').click();
    await page.getByTestId('routine-wizard-add').click();

    await expect(page.getByTestId('cosmetic-bag-clear')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('cosmetic-bag-clear').click();

    const count = await page.evaluate(() => {
      const raw = localStorage.getItem('inci-analyzer-storage');
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.state?.cosmeticBag?.length ?? -1;
    });
    expect(count).toBe(0);
  });
});
