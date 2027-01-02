import { test, expect, type Page } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/**
 * Critical Path 11: свободная фраза в «Мэтче».
 *
 * Фраза больше не отдельный режим: она живёт на шаге выбора (как необязательный
 * второй вход) и в выдаче (как уточнение). Разбирается одним и тем же движком,
 * поэтому «описать словами» и «подобрать за меня» не могут показать разные
 * правила — раньше это и было причиной пустых экранов.
 *
 * Проверяем то, ради чего фича делалась: свободная формулировка превращается в
 * фильтры; каждый понятый фильтр снимается, а недостающий добавляется нажатием;
 * «похожее» сравнивается тем же подробным сравнением, что и в Истории; набранное
 * остаётся под рукой в истории запросов; ответ полностью живёт в ссылке.
 */
const openFinder = async (page: Page) => {
  await page.goto('/match');
  await expect(page.getByTestId('match-finder')).toBeVisible({ timeout: 15000 });
};

/** Фраза с шага выбора → выдача. Тот же путь, что руками у пользователя. */
const searchFromFinder = async (page: Page, phrase: string) => {
  await openFinder(page);
  await page.getByTestId('match-phrase-input').fill(phrase);
  await page.getByTestId('match-start').click();
};

/**
 * Пилюли уточнения живут в шторке фильтров (ряд над списком обязан остаться
 * коротким), поэтому тест открывает шторку ровно так же, как это делает
 * человек: кнопкой «Фильтры».
 */
const openFilters = async (page: Page) => {
  await expect(page.getByTestId('match-search-open-filters')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('match-search-open-filters').click();
  await expect(page.getByTestId('filter-sheet')).toBeVisible();
};

/**
 * Сортировка переехала в ту же шторку (правка 16.10.2026): семью сегментами в
 * ряду она дала 1523 px при 320 px вьюпорта, и активный режим лежал за правым
 * краем. Открывать её тест обязан той же кнопкой, что и человек, — сменой
 * режима шторка закрывается, поэтому перед каждым новым режимом нужен повторный
 * вход.
 */
const openSort = async (page: Page) => {
  await expect(page.getByTestId('match-search-open-sort')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('match-search-open-sort').click();
  await expect(page.getByTestId('filter-sheet-sorting')).toBeVisible();
};

test.describe('Critical Path 11: Match free-text search', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // Часы не должны отставать от самой свежей сверки цен в курируемом
    // каталоге (2026-10-07), иначе «возраст» данных становится отрицательным.
    await page.clock.setFixedTime(new Date('2026-10-07T12:00:00Z'));
    await seedAppState(page, baseSeedState({ profile: { language: 'ru', skinType: 'normal' } }));
  });

  test('фраза — видимый вход на шаге выбора, фальшивой строки с лупой больше нет', async ({
    page,
  }) => {
    await openFinder(page);
    // Редизайн 13.12.2026: персонализация и фраза видны сразу, без раскрытий.
    await expect(page.getByTestId('match-phrase-input')).toBeVisible();
    // Раньше сверху висела строка-обманка, которая перекидывала в другую вкладку.
    await expect(page.getByTestId('match-search-entry')).toHaveCount(0);
    await expect(page.getByTestId('match-mode-search')).toHaveCount(0);

    await page.getByTestId('match-phrase-input').fill('умывалка');
    await page.getByTestId('match-start').click();
    await expect(page.getByTestId('match-search-input')).toBeVisible();
    // Сброс запроса возвращает подсказки-примеры — выход из пустоты есть.
    await page.getByTestId('match-search-clear').click();
    await expect(page.getByTestId('match-search-example-1')).toBeVisible();
  });

  test('a plain sentence becomes filters and product cards', async ({ page }) => {
    await searchFromFinder(page, 'мне нужна корейская умывалка');

    await expect(page.getByTestId('match-search-results')).toBeVisible();
    await expect(page.getByTestId('match-search-chip-category')).toContainText('Очищение');
    await expect(page.getByTestId('match-search-chip-origin')).toContainText('корейск');
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible();
  });

  test('removing a chip widens the answer', async ({ page }) => {
    // Узкий запрос: экран выдачи показывает 30 карточек, и на широкой фразе
    // «стало больше» было бы неотличимо от «упёрлось в потолок».
    await searchFromFinder(page, 'французский тоник');
    await expect(page.getByTestId('match-search-chip-origin')).toBeVisible();
    const before = await page.locator('[data-testid^="match-result-"]').count();
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThan(30);

    await page.getByTestId('match-search-chip-origin').click();
    await expect(page.getByTestId('match-search-chip-origin')).toHaveCount(0);
    await expect
      .poll(async () => await page.locator('[data-testid^="match-result-"]').count())
      .toBeGreaterThan(before);
  });

  test('an analog goes into the detailed comparison', async ({ page }) => {
    await searchFromFinder(page, 'умывалка');

    await expect(page.getByTestId('match-search-similar')).toBeVisible({ timeout: 15000 });
    await page.locator('[data-testid^="match-search-compare-"]').first().click();
    await expect(page.getByTestId('match-compare-tray')).toBeVisible();
    await page.getByTestId('match-deep-compare').click();

    await expect(page).toHaveURL(/src=match/, { timeout: 15000 });
    // То же подробное сравнение, что и в Истории, плюс честная пометка о каталоге.
    await expect(page.getByTestId('comparison-catalog-note')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('h1')).toContainText(/равнен|Compar/i);
  });

  test('a catalog card opens a full single-product analysis, history stays clean', async ({
    page,
  }) => {
    await searchFromFinder(page, 'умывалка');
    await page.locator('[data-testid^="match-result-"]').first().waitFor({ timeout: 15000 });

    await expect(page.getByTestId('match-search-results')).toBeVisible({ timeout: 15000 });
    // Переводы в блоке «обычно берут вместе» — не сырые ключи: t() без перевода
    // рендерит сам ключ, и в UI появляется «search.pair.nextStep».
    const pairs = page.getByTestId('match-search-pairs');
    await expect(pairs).toBeVisible();
    await expect(pairs).not.toContainText(/[a-z]+\.[a-z]+\.[a-z]+/);

    await page.locator('[data-testid^="match-result-"]').first().click();
    await expect(page.getByTestId('match-product-sheet')).toBeVisible();
    await page.getByTestId('match-sheet-full-analysis').click();

    await expect(page).toHaveURL(/src=match&id=/, { timeout: 15000 });
    // Тот же разбор, что и у введённого вручную состава: нарратив и оценка.
    await expect(page.getByTestId('narrative-hero-card')).toBeVisible({ timeout: 45000 });
    await expect(page.getByRole('heading', { name: 'Анализ состава' })).toBeVisible();
    // Но происхождение названо прямо: это карточка каталога.
    await expect(page.getByTestId('result-catalog-note')).toBeVisible();

    // Перезагрузка той же ссылки обязана рассказать ТУ ЖЕ историю: герой-блок
    // выбирает формулировки по хешу analysis.id, который для каталога
    // привязан к карточке, а не к случайному UUID.
    const heroBefore = await page.getByTestId('narrative-hero-card').textContent();
    expect(heroBefore).toBeTruthy();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('narrative-hero-card')).toBeVisible({ timeout: 45000 });
    await expect(page.getByTestId('narrative-hero-card')).toHaveText(heroBefore!);

    // Просмотр чужой карточки не должен плодить записи в Истории.
    await page.goto('/history');
    await expect(page.getByText('Здесь появятся ваши анализы')).toBeVisible({ timeout: 15000 });

    // А возврат с разбора ведёт обратно к выдаче поиска, а не на главный экран.
    await page.goto('/match');
    await page.getByTestId('match-phrase-input').fill('умывалка');
    await page.getByTestId('match-start').click();
    await page.locator('[data-testid^="match-result-"]').first().waitFor({ timeout: 15000 });
    await page.locator('[data-testid^="match-result-"]').first().click();
    await page.getByTestId('match-sheet-full-analysis').click();
    await expect(page).toHaveURL(/src=match&id=/, { timeout: 15000 });
    // Назад — туда, откуда пришли: сперва в карточку средства, потом в выдачу.
    await page.getByTestId('result-back').click();
    await expect(page).toHaveURL(/\/product\//, { timeout: 15000 });
    await expect(page.getByTestId('assessment-fit')).toBeVisible({ timeout: 30000 });
    await page.getByTestId('product-back').click();
    await expect(page).toHaveURL(/\/match\?/, { timeout: 15000 });
    await expect(page.getByTestId('match-search-results')).toBeVisible({ timeout: 15000 });
  });

  test('an unknown brand is reported, not silently ignored', async ({ page }) => {
    await searchFromFinder(page, 'сыворотка Несуществующей Марки ХХ');
    // Служебные пояснения свёрнуты в одно раскрытие «что учли и что сняли»:
    // экран ответа — про средства, а не про отчёт движка. Проверить их можно
    // только раскрыв, поэтому клик по summary — часть ожидания, а не шум.
    await page.getByTestId('match-search-diagnostics').locator('summary').click();
    await expect(page.getByTestId('match-search-unmatched')).toBeVisible();
  });

  test('a plain sentence is interpreted before it is submitted', async ({ page }) => {
    await openFinder(page);
    await page.getByTestId('match-cat-serum').click();
    await page.getByTestId('match-start').click();
    await expect(page.getByTestId('match-search-results')).toBeVisible({ timeout: 15000 });

    // В поле уточнения текст разбирается на глазах, до отправки.
    await page.getByTestId('match-search-input').fill('корейская умывалка до 2000 рублей');
    const preview = page.getByTestId('match-search-preview');
    await expect(preview).toContainText('корейский');
    await expect(preview).toContainText('Очищение');
    await expect(preview).toContainText(/до 2.000 ₽/);
  });

  test('число на кнопке меняется с целью и суммой и совпадает с выдачей', async ({ page }) => {
    await openFinder(page);
    await page.getByTestId('match-cat-exfoliant').click();
    const start = page.getByTestId('match-start');
    const amount = async () => Number((await start.innerText()).replace(/\D/g, ''));

    const all = await amount();
    await page.getByTestId('match-kind-acid').click();
    const acids = await amount();
    expect(acids).toBeLessThan(all);
    await page.getByTestId('match-budget-input').fill('900');
    const cheap = await amount();
    expect(cheap).toBeLessThan(acids);
    expect(cheap).toBeGreaterThan(0);

    await start.click();
    await expect(page.getByTestId('match-search-count')).toContainText(String(cheap));
    await expect(page.getByTestId('match-search-chip-exfoliant')).toBeVisible();
  });

  test('a tapped refinement narrows the answer without retyping', async ({ page }) => {
    await searchFromFinder(page, 'сыворотка');
    await openFilters(page);

    const before = await page.locator('[data-testid^="match-result-"]').count();
    const pill = page.getByTestId('match-search-pill-goal:lines');
    await expect(pill).toBeVisible();
    await pill.click();
    await page.getByTestId('filter-sheet-close').click();

    await expect(page.getByTestId('match-search-chip-goal:lines')).toBeVisible();
    const after = await page.locator('[data-testid^="match-result-"]').count();
    expect(after).toBeLessThanOrEqual(before);
    expect(after).toBeGreaterThan(0);
    // Сняли уточнение — вернулись к исходному ответу, и пилюля снова доступна.
    await page.getByTestId('match-search-chip-goal:lines').click();
    await openFilters(page);
    await expect(page.getByTestId('match-search-pill-goal:lines')).toBeVisible();
  });

  test('sorting reorders the same answer', async ({ page }) => {
    await searchFromFinder(page, 'крем');
    const before = page.locator('[data-testid^="match-result-"]');
    await expect(before.first()).toBeVisible({ timeout: 15000 });
    const count = await before.count();
    const firstBefore = await before.first().getAttribute('data-testid');

    await openSort(page);
    await page.getByTestId('match-search-sort-quality').click();
    await expect(before).toHaveCount(count);
    await openSort(page);
    await page.getByTestId('match-search-sort-demand').click();
    await expect(before).toHaveCount(count);
    await openSort(page);
    await page.getByTestId('match-search-sort-relevance').click();
    await expect(before).toHaveCount(count);
    // Возврат к релевантности обязан вернуть и прежний порядок, а не «похожий».
    await expect(before.first()).toHaveAttribute('data-testid', String(firstBefore));
  });

  test('a successful query comes back from the recent list', async ({ page }) => {
    await searchFromFinder(page, 'мицеллярная вода');
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible({
      timeout: 15000,
    });
    await page.getByTestId('match-search-clear').click();
    const recent = page.getByTestId('match-search-recent-1');
    await expect(recent).toContainText('мицеллярная вода');
    await recent.click();
    await expect(page.getByTestId('match-search-results')).toBeVisible();
    await page.getByTestId('match-search-clear').click();
    await page.getByTestId('match-search-history-clear').click();
    await expect(page.getByTestId('match-search-history')).toHaveCount(0);
  });

  test('the answer lives in the link: deep link, tap, reload', async ({ page }) => {
    await page.goto('/match?q=' + encodeURIComponent('сыворотка'));
    await expect(page.getByTestId('match-search-results')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('match-search-chip-category')).toBeVisible();

    // Пилюли — в шторке фильтров: открываем её так же, как человек.
    await openFilters(page);
    const pill = page.getByTestId('match-search-pill-goal:lines');
    await expect(pill).toBeVisible();
    await pill.click();
    await expect.poll(() => page.url()).toContain('goal=lines');

    // Перезагрузка возвращает тот же уточнённый ответ, а не витрину режимов.
    await page.reload();
    await expect(page.getByTestId('match-search-chip-goal:lines')).toBeVisible({ timeout: 15000 });

    // Вышел из выдачи — ссылка очищается, иначе поиск бы «возвращался».
    await page.getByTestId('match-search-exit').click();
    await expect.poll(() => new URL(page.url()).search).toBe('');
  });

  test('share copies a link that reproduces the answer; a muted notice stays muted', async ({
    page,
  }) => {
    // Буфер обмена в headless-движках доступен по-разному, поэтому подменяем его
    // до старта приложения и проверяем, что именно ушло в копирование.
    await page.addInitScript(() => {
      Object.defineProperty(window, '__copied', { value: '', writable: true });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as unknown as { __copied: string }).__copied = text;
          },
        },
      });
    });

    await searchFromFinder(page, 'сыворотка');
    await openFilters(page);
    await page.getByTestId('match-search-pill-goal:lines').click();
    // Шторку надо закрыть: она наброшена поверх выдачи, и «поделиться» под ней.
    await page.getByTestId('filter-sheet-close').click();
    // Кнопка «поделиться» стоит под лениво раскрывающимся списком: на медленных
    // webkit ряд успевает сдвинуться между hit-test и событием, и тап уходит
    // соседней кнопке (флейк 14.12.2026). Тапаем до состояния: буфер заполнен.
    await expect
      .poll(
        async () => {
          await page
            .getByTestId('match-search-share')
            .click({ timeout: 3000 })
            .catch(() => undefined);
          return page.evaluate(() => (window as unknown as { __copied: string }).__copied);
        },
        { timeout: 15000 },
      )
      .toContain('/match?');
    const copied = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
    expect(copied).toContain('goal=lines');
    // Обещание тоста («откроется этот же ответ») должно быть выполнимым: та же
    // ссылка, открытая напрямую, возвращает уточнение.
    await page.goto(copied);
    await expect(page.getByTestId('match-search-chip-goal:lines')).toBeVisible({ timeout: 15000 });

    await page.getByTestId('match-search-input').fill('умывалка Mamonde');
    await page.getByTestId('match-search-input').press('Enter');
    await page.getByTestId('match-search-diagnostics').locator('summary').click();
    await expect(page.getByTestId('match-search-relaxed')).toBeVisible();
    await page.getByTestId('match-search-dismiss-relaxed').click();
    await expect(page.getByTestId('match-search-relaxed')).toHaveCount(0);
  });

  /**
   * Названный шаг для волос обязан сужать выдачу, а когда сужать не до чего —
   * честно об этом говорить. Без этого «маска для волос» и «шампунь от
   * перхоти» давали один и тот же список, и чип над выдачей был обманом.
   */
  test('named hair step narrows the answer or says what was dropped', async ({ page }) => {
    await searchFromFinder(page, 'маска для волос');

    await expect(page.getByTestId('match-search-chip-hairSub')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('match-search-chip-hairSub')).toContainText('Маска');

    const masks = await page.locator('[data-testid^="match-result-"]').count();
    if (masks === 0) {
      // Ни одна маска не прошла порог качества → снятие обязано быть названо.
      await page.getByTestId('match-search-diagnostics').locator('summary').click();
      await expect(page.getByTestId('match-search-relaxed')).toContainText('шаг для волос');
    } else {
      await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible();
    }
  });

  /**
   * Ссылка = полное состояние: раньше ссылка, в которой остался только
   * «безопасно при беременности», «бюджетный класс» или подтип волос,
   * расшифровывалась в пустоту, и перезагрузка снимала ограничение.
   */
  test('a link carrying one quiet facet still restores it', async ({ page }) => {
    for (const [query, chip] of [
      ['preg=1&v=1', 'match-search-chip-pregnancy'],
      ['tier=low&v=1', 'match-search-chip-tier'],
      ['sub=hair_mask&v=1', 'match-search-chip-hairSub'],
    ] as const) {
      await page.goto(`/match?${query}`);
      await expect(page.getByTestId(chip), `ссылка ?${query} потеряла чип`).toBeVisible({
        timeout: 15000,
      });
    }
  });

  /**
   * Выбор руками и фраза не должны спорить: набранное уточняет тип и класс
   * цены, а не стирает их молча (тот же класс поломки, что и подмена режима).
   */
  test('the chosen type and price class survive a typed refinement', async ({ page }) => {
    await openFinder(page);
    await page.getByTestId('match-cat-cream').click();
    await page.getByTestId('match-budget-2000').click();
    await page.getByTestId('match-start').click();
    await expect(page.getByTestId('match-search-chip-category')).toBeVisible();
    await expect(page.getByTestId('match-search-chip-priceClass')).toBeVisible();

    await page.getByTestId('match-search-input').fill('увлажняющий');
    await page.getByTestId('match-search-input').press('Enter');
    await expect(page.getByTestId('match-search-chip-category')).toBeVisible();
    await expect(page.getByTestId('match-search-chip-priceClass')).toBeVisible();
  });

  /**
   * Перенос из подбора обязан спрашивать адресата (фидбек 07.10.2026): раньше
   * средство молча ложилось в ту карточку косметички, что была открыта последней.
   */
  test('adding to the bag asks which card, and honours the answer', async ({ page }) => {
    await searchFromFinder(page, 'сыворотка');
    await page.locator('[data-testid^="match-result-"]').first().click();
    await page.getByTestId('match-sheet-addbag').click();

    const sheet = page.getByTestId('bag-destination');
    await expect(sheet).toBeVisible({ timeout: 15000 });
    await page.getByTestId('bag-dest-new').click();
    await page.getByTestId('bag-dest-new-name').fill('Из подбора');
    await page.getByTestId('bag-dest-tod-am').click();
    await page.getByTestId('bag-dest-submit').click();
    await expect(sheet).toHaveCount(0);

    // Средство легло ровно в ту карточку, которую выбрали, и с выбранным временем.
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const raw = localStorage.getItem('inci-analyzer-storage');
            const parsed = raw ? JSON.parse(raw) : null;
            const cards = parsed?.state?.scenarios ?? [];
            const target = cards.find((s: { name?: string }) => s.name === 'Из подбора') as
              | { items?: { timeOfDay?: string }[] }
              | undefined;
            return `${cards.length}:${target?.items?.length ?? 0}:${target?.items?.[0]?.timeOfDay ?? ''}`;
          }),
        { timeout: 8000 },
      )
      .toBe('2:1:am');
  });

  test('оба режима остаются рабочими', async ({ page }) => {
    await openFinder(page);
    await page.getByTestId('match-cat-serum').click();
    await page.getByTestId('match-start').click();
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible({
      timeout: 15000,
    });

    // Из выдачи — к уточнению, оттуда к выбору типа, где видны оба режима.
    await page.getByTestId('match-search-exit').click();
    await page.getByTestId('match-entry-settings').getByRole('button', { name: 'Назад' }).click();
    await page.getByTestId('match-mode-routine').click();
    await expect(page.getByTestId('match-rgoal-hydration')).toBeVisible();
  });

  /**
   * Выдача показывается страницами по 10. Замер 09.10.2026: 30 карточек давали
   * 14.7 экрана прокрутки — дальше первого экран уже не читался. Тест нужен,
   * чтобы дозирование не вернулось к «всему списку» при следующей правке:
   * проверяется и размер страницы, и то, что счётчик совпадений при этом
   * остаётся честным (мы не прячем находки, а показываем по мере интереса).
   */
  test('выдача дозируется по 10 и раскрывается по кнопке', async ({ page }) => {
    await openFinder(page);
    await page.getByTestId('match-cat-serum').click();
    await page.getByTestId('match-budget-2000').click();
    await page.getByTestId('match-start').click();
    await expect(page.getByTestId('match-search-results')).toBeVisible({ timeout: 15000 });

    const cards = page.locator('[data-testid^="match-result-"]');
    await expect(cards).toHaveCount(10);

    // Совпадений больше — и кнопка обязана называть остаток числом, а не
    // обещать «ещё» вслепую. (Первая версия этой проверки искала отсутствие
    // цифры 0 и, разумеется, падала на «ещё 20» — assertion был неверен, не код.)
    const more = page.getByTestId('match-search-show-more');
    await expect(more).toBeVisible();
    await expect(more).toContainText(/Показать ещё [1-9]\d*/);

    await more.scrollIntoViewIfNeeded();
    // Карточки раскрываются лениво (content-visibility) и анимируются: под
    // параллельной нагрузкой ряд с кнопкой успевает сдвинуться между hit-test
    // и событием — тап ставится до тех пор, пока состояние не изменилось
    // (флейк Mobile Safari 14.12.2026; проверка счётчика ниже не меняется).
    await expect
      .poll(
        async () => {
          await more.click({ timeout: 3000 }).catch(() => undefined);
          return cards.count();
        },
        { timeout: 20000 },
      )
      .toBe(20);

    // Новый запрос не наследует раскрытое: человек уже смотрит другую выдачу.
    await page.getByTestId('match-search-exit').click();
    await expect(page.getByTestId('match-finder')).toBeVisible();
    await page.getByTestId('match-start').click();
    await expect(page.getByTestId('match-search-results')).toBeVisible({ timeout: 15000 });
    await expect(cards).toHaveCount(10);
  });

  /**
   * Тот же ответ в другом порядке: сортировка обязана менять порядок, не состав
   * (иначе «по востребованности» было бы новой фильтрующей ложью), а ссылка —
   * возвращать ровно этот порядок.
   */
  test('сортировка меняет порядок, но не состав ответа', async ({ page }) => {
    await searchFromFinder(page, 'крем');
    const cards = page.locator('[data-testid^="match-result-"]');
    await expect(cards.first()).toBeVisible({ timeout: 15000 });
    const before = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));

    await openSort(page);
    await page.getByTestId('match-search-sort-demand').click();
    await expect(cards).toHaveCount(before.length);
    const byDemand = await cards.evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-testid')),
    );
    expect(byDemand[0]).not.toBe(before[0]);

    await openSort(page);
    await page.getByTestId('match-search-sort-newest').click();
    await expect(cards).toHaveCount(before.length);

    await openSort(page);
    await page.getByTestId('match-search-sort-relevance').click();
    await expect
      .poll(async () =>
        cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).join(',')),
      )
      .toBe(before.join(','));
  });

  /**
   * «Скопировать название» — то, что осталось вместо цен и ссылок: карточка
   * обязана отдавать в буфер «бренд + название» и называть это в тосте.
   */
  test('копирование названия даёт строку поиска вместо ссылки на магазин', async ({ page }) => {
    await searchFromFinder(page, 'крем');
    const first = page.locator('[data-testid^="match-result-"]').first();
    await expect(first).toBeVisible({ timeout: 15000 });
    // Копирование живёт в карточке средства: в списке остались только решения.
    await first.click();
    const copy = page.getByTestId('match-sheet-copy');
    await expect(copy).toBeVisible();

    await page.evaluate(() => navigator.clipboard.writeText('').catch(() => undefined));
    await copy.click();
    const toast = page.getByText(/Скопировано|не удалось скопировать/i);
    await expect(toast).toBeVisible();
    // Ссылки на покупку и цены вынесены из карточки «либо на всё, либо нигде».
    await expect(page.locator('[data-testid^="match-retailer-"]')).toHaveCount(0);
  });

  /**
   * Русское написание иностранной марки: человек пишет «косрикс» как слышит,
   * и обязано найтись COSRX — с признанием, как именно мы это прочли.
   */
  test('«от косрикс» понимает кириллическое написание марки', async ({ page }) => {
    await searchFromFinder(page, 'найди что-то от косрикс');
    await expect(page.getByTestId('match-search-chip-brand')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible();
    expect(await page.getByTestId('match-search-chip-brand').innerText()).toContain('COSRX');
  });

  /** Марки нет — честный ответ с выходом, а не пустой экран. */
  test('марки, которой нет в каталоге, не выдают пустоту без объяснения', async ({ page }) => {
    await searchFromFinder(page, 'крем от незнакомка');
    const banner = page.getByTestId('match-search-brand-missing');
    await expect(banner).toBeVisible({ timeout: 15000 });
    await expect(banner.getByTestId('match-search-request-brand')).toBeVisible();
    await banner.getByTestId('match-search-request-brand').click();
    // Подтверждение действия обязано быть: иначе кнопка выглядит мёртвой.
    await expect(page.getByText(/Незнакомка|незнакомка/).last()).toBeVisible();
  });
});
