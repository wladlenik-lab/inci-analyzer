import { test, expect } from '@playwright/test';
import { baseSeedState, seedAppState } from './helpers';

const PEACH = `/product/${encodeURIComponent('seed:anua-peach-70-serum')}`;

/**
 * Карточка средства: балл состава и «Подходит мне?» — два разных ответа. Раньше
 * аллергику на отдушки разбор писал зелёное «Итог для вас: Подходит».
 */
test.describe('Critical Path 13: product card and personal fit', () => {
  test('an allergic person sees a high formula score and a clear "no"', async ({ page }) => {
    await seedAppState(
      page,
      baseSeedState({
        profile: {
          ...{ language: 'ru', skinType: 'dry', sensitivity: 'high', concerns: [] },
          ...{ allergies: ['Отдушка'], personalized: true },
        },
      }),
    );
    await page.goto(PEACH);
    const fit = page.getByTestId('assessment-fit');
    await expect(fit).toHaveAttribute('data-status', 'avoid', { timeout: 45000 });
    await expect(page.getByTestId('fit-alternatives')).toBeVisible({ timeout: 30000 });

    await fit.click();
    await expect(page.getByTestId('fit-details')).toContainText('Отдушка: ваш аллерген');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('fit-details')).toHaveCount(0);

    // Тот же ответ и в полном разборе, над оценкой формулы.
    await page.getByTestId('match-sheet-full-analysis').click();
    await expect(page.getByTestId('result-fit')).toHaveAttribute('data-status', 'avoid', {
      timeout: 45000,
    });
    await expect(page.getByText('Итог для вас')).toHaveCount(0);
  });

  test('four questions give an answer in place', async ({ page }) => {
    await seedAppState(page, baseSeedState());
    await page.goto(PEACH);
    await expect(page.getByTestId('assessment-fit')).toContainText('Пока не знаем', {
      timeout: 45000,
    });
    await page.getByRole('button', { name: 'Ответить на 4 вопроса' }).click();
    await page.getByRole('button', { name: 'Жирная' }).click();
    for (const question of ['fit-ask-second', 'fit-ask-pregnancy'])
      await page.getByTestId(question).getByRole('button', { name: 'Нет' }).click();
    await page.getByTestId('fit-questions-save').click();
    await expect(page.getByTestId('assessment-fit')).toHaveAttribute('data-status', 'good');
  });
});
