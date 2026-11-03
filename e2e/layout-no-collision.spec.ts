import { expect, test } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/**
 * layout-no-collision.spec.ts — геометрический гейт для шапки «Косметички»,
 * переключателя карточек и мастера рутины.
 *
 * Почему тесты на пиксели, а не на текст: фидбек 13.10.2026 был про то, что
 * кнопки накладываются на названия разделов. глазами это проверяется плохо —
 * на 390 px всё было в порядке, а на 375 px «Подобрать рутину» уже обрезалась.
 * Здесь ровно те инварианты, нарушение которых и есть «накладывается»:
 *  1) нет горизонтального перелива оболочки на 320/375/390 px;
 *  2) ни один элемент, который человек читает (заголовок раздела, название
 *     карточки), не перекрыт кнопкой — проверяется попаданием центра элемента
 *     под `document.elementFromPoint`;
 *  3) в диалоге мастера прокрутка одна: заголовок, контент и ряд кнопок идут
 *     вертикальными соседями без пересечения (пока скроллился весь диалог,
 *     sticky-панели накрывали заголовки разделов).
 */

const WIDTHS = [320, 375, 390];

/**
 * Центр элемента обязан принадлежать самому элементу (или его потомку).
 * `root` задаёт область проверки: при открытом диалоге проверять экран позади
 * него бессмысленно — его законно закрывает подложка модалки.
 *
 * `headings` — какие заголовки считать. На уровне документа `h3` это titles
 * карточек в прокручиваемом списке: они законно уходят под плавающую нижнюю
 * навигацию, и считать это наложением — значит ловить не баг, а скролл.
 */
const COVERED_CHECK = ({ root, headings }: { root: string | null; headings: string }) => {
  const scope = root ? document.querySelector(root) : document;
  if (!scope) return ['root not found'];
  const covered: string[] = [];
  const nodes = Array.from(
    scope.querySelectorAll<HTMLElement>(
      `${headings}, [data-testid="cosmetic-bag-audit"], [data-testid="cosmetic-bag-wizard"], [data-testid^="scenario-tab-"]`,
    ),
  );
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    // То, что уехало за границы вьюпорта, проверять нельзя: координаты центра
    // зажимаются, и `elementFromPoint` честно возвращает чужой элемент — это
    // не наложение, а артефакт метода.
    if (r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth)
      continue;
    const cx = Math.round(r.left + r.width / 2);
    const cy = Math.round(r.top + r.height / 2);
    const hit = document.elementFromPoint(cx, cy);
    if (!hit) continue;
    // Перекрыт чужой кнопкой/панелью: ни сам элемент, ни его потомок.
    if (!el.contains(hit) && !hit.contains(el)) {
      covered.push(
        `${el.getAttribute('data-testid') ?? el.tagName}:${el.textContent?.trim().slice(0, 24)} -> ${
          hit.getAttribute('data-testid') ?? hit.tagName
        }`,
      );
    }
  }
  return covered;
};

/** Пересечение прямоугольников двух множеств (меню карточки против шапки). */
const OVERLAP_CHECK = () => {
  const inter = (a: DOMRect, b: DOMRect) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const menu = document.querySelector<HTMLElement>('[data-testid^="scenario-menu-"]');
  if (!menu) return [];
  const mr = menu.getBoundingClientRect();
  const hits: string[] = [];
  for (const sel of [
    '[data-testid="cosmetic-bag-audit"]',
    '[data-testid="cosmetic-bag-wizard"]',
    'h1',
  ]) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      if (inter(mr, el.getBoundingClientRect()) > 0) hits.push(sel);
    }
  }
  return hits;
};

/**
 * Геометрия обрезки — то, чего `toBeVisible()` увидеть не может.
 *
 * У элемента, уехавшего за правый край горизонтального скролла, есть размер, и
 * Playwright честно считает его видимым. Замер 16.10.2026 поймал ровно это:
 * ряд сортировки в «Мэтче» был 1523 px шириной при вьюпорте 320 px
 * (`overflow-x-auto` прятал переполнение), и активный режим сортировки
 * находился на left=350 — то есть человека, который смотрел на экран, в нём не
 * было. Инварианты здесь — те, нарушение которых видно глазами:
 *  • заголовок раздела не обрезан (`scrollWidth <= clientWidth`);
 *  • управляющий элемент целиком внутри вьюпорта;
 *  • ряд над списком не нуждается в горизонтальной прокрутке — иначе контроль
 *    достижим только жестом, которого человек не предвидит.
 */
const CLIP_CHECK = ({ headings, controls }: { headings: string; controls: string }) => {
  const problems: string[] = [];
  const label = (el: HTMLElement) =>
    el.getAttribute('data-testid') ?? `${el.tagName}:${el.textContent?.trim().slice(0, 20)}`;
  /**
   * Элемент обрезан, если он ИЛИ его внутренняя подпись шире своего окна.
   * Проверять только сам `<button>` мало: при `truncate` на вложенном `<span>`
   * у кнопки scrollWidth === clientWidth, и обрезанное имя режима прошло бы
   * незамеченным.
   */
  const clippedPart = (el: HTMLElement): string | null => {
    if (el.scrollWidth - el.clientWidth > 1) return ` (${el.scrollWidth} > ${el.clientWidth})`;
    for (const inner of Array.from(el.querySelectorAll<HTMLElement>('*'))) {
      if (inner.scrollWidth - inner.clientWidth > 1) {
        return ` (inner ${inner.tagName} ${inner.scrollWidth} > ${inner.clientWidth})`;
      }
    }
    return null;
  };
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(headings))) {
    const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    const part = clippedPart(el);
    if (part !== null) problems.push(`heading «${label(el)}» loses width${part}`);
  }
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(controls))) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (getComputedStyle(el).display === 'none') continue;
    if (r.right > window.innerWidth + 1 || r.left < -1) {
      problems.push(
        `control ${label(el)} outside viewport (left=${Math.round(r.left)}, right=${Math.round(r.right)}, inner=${window.innerWidth})`,
      );
    }
    const part = clippedPart(el);
    if (part !== null) problems.push(`control ${label(el)} clipped${part}`);
  }
  return problems;
};

/** Ряд над выдачей «Мэтча»: он обязан влезать целиком, без горизонтального скролла. */
const CONTROL_ROW_CHECK = (triggerTestId: string) => {
  const trigger = document.querySelector<HTMLElement>(`[data-testid="${triggerTestId}"]`);
  if (!trigger) return ['trigger not found'];
  const row = trigger.parentElement;
  if (!row) return ['row not found'];
  const cs = getComputedStyle(row);
  const problems: string[] = [];
  if (row.scrollWidth - row.clientWidth > 1) {
    problems.push(`row scrolls horizontally: ${row.scrollWidth}px in ${row.clientWidth}px`);
  }
  if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') {
    problems.push('row is a horizontal scroller again (controls can hide off-screen)');
  }
  return problems;
};

/**
 * Ни один управляющий элемент не имеет права выезжать за правый край.
 *
 * Проверка появилась из проклика 16.10.2026: в строке поиска «Мэтча» у поля
 * не было `min-w-0`, поэтому его минимальная ширина оказалась внутренней
 * (≈190 px), и кнопка «Найти» уехала на 370→414 px — при 390 её видно на 20 px,
 * при 320 — не видно совсем. Прежние проверки это пропускали по двум причинам:
 *  • `toBeVisible()` смотрит только «есть ли размер», а он у уехавшего элемента
 *    есть;
 *  • замер «торчит текст» ловит только текстовые узлы, а в кнопке — одна иконка.
 * Исключение — честные карусели: ряд-полки заведомо уже экрана и листается.
 * Отличаем их по договору вёрстки: намеренная лента помечена классом
 * `overflow-x-auto` (в этом коде так устроены все рейки-карусели), а в случае
 * бага горизонтальная прокрутка появляется ПО БОКУ — у контейнера стоит
 * `overflow-y-auto`, и overflow-x становится auto автоматически. Поэтому
 * смотрим на класс, а не на вычисленный стиль: иначе проверка либо ловила бы
 * дизайн-ленты, либо пропускала вытесненный контроль.
 */
const OFFSCREEN_CONTROL_CHECK = () => {
  const problems: string[] = [];
  const sel = 'button, input, select, textarea, [role="button"]';
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (r.right <= window.innerWidth + 1 && r.left >= -1) continue;
    let shelf = false;
    for (let anc = el.parentElement; anc; anc = anc.parentElement) {
      if (/overflow-x-(auto|scroll)/.test(anc.getAttribute('class') ?? '')) {
        shelf = true;
        break;
      }
    }
    if (shelf) continue;
    problems.push(
      `${el.getAttribute('data-testid') ?? el.tagName} left=${Math.round(r.left)} right=${Math.round(r.right)} inner=${window.innerWidth}`,
    );
  }
  return problems;
};

for (const width of WIDTHS) {
  test(`cosmetic bag header stays clean at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await seedAppState(page, baseSeedState());
    await page.goto('/cosmeticbag');
    await expect(page.getByTestId('cosmetic-bag-wizard')).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, 'horizontal overflow').toBeLessThanOrEqual(0);

    const audit = page.getByTestId('cosmetic-bag-audit');
    const wizard = page.getByTestId('cosmetic-bag-wizard');
    for (const locator of [audit, wizard]) {
      const box = await locator.boundingBox();
      expect(box, 'button box').not.toBeNull();
      expect(box!.x + box!.width, 'button right edge').toBeLessThanOrEqual(width);
      expect(box!.x, 'button left edge').toBeGreaterThanOrEqual(0);
    }

    const covered = await page.evaluate(COVERED_CHECK, { root: null, headings: 'h1, h2' });
    expect(covered, 'elements covered by another control').toEqual([]);
    const overlaps = await page.evaluate(OVERLAP_CHECK);
    expect(overlaps, 'scenario menu badge overlapping header').toEqual([]);

    // Жалоба «обрезана Косметичка» проверяется числом, а не взглядом на
    // скриншот: заголовок обязан влезать в обе кнопки рядом при любой ширине.
    const clipped = await page.evaluate(CLIP_CHECK, {
      headings: 'h1, h2',
      controls: '[data-testid="cosmetic-bag-audit"], [data-testid="cosmetic-bag-wizard"]',
    });
    expect(clipped, `clipped headings or header controls at ${width}px`).toEqual([]);
    expect(
      await page.evaluate(OFFSCREEN_CONTROL_CHECK),
      `off-screen controls at ${width}px`,
    ).toEqual([]);
  });
}

for (const width of WIDTHS) {
  test(`profile header stays whole at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await seedAppState(page, baseSeedState());
    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const clipped = await page.evaluate(CLIP_CHECK, { headings: 'h1', controls: 'h1' });
    expect(clipped, `clipped profile heading at ${width}px`).toEqual([]);
    expect(
      await page.evaluate(OFFSCREEN_CONTROL_CHECK),
      `off-screen controls at ${width}px`,
    ).toEqual([]);
  });
}

test('card wizard has a single scroll owner and a short action bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAppState(page, baseSeedState());
  await page.goto('/cosmeticbag');
  await page.getByTestId('cosmetic-bag-wizard').click();
  const dialog = page.getByTestId('routine-wizard-dialog');
  await expect(dialog).toBeVisible();

  /** Три вертикальных соседа без пересечения: header, скролл-контент, footer. */
  const stacked = await dialog.evaluate((el) => {
    const kids = Array.from(el.children) as HTMLElement[];
    const rects = kids.map((k) => k.getBoundingClientRect());
    const problems: string[] = [];
    for (let i = 1; i < rects.length; i++) {
      if (rects[i].top < rects[i - 1].bottom - 1) problems.push(`child ${i} overlaps ${i - 1}`);
    }
    const scrollable = kids.filter((k) => /auto|scroll/.test(getComputedStyle(k).overflowY));
    if (scrollable.length !== 1) problems.push(`scrollers=${scrollable.length}`);
    return problems;
  });
  expect(stacked).toEqual([]);

  const footerHeight = await dialog.evaluate((el) => {
    const footer = Array.from(el.children).pop() as HTMLElement;
    return footer.getBoundingClientRect().height;
  });
  expect(footerHeight, 'action bar height').toBeLessThanOrEqual(72);

  // Заголовки разделов внутри диалога не оказываются под рядами кнопок.
  await page.getByTestId('routine-wizard-goal-acne').click();
  await page.getByTestId('routine-wizard-next').click();
  await expect(page.getByTestId('routine-wizard-guide')).toBeVisible();
  const covered = await page.evaluate(COVERED_CHECK, {
    root: '[data-testid="routine-wizard-dialog"]',
    headings: 'h1, h2, h3',
  });
  expect(covered, 'wizard headings covered').toEqual([]);
});

test('match header and finder stay inside the viewport', async ({ page }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 844 });
    await seedAppState(page, baseSeedState());
    await page.goto('/match');
    await expect(page.getByTestId('match-finder')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `horizontal overflow at ${width}`).toBeLessThanOrEqual(0);
    const covered = await page.evaluate(COVERED_CHECK, { root: null, headings: 'h1, h2' });
    expect(covered, `covered headings at ${width}`).toEqual([]);
  }
});

/**
 * Шапка «Мэтча» обязана оставаться одной читаемой строкой и на 430 px, и на
 * десктопе (фидбек 17.10.2026).
 *
 * Скриншот показал «Мэтч», сжавшийся в одну букву, и подзаголовок по слову в
 * строку. Оболочка приложения ограничена 448 px (`sm:max-w-md`), а подписи
 * режимов включались по ширине ОКНА с 430 px — то есть ровно там, где в ряду не
 * оставалось ничего: переключатель с полными фразами занимает 307 px из 424,
 * на заголовок — 29. Перелива при этом нет (текст просто очень высокий), и
 * старые 320/375/390 бага не видели, потому что там подписи скрыты.
 */
test('match header stays one legible row at every width', async ({ page }) => {
  for (const width of [320, 360, 375, 390, 430, 448, 1262]) {
    await page.setViewportSize({ width, height: 844 });
    await seedAppState(page, baseSeedState());
    await page.goto('/match');
    await expect(page.getByTestId('match-finder')).toBeVisible();

    const measure = () => {
      const back = document.querySelector('[data-testid="match-back"]')!;
      const hdr = back.parentElement!;
      const h1 = hdr.querySelector('h1')!;
      const lead = document.querySelector('[data-testid="match-finder"] p');
      return {
        header: Math.round(hdr.getBoundingClientRect().height),
        title: Math.round(h1.getBoundingClientRect().width),
        titleLines: Math.round(h1.getBoundingClientRect().height / 24),
        lead: lead ? Math.round(lead.getBoundingClientRect().width) : 0,
      };
    };

    const m = await page.evaluate(measure);
    // Одна компактная строка: 65 px вместо башни из переносов.
    expect(m.header, `header height at ${width}`).toBeLessThanOrEqual(72);
    // Заголовок читаем: «Мэтч» — 53 px, и он в одну строку.
    expect(m.title, `title column at ${width}`).toBeGreaterThanOrEqual(56);
    expect(m.titleLines, `title lines at ${width}`).toBe(1);
    // Строка о разделе переехала в контент — там у неё весь экран.
    expect(m.lead, `lead line width at ${width}`).toBeGreaterThanOrEqual(240);

    // Второй режим: «Рутина под ключ» шире отпущенных 131 px и законно
    // переносится на вторую строку — но не распадается по слову и не
    // обрезается многоточием, теряющим слово «ключ».
    await page.getByTestId('match-mode-routine').click();
    await expect(page.getByTestId('match-rgoal-hydration')).toBeVisible();
    const r = await page.evaluate(measure);
    expect(r.header, `routine header height at ${width}`).toBeLessThanOrEqual(96);
    expect(r.titleLines, `routine title lines at ${width}`).toBeLessThanOrEqual(2);
    await page.getByTestId('match-mode-find').click();
    await expect(page.getByTestId('match-finder')).toBeVisible();
  }
});

/**
 * Плотность выдачи «Мэтча» — числа, ради которых делался редизайн.
 *
 * Раньше карточка занимала 118 px (две подписанные кнопки + три строки
 * объяснений), в промежуточной версии со столбиком иконок — 134 px, а над
 * списком стояло пять служебных полос: до средств надо было доскроллить
 * отчёт движка. Первая карточка начиналась с y=345.
 *
 * Теперь их четыре: шапка (в ней же и переключатель режимов — отдельной
 * полосы больше нет), строка поиска, строка понятых фильтров и строка
 * «счётчик · фильтры · сортировка». Замер 14.10.2026 на 390 px — y=250, при
 * том что план обещал ≤240. Разница в 10 px куплена не впустую: ниже неё
 * начиналось сжатие тап-мишеней (строка чипов держит 44 px намеренно).
 *
 * План обещал и карточку ≤72 px. Оказалось, что при 72 px иконки действий
 * спрессовываются ниже 28 px — то есть цена обещания платится мишенью тапа.
 * Выбран компромисс: 92 px при 32-пиксельных иконках, и это число теперь
 * закреплено тестом, чтобы высота не расползалась молча.
 */
test('match result cards are dense and start high on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAppState(page, baseSeedState());
  await page.goto('/match');
  await page.getByTestId('match-phrase-input').fill('крем');
  await page.getByTestId('match-start').click();

  const first = page.locator('[data-testid^="match-result-"]').first();
  await expect(first).toBeVisible({ timeout: 20000 });
  const box = await first.boundingBox();
  expect(box, 'first card box').not.toBeNull();
  expect(box!.height, 'card height').toBeLessThanOrEqual(92);
  expect(box!.y, 'first card top').toBeLessThanOrEqual(270);

  // Режимы живут в шапке, а не отдельной полосой под ней: проверка
  // геометрическая, потому что «склеить ряды» глазами невозможно, а молча
  // вернуть отдельную полосу — ровно то, как и деградировал этот экран.
  const back = await page.getByTestId('match-back').boundingBox();
  const mode = await page.getByTestId('match-mode-find').boundingBox();
  const input = await page.getByTestId('match-search-input').boundingBox();
  expect(mode!.y, 'mode switch lives in the header row').toBeLessThan(back!.y + back!.height);
  expect(input!.y, 'search row sits below the header').toBeGreaterThan(mode!.y + mode!.height);

  // Иконки не должны стать меньше 32 px ради высоты: это проверяется здесь же,
  // потому что ровно так и выглядит тихая деградация вёрстки. Допуск в полпикселя:
  // device pixel ratio даёт 31.999969… — это те же 32 px, а не уменьшение.
  const copy = await first.locator('[data-testid^="match-copy-"]').boundingBox();
  expect(copy!.height, 'action hit area height').toBeGreaterThanOrEqual(31.5);
  expect(copy!.width, 'action hit area width').toBeGreaterThanOrEqual(31.5);

  // Что между шапкой и списком осталось ровно то, что там и должно быть:
  // строка понятых фильтров и строка «счётчик · фильтры · сортировка». Пилюли
  // уточнения и панели снятых фильтров с поверхности ответа убраны в шторку —
  // ровно поэтому первая карточка и поднимается к верху экрана.
  await expect(page.locator('[data-testid^="match-search-pill-"]')).toHaveCount(0);
  await expect(page.getByTestId('match-search-chips')).toBeVisible();
  await expect(page.getByTestId('match-search-refine')).toHaveCount(0);
  await expect(page.getByTestId('match-search-diagnostics')).toHaveCount(0);
});

test('refinements live in the filter sheet, not above the answer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAppState(page, baseSeedState());
  await page.goto('/match');
  await page.getByTestId('match-phrase-input').fill('сыворотка');
  await page.getByTestId('match-start').click();
  await expect(page.getByTestId('match-search-results')).toBeVisible({ timeout: 20000 });

  // Текущий режим сортировки подписан на триггере: без раскрытия шторки человек
  // обязан видеть, чем отсортирован список (раньше это был сегмент в ряду, и на
  // 320 px он лежал за правым краем экрана).
  await expect(page.getByTestId('match-search-open-sort')).toBeVisible();
  await expect(page.getByTestId('match-search-open-sort')).toContainText(/елет|Релевант/);
  // Пилюль уточнения на поверхности ответа больше нет — они в шторке.
  await expect(page.getByTestId('match-search-pill-goal:lines')).toHaveCount(0);

  await page.getByTestId('match-search-open-filters').click();
  await expect(page.getByTestId('filter-sheet')).toBeVisible();
  await expect(page.getByTestId('match-search-pill-goal:lines')).toBeVisible();

  await page.getByTestId('filter-sheet-close').click();
  await expect(page.getByTestId('filter-sheet')).toHaveCount(0);
  const covered = await page.evaluate(COVERED_CHECK, { root: null, headings: 'h1, h2' });
  expect(covered, 'headings covered after closing the sheet').toEqual([]);
});

/**
 * Обрезка и уход за край экрана — на живых числах, а не на скриншоте.
 *
 * Тест рождён из замера 16.10.2026: «Мэтч», «Косметичка» и «По релевантн»
 * выглядели в отчёте как три обрезанных заголовка, но измерение показало, что
 * заголовки не обрезаны ни на одной ширине, а настоящая поломка другая —
 * ряд управления выдачей в 1523 px при 320 px вьюпорта. Проверять поэтому
 * приходится и то, и другое, и именно числами.
 */
for (const width of WIDTHS) {
  test(`answer controls and headings stay whole at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await seedAppState(page, baseSeedState());
    await page.goto('/match');
    // Экран поиска проверяется ДО выдачи: именно там строка поиска с кнопкой
    // «Найти» и вылезала за край (input без min-w-0).
    expect(
      await page.evaluate(OFFSCREEN_CONTROL_CHECK),
      `off-screen controls on the finder at ${width}px`,
    ).toEqual([]);
    await page.getByTestId('match-phrase-input').fill('крем');
    await page.getByTestId('match-start').click();
    await expect(page.getByTestId('match-search-results')).toBeVisible({ timeout: 20000 });

    const row = await page.evaluate(CONTROL_ROW_CHECK, 'match-search-open-sort');
    expect(row, 'control row must fit without horizontal scrolling').toEqual([]);

    const clipped = await page.evaluate(CLIP_CHECK, {
      headings: 'h1',
      controls:
        '[data-testid="match-search-open-filters"], [data-testid="match-search-open-sort"], [data-testid="match-search-chips"], [data-testid="match-search-count"]',
    });
    expect(clipped, 'headings and controls at the answer surface').toEqual([]);

    // Открытая шторка не имеет права уезжать за экран: все семь режимов —
    // внутри вьюпорта, иначе выбор снова становится недосягаемым.
    await page.getByTestId('match-search-open-sort').click();
    await expect(page.getByTestId('filter-sheet')).toBeVisible();
    const inSheet = await page.evaluate(CLIP_CHECK, {
      headings: '[data-testid="filter-sheet"] h2',
      controls: '[data-testid^="match-search-sort-"]',
    });
    expect(inSheet, 'sort options inside the sheet').toEqual([]);

    // Самый длинный короткий ярлык («Востребованность») — отдельный случай:
    // триггер когда-то имел `max-w-28 truncate`, и на этом режиме он резался
    // многоточием, чего тесты на «Релевантности» не видели.
    await page.getByTestId('match-search-sort-demand').click();
    await expect(page.getByTestId('filter-sheet')).toHaveCount(0);
    const trigger = page.getByTestId('match-search-open-sort');
    await expect(trigger).toContainText('Востребованность');
    expect(
      await page.evaluate(CLIP_CHECK, {
        headings: 'h1',
        controls: '[data-testid="match-search-open-sort"], [data-testid="match-search-count"]',
      }),
      `widest sort label at ${width}px`,
    ).toEqual([]);

    // И на выдаче ни один контроль не за краем (шторка уже закрылась сама —
    // смена порядка её закрывает, и это тоже часть проверяемого поведения).
    expect(
      await page.evaluate(OFFSCREEN_CONTROL_CHECK),
      `off-screen controls on the answer at ${width}px`,
    ).toEqual([]);
  });
}
