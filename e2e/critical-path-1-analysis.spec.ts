import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

test.describe('Critical Path 1: Text Analysis', () => {
  test.beforeEach(async ({ page }) => {
    // Seed onboarding-completed state (versioned envelope, race-proof).
    await seedAppState(page, baseSeedState());
  });

  test('should analyze text and show result with Niacinamide', async ({ page }) => {
    // Navigate to home screen
    await page.goto('/');

    // Select universal analysis
    await page.click('text=Универсальный анализ');

    // Wait for input screen
    await expect(page.locator('textarea')).toBeVisible();

    // Insert test text
    const testText = 'Aqua, Glycerin, Niacinamide, Panthenol, Hyaluronic Acid';
    await page.fill('textarea', testText);

    // Click analyze button
    await page.click('text=АНАЛИЗИРОВАТЬ СОСТАВ');

    // Wait for result screen
    await expect(page.locator('text=Анализ состава')).toBeVisible({ timeout: 30000 });

    // Expand ingredients list (narrative redesign v3: «Полный состав · N компонентов»)
    await page.click('button:has-text("Полный состав")');

    // Check that Niacinamide is in the ingredient list. The narrative result
    // screen renders the INCI name in several places (promise chips, actives
    // rows, expanded list), so pin the expanded-list entry and use .first()
    // to avoid a strict-mode violation.
    await expect(page.getByText('NIACINAMIDE', { exact: true }).first()).toBeVisible();

    // Check that the hero verdict block is displayed («Итог для вас» label).
    await expect(page.getByText('Итог для вас')).toBeVisible();
  });

  /**
   * Блок «Также вам может подойти». Отдельные сценарии на вход и на каждый
   * выход: проверка «тап открыл разбор» и «тап открыл Мэтч» в одном тесте
   * заставила бы второй зависеть от back-навигации по SPA, а это как раз то,
   * что ломается молча.
   */
  const openSerumAnalysis = async (page: import('@playwright/test').Page) => {
    await page.goto('/');
    await page.click('text=Универсальный анализ');
    await expect(page.locator('textarea')).toBeVisible();
    await page.fill(
      'textarea',
      'Aqua, Niacinamide, Zinc PCA, Panthenol, Glycerin, Xanthan Gum, Phenoxyethanol',
    );
    await page.click('text=АНАЛИЗИРОВАТЬ СОСТАВ');
    await expect(page.getByTestId('also-like')).toBeVisible({ timeout: 30000 });
  };

  test('после разбора предлагает похожие средства и открывает их разбор', async ({ page }) => {
    await openSerumAnalysis(page);

    const items = page.locator('[data-testid^="also-like-item-"]');
    expect(await items.count(), 'на полке сывороток достаточно похожих').toBeGreaterThanOrEqual(2);

    const firstId = (await items.first().getAttribute('data-testid'))?.replace(
      'also-like-item-',
      '',
    );
    expect(firstId).toBeTruthy();
    await items.first().click();

    // Тап по карточке — разбор ЭТОГО средства из каталога. id вида `obf:880…`
    // едет в адресе процент-кодированным (так делает navigate + encodeURIComponent
    // в экране), поэтому сравниваем именно закодированное значение.
    await expect(page).toHaveURL(new RegExp(`src=match&id=${encodeURIComponent(firstId!)}`));
    await expect(page.locator('text=Анализ состава')).toBeVisible({ timeout: 30000 });
  });

  test('«Посмотреть ещё» ведёт в «Мэтч» с той же полкой', async ({ page }) => {
    await openSerumAnalysis(page);

    await page.getByTestId('also-like-see-more').click();
    await expect(page).toHaveURL(/\/match\?/);
    await expect(page).toHaveURL(/cat=serum/);
    await expect(page.getByTestId('match-search-results')).toBeVisible({ timeout: 30000 });
  });

  test('разбор балла в UI складывается в показанный итог', async ({ page }) => {
    await page.goto('/');
    await page.click('text=Универсальный анализ');
    await expect(page.locator('textarea')).toBeVisible();
    await page.fill('textarea', 'Aqua, Glycerin, Niacinamide 5%, Panthenol, Phenoxyethanol');
    await page.click('text=АНАЛИЗИРОВАТЬ СОСТАВ');
    await expect(page.locator('text=Анализ состава')).toBeVisible({ timeout: 30000 });

    // Вода fall-back'ится в legacy-ветку, где тоже считается разбор.
    await page.click('button:has-text("Профиль средства")');
    await expect(page.getByTestId('narrative-score-math-title')).toBeVisible();

    const values = page.locator('[data-testid="narrative-score-part-value"]');
    const count = await values.count();
    expect(count).toBeGreaterThan(1);

    let sum = 0;
    for (let i = 0; i < count; i++) {
      const raw = (await values.nth(i).innerText()).trim();
      const minus = raw.startsWith('−') || raw.startsWith('-');
      const num = parseFloat(raw.replace(/[^\d.]/g, ''));
      expect(Number.isFinite(num), `в строке «${raw}» нет числа`).toBe(true);
      sum += minus ? -num : num;
    }

    const totalText = await page.locator('[data-testid="narrative-score-parts-total"]').innerText();
    const shown = parseInt(totalText, 10);
    expect(Number.isFinite(shown), `итог не разобран: «${totalText}»`).toBe(true);
    // Полоски могут расходиться с целым итогом не больше чем на своё
    // округление (0.1 на строку): иначе обещание «как сложился балл» снова
    // станет пустым звуком.
    expect(Math.abs(sum - shown), `Σ=${sum.toFixed(1)} против итога ${shown}`).toBeLessThanOrEqual(
      0.1 * count + 0.05,
    );
  });

  // Регресс дефекта «имя реестра вместо INCI»: COSING хранит в поле name и
  // химические синонимы («2-Phenoxyethanol», «Benzoic acid, 2-hydroxy-»). Их
  // нельзя показывать человеку, и по такому имени переставал находиться запись
  // в карте — ингредиент, который база знает, штрафовался как «без данных».
  test('синонимы реестра не показываются вместо INCI и не штрафуются как «без данных»', async ({
    page,
  }) => {
    await page.goto('/');
    await page.click('text=Универсальный анализ');
    await expect(page.locator('textarea')).toBeVisible();
    await page.fill(
      'textarea',
      'Aqua, Glycerin, Niacinamide, Salicylic Acid, Panthenol, Phenoxyethanol, Chlorphenesin',
    );
    await page.click('text=АНАЛИЗИРОВАТЬ СОСТАВ');
    await expect(page.locator('text=Анализ состава')).toBeVisible({ timeout: 30000 });

    await page.click('button:has-text("Профиль средства")');
    await expect(page.getByTestId('narrative-score-math-title')).toBeVisible();
    // Ни один из семи компонентов не остался неизвестным базе.
    await expect(page.locator('text=Компоненты без данных в базе')).toHaveCount(0);

    await page.click('button:has-text("Полный состав")');
    await expect(page.getByText('PHENOXYETHANOL', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('SALICYLIC ACID', { exact: true }).first()).toBeVisible();
    await expect(page.locator('text=2-Phenoxyethanol')).toHaveCount(0);
    await expect(page.locator('text=Benzoic acid, 2-hydroxy-')).toHaveCount(0);
    await expect(page.locator('text=Chlorophenoxy')).toHaveCount(0);
  });
});
