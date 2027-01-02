import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/** Критический путь 9: раздел «Компоненты». */
test.describe('Critical Path 9: Components', () => {
  test.beforeEach(async ({ page }) => {
    await seedAppState(page, baseSeedState({ profile: { language: 'ru', skinType: 'normal' } }));
  });

  test('с главной в раздел: компонент дня, цели и группы', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('home-tool-glossary').click();
    await expect(page).toHaveURL(/\/search/);
    await expect(page.getByTestId('component-of-day')).toBeVisible({ timeout: 20000 });
    await page.getByTestId('components-goal-hydration').click();
    await expect(page.getByTestId('components-list')).toBeVisible();

    // Из карточки возвращаемся в тот же список.
    await page.getByTestId('ingredient-line').first().click();
    await expect(page.getByTestId('ingredient-card')).toBeVisible({ timeout: 20000 });
    await page.goBack();
    await expect(page.getByTestId('components-list')).toBeVisible();
  });

  test('поиск по-русски и по этикетке, пустой ответ честный', async ({ page }) => {
    await page.goto('/search');
    const field = page.getByTestId('components-search');
    await field.fill('пантенолом');
    await expect(page.getByTestId('ingredient-line').first()).toContainText('Пантенол', {
      timeout: 20000,
    });
    await field.fill('cetearyl');
    await expect(page.getByTestId('ingredient-line').first()).toBeVisible();
    await field.fill('экскаватор');
    await expect(page.getByTestId('search-empty')).toBeVisible();
  });
});
