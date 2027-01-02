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
    await page.click('text=Разобрать состав');

    // Wait for result screen
    await expect(page.locator('text=Анализ состава')).toBeVisible({ timeout: 30000 });

    // Expand ingredients list (narrative redesign v3: «Полный состав · N компонентов»)
    await page.click('button:has-text("Полный состав")');

    // Check that Niacinamide is in the expanded full-INCI list (scope avoids
    // hidden duplicate mentions in collapsed narrative chips).
    await expect(
      page.getByTestId('result-full-inci').getByText('NIACINAMIDE', { exact: true }).first(),
    ).toBeVisible();

    // Check that the hero verdict block is displayed («Оценка состава» label).
    await expect(page.getByText('Оценка состава').first()).toBeVisible();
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
    await page.click('text=Разобрать состав');
    // Similar products live behind a progressive disclosure summary (Stage 2).
    await page.getByTestId('result-similar-details').locator('summary').click();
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
    await page.click('text=Разобрать состав');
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
    await page.click('text=Разобрать состав');
    await expect(page.locator('text=Анализ состава')).toBeVisible({ timeout: 30000 });

    await page.click('button:has-text("Профиль средства")');
    await expect(page.getByTestId('narrative-score-math-title')).toBeVisible();
    // Ни один из семи компонентов не остался неизвестным базе.
    await expect(page.locator('text=Компоненты без данных в базе')).toHaveCount(0);

    await page.click('button:has-text("Полный состав")');
    const fullInci = page.getByTestId('result-full-inci');
    await expect(fullInci.getByText('PHENOXYETHANOL', { exact: true }).first()).toBeVisible();
    await expect(fullInci.getByText('SALICYLIC ACID', { exact: true }).first()).toBeVisible();
    await expect(page.locator('text=2-Phenoxyethanol')).toHaveCount(0);
    await expect(page.locator('text=Benzoic acid, 2-hydroxy-')).toHaveCount(0);
    await expect(page.locator('text=Chlorophenoxy')).toHaveCount(0);
  });

  /**
   * Запрещённое в ЕС вещество (COSING Annex II) обязано быть видно в разборе.
   * Реестр отдаёт такие позиции с рейтингом good (рейтинг выводится из присутствия
   * в COSING), поэтому без отдельного сигнала крем с гидрохиноном звучал как
   * «смело в рутину». Поймано живым проходом по приложению 19.10.2026 — здесь
   * то же самое закреплено на постоянном проверочном прогоне по настоящему бандлу.
   */
  test('гидрохинон из Annex II получает карточку предупреждения', async ({ page }) => {
    await page.goto('/');
    await page.click('text=Универсальный анализ');
    await expect(page.locator('textarea')).toBeVisible();
    await page.fill('textarea', 'Aqua, Hydroquinone, Glycerin, Niacinamide, Panthenol');
    await page.click('text=Разобрать состав');
    await expect(page.getByText('Анализ состава')).toBeVisible({ timeout: 30000 });

    // На первом экране, без раскрытия блоков: вердикт и причина.
    await expect(page.getByText('Не рекомендовано').first()).toBeVisible();
    await expect(page.getByText('Запрещённый компонент').first()).toBeVisible();
    // «Формула чистая» на таком составе — ложь.
    await expect(page.getByText(/формула чистая/i)).toHaveCount(0);
    // Разбор балла обязан назвать причину потолка, а не спрятать её за общей
    // подписью «максимум 9,5 из 10» (живой прогон 19.10.2026).
    await page.click('button:has-text("профиль средства")');
    await expect(page.getByText(/Потолок: вещество запрещено в косметике ЕС/i)).toBeVisible();
  });

  /** Контроль: обычный состав карточку про запрет не получает. */
  test('обычный состав не помечается запрещённым', async ({ page }) => {
    await page.goto('/');
    await page.click('text=Универсальный анализ');
    await expect(page.locator('textarea')).toBeVisible();
    await page.fill('textarea', 'Aqua, Glycerin, Niacinamide, Panthenol, Sodium Hyaluronate');
    await page.click('text=Разобрать состав');
    await expect(page.getByText('Анализ состава')).toBeVisible({ timeout: 30000 });

    await expect(page.getByText(/Annex II/i)).toHaveCount(0);
  });

  /** Тип средства после F5 не сохраняется: он определяется по самому составу. */
  test('прямой заход на /input сразу разбирает состав', async ({ page }) => {
    await page.goto('/input');
    await expect(page.locator('textarea')).toBeVisible();
    await expect(page.getByTestId('input-type-picker')).toHaveValue('universal');
    await page.fill('textarea', 'Aqua, Glycerin, Niacinamide, Panthenol');
    await page.getByTestId('input-analyze').click();
    await expect(page).toHaveURL(/\/result/, { timeout: 30000 });
  });

  test('«Вставить» на главной разбирает состав из буфера, «назад» ведёт на главную', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'буфер обмена в Playwright есть только у Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/');
    await page.evaluate(() =>
      navigator.clipboard.writeText('Aqua, Glycerin, Niacinamide, Panthenol, Phenoxyethanol'),
    );
    await page.getByTestId('home-paste').click();
    await expect(page).toHaveURL(/\/result/, { timeout: 30000 });
    await page.getByTestId('result-back').click();
    await expect(page.getByTestId('home-universal-search')).toBeVisible();
  });

  test('сравнение открывается с главной и собирается из двух средств каталога', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByTestId('home-tool-compare').click();
    await expect(page.getByTestId('comparison-verdict')).toHaveCount(0);
    for (const [side, query] of [
      ['a', 'CeraVe'],
      ['b', 'Beauty of Joseon'],
    ]) {
      await page.getByTestId(`compare-slot-${side}`).click();
      await page.getByTestId('compare-search').fill(query);
      await page
        .getByTestId('compare-group-catalog')
        .getByTestId('compare-option')
        .first()
        .click({ timeout: 30000 });
      await expect(page.getByTestId('compare-picker')).toHaveCount(0);
    }
    // Оба выбраны: вывод появляется сам, отдельной кнопки «Сравнить» нет.
    await expect(page.getByTestId('comparison-verdict')).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('comparison-rows')).toBeVisible();
  });
});
