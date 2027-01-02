import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/** Критический путь 10: карточка компонента. */
test.describe('Critical Path 10: Ingredient Detail', () => {
  test.beforeEach(async ({ page }) => {
    await seedAppState(page, baseSeedState({ profile: { language: 'ru', skinType: 'normal' } }));
  });

  test('актив: текст, доза, цели и средства, где он есть', async ({ page }) => {
    await page.goto('/ingredient/Niacinamide');
    await expect(page.locator('h1')).toHaveText('Ниацинамид', { timeout: 20000 });
    await expect(page.getByTestId('ingredient-dose')).toContainText('2-5 %');
    await expect(page.getByRole('heading', { name: 'Как работает' })).toBeVisible();
    await expect(page.getByTestId('ingredient-goals')).toContainText('Поры');
    await page.getByTestId('ingredient-product').first().locator('button').first().click();
    await expect(page).toHaveURL(/\/product\//);
  });

  test('имя с пробелом и основа формулы: короткая справка', async ({ page }) => {
    await page.goto('/ingredient/Sodium%20Hyaluronate');
    await expect(page.locator('h1')).toHaveText('Гиалуронат натрия', { timeout: 20000 });
    await page.goto('/ingredient/Carbomer');
    await expect(page.getByTestId('ingredient-role')).toHaveText('Загуститель');
    await expect(page.getByRole('heading', { name: 'Как работает' })).toHaveCount(0);
  });

  test('ретинол при беременности запрещён прямо, а не «с осторожностью»', async ({ page }) => {
    await page.goto('/ingredient/Retinol');
    await expect(page.getByTestId('ingredient-important')).toContainText(
      'Во время беременности и кормления не используют',
      { timeout: 20000 },
    );
  });

  test('неизвестное имя честно не найдено', async ({ page }) => {
    await page.goto('/ingredient/UnknownMagicIngredient123');
    await expect(page.locator('h1')).toHaveText('Ингредиент не найден', { timeout: 20000 });
  });
});
