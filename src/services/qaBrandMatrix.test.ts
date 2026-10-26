import { describe, expect, it } from 'vitest';
import { analyzeProductWithRouter } from './ProductAnalyzerRouter';
import { buildProfileAnalysisContext } from './profileContextAnalysis';
import { buildNarrative } from './narrative';
import { sortActions } from './productActions';
import {
  QA_MATRIX,
  MATRIX_FORCED_IDS,
  expectedPhRange,
  externalSourceDomains,
  inciMentions,
  provenanceSummary,
  provenanceTierOf,
  validateMatrix,
  type MatrixProduct,
  type MatrixSource,
} from '../data/qaBrandMatrix';
import { phZoneClashes, phZoneFor } from './phService';
import { ALL_PRODUCT_TYPES } from '../constants/categories';
import { normalizeIngredientName } from '../data/ingestRegistry';
import type { UserProfile } from '../types';

/**
 * Быстрый регрессионный набор матрицы: по одному средству на каждый из 23
 * типов + продукты, на которых уже чинили дефект (`regression: true`).
 * Полный прогон 93 средств — `npm run qa:matrix`; здесь только то, что должно
 * ловить возврат ошибки в CI за десятки секунд.
 */

const profile = {
  skinType: 'combination',
  sensitivity: 'medium',
  pregnancy: false,
  strictMode: false,
  concerns: [],
  allergies: [],
  hairConcerns: [],
  language: 'ru',
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  theme: 'system',
} as unknown as UserProfile;

const byId = new Map(ALL_PRODUCT_TYPES.map((t) => [t.id, t]));

function text(model: ReturnType<typeof buildNarrative>): string {
  return [
    model.title,
    model.subtitle,
    model.headline,
    model.paragraph,
    model.personal.goal,
    model.personal.pregnancy,
    model.effectSummary,
    ...model.rationale.map((r) => `${r.title} ${r.subline}`),
    ...model.promises.map((p) => `${p.title} ${p.body}`),
    ...model.attention.map((a) => `${a.title} ${a.body}`),
    ...model.actives.map((a) => `${a.name} ${a.comment}`),
    model.claimCheck ? `${model.claimCheck.claimedLabelRu} ${model.claimCheck.actualLabelRu}` : '',
  ].join('\n');
}

async function analyze(product: MatrixProduct) {
  const sub = byId.get(product.categoryId);
  expect(sub, `${product.id}: неизвестный тип`).toBeDefined();
  const result = await analyzeProductWithRouter({
    rawComposition: product.inci,
    productType: sub!,
    profile,
    profileContext: buildProfileAnalysisContext(profile),
    productName: product.name,
  });
  result.productName = product.name;
  return result;
}

describe('Провенанс: source «project» не является внешним подтверждением', () => {
  const project: MatrixSource = {
    url: 'https://github.com/p/qa',
    kind: 'project',
    accessedAt: '2026-10-25',
  };
  const brand: MatrixSource = {
    url: 'https://www.brand.example/p',
    kind: 'brand',
    accessedAt: '2026-10-25',
  };
  const retailer: MatrixSource = {
    url: 'https://retailer.example/p',
    kind: 'retailer',
    accessedAt: '2026-10-25',
  };
  const asProduct = (sources: MatrixProduct['sources']) => ({ sources }) as MatrixProduct;

  it('заглушка набора не даёт ни одного внешнего домена', () => {
    expect(externalSourceDomains(asProduct([project]))).toEqual([]);
    expect(provenanceTierOf(asProduct([project]))).toBe('unverified');
  });

  it('один внешний домен — single-source, два — confirmed', () => {
    expect(provenanceTierOf(asProduct([project, brand]))).toBe('single-source');
    expect(provenanceTierOf(asProduct([brand, retailer]))).toBe('confirmed');
    expect(
      provenanceTierOf(asProduct([brand, { ...retailer, url: 'https://brand.example/q' }])),
    ).toBe('single-source');
  });

  it('сводка по корпусу не теряет записи и честно считает tier', () => {
    const summary = provenanceSummary();
    expect(summary.confirmed + summary['single-source'] + summary.unverified).toBe(
      QA_MATRIX.length,
    );
    for (const product of QA_MATRIX) {
      const domains = new Set(externalSourceDomains(product));
      expect(provenanceTierOf(product)).toBe(
        domains.size >= 2 ? 'confirmed' : domains.size === 1 ? 'single-source' : 'unverified',
      );
    }
  });
});

describe('QA-матрица брендов: корпус и живой пайплайн', () => {
  it('корпус полный: 23 типа, 20 брендов, РФ ≥15, без дублей', () => {
    const check = validateMatrix({ requireComplete: true });
    expect(check.errors).toEqual([]);
    expect(check.missingTypes).toEqual([]);
    expect(QA_MATRIX.length).toBeGreaterThanOrEqual(90);
    expect(check.coverage && Object.values(check.coverage).every((n) => n >= 3)).toBe(true);

    const ru = QA_MATRIX.filter((p) => p.brandGroup === 'ru');
    expect(ru.length).toBeGreaterThanOrEqual(15);

    for (const product of QA_MATRIX.filter((p) => p.categoryId === 'spf')) {
      expect(
        product.uvFilters?.length ?? 0,
        `${product.id}: SPF без UV-фильтров`,
      ).toBeGreaterThanOrEqual(2);
      for (const filter of product.uvFilters ?? []) {
        expect(filter.name.length, product.id).toBeGreaterThan(0);
        if (filter.declaredPct !== null) {
          expect(filter.declaredPct).toBeGreaterThan(0);
          expect(filter.declaredPct).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it('регрессионный набор покрывает все 23 типа', () => {
    const covered = new Set<string>(QA_MATRIX.filter((p) => p.regression).map((p) => p.categoryId));
    for (const type of ALL_PRODUCT_TYPES) {
      expect(covered.has(type.id), `regression не покрывает тип ${type.id}`).toBe(true);
    }
  });

  it('закреплённая карточка не выпадает из корпуса молча (D-37)', () => {
    // Реестр закрепления — часть данных, а не намерение: если перестановка квот
    // вытеснит карточку, которая что-то доказывает, её тест останется зелёным,
    // потому что исчезнет сама проверка. Здесь это красное.
    const ids = new Set(QA_MATRIX.map((p) => p.id));
    expect(MATRIX_FORCED_IDS.length).toBeGreaterThan(40);
    for (const id of MATRIX_FORCED_IDS) {
      expect(ids.has(id), `${id}: закреплена, но её нет в корпусе`).toBe(true);
    }
    const forced = new Set(MATRIX_FORCED_IDS);
    for (const product of QA_MATRIX.filter((p) => p.regression)) {
      expect(
        forced.has(product.id),
        `${product.id}: regression: true вне реестра закрепления`,
      ).toBe(true);
    }
    // Ремонт INCI, который видел пользователь, тоже закреплён: карточка с
    // `inci-repair` обязана оставаться в корпусе.
    for (const product of QA_MATRIX.filter((p) => (p.notes ?? '').includes('inci-repair'))) {
      expect(forced.has(product.id), `${product.id}: repaired INCI выпал из реестра`).toBe(true);
    }
  });

  it('каждое регрессионное средство: тип, коридор, активы, оси, разбор балла', async () => {
    for (const product of QA_MATRIX.filter((p) => p.regression)) {
      const result = await analyze(product);

      expect(result.productType, product.id).toBe(product.categoryId);

      const [min, max] = product.scoreCorridor;
      expect(
        result.overallScore,
        `${product.id}: ${result.overallScore} вне ${min}–${max}`,
      ).toBeGreaterThanOrEqual(min);
      expect(
        result.overallScore,
        `${product.id}: ${result.overallScore} вне ${min}–${max}`,
      ).toBeLessThanOrEqual(max);

      for (const active of product.keyActives) {
        // Слэш-синонимы («Tocopheryl Linoleate/Oleate») резолвятся в первый
        // сегмент; сверяем оба варианта, как и harness.
        const candidates = [active.inci, active.inci.split('/')[0]].map((name) =>
          normalizeIngredientName(name),
        );
        expect(
          result.ingredients.some((i) =>
            candidates.some((candidate) => normalizeIngredientName(i.name).includes(candidate)),
          ),
          `${product.id}: актив «${active.inci}» не найден`,
        ).toBe(true);
      }

      const topAxes = sortActions(result.productProfile?.actions ?? [])
        .slice(0, 5)
        .map((a) => a.axis as string);
      for (const spec of product.expectedAxes) {
        // Элемент вида «soothing|scalp_soothing» — альтернатива: годится любая из осей.
        const options = spec.split('|');
        expect(
          topAxes.some((axis) => options.includes(axis)),
          `${product.id}: нет ни одной оси из ${spec} (топ: ${topAxes.join(', ')})`,
        ).toBe(true);
      }

      const model = buildNarrative(result, profile, []);
      const body = text(model);
      expect(body, product.id).not.toMatch(/undefined|NaN|\[object Object\]/);
      expect(body, product.id).not.toMatch(
        /(?:^|[\s(])(?:result|input|common|narrative|home|profile|match|bag)\.[a-zA-Z]/m,
      );

      const parts = result.scoreParts;
      if (parts && parts.length > 0) {
        const sum = Math.round(parts.reduce((s, p) => s + p.points, 0) * 10) / 10;
        expect(sum, `${product.id}: строки разбора не сходятся с итогом`).toBe(result.overallScore);
      }
    }
  }, 120_000);

  it('детерминизм: один INCI — один балл и один текст', async () => {
    const product = QA_MATRIX.find((p) => p.regression && p.categoryId === 'toner')!;
    const first = await analyze(product);
    const second = await analyze(product);

    expect(second.overallScore).toBe(first.overallScore);
    expect(text(buildNarrative(second, profile, []))).toBe(
      text(buildNarrative(first, profile, [])),
    );
  }, 60_000);
});

/** Ключ «число/имя рядом» в нормализованной строке — тот же допуск, что у харнесса. */
const gap = '[\\s()\\[\\]-]{0,4}';

function norm(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9%]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Напечатано ли число про этот актив: ищем имя и процент в одной фразе
 * (границы — запятая, «+», точка с запятой). «Niacinamide 10% + Zinc PCA»
 * даёт число ниацинамиду и не даёт его цинку.
 */
function pctClaimedIn(text: string, name: string): boolean {
  const head = norm(name).split(' ')[0];
  if (head.length < 4) return false;
  return text
    .split(/[,;+]|\s{2,}/)
    .some((clause) => norm(clause).includes(head) && /\d+(?:[.,]\d+)?\s*%/.test(clause));
}

function pctPrintedBeside(text: string, name: string): boolean {
  const escaped = norm(name)
    .split(' ')[0]!
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(
    `\\b${escaped}${gap}\\d+(?:[.,]\\d+)?\\s*%|\\d+(?:[.,]\\d+)?\\s*%${gap}\\b${escaped}`,
    'i',
  ).test(norm(text));
}

describe('P1: раскрытые числа карточки обязаны быть доказуемыми', () => {
  it('каждая declaredPct напечатана в составе, в названии или подтверждена страницей бренда', () => {
    for (const product of QA_MATRIX) {
      for (const active of product.keyActives) {
        if (active.declaredPct === null) continue;
        const visible =
          pctClaimedIn(product.inci, active.inci) || pctClaimedIn(product.name, active.inci);
        if (visible) {
          // Разбор видит это число сам — ссылка на источник обязательна, но не
          // является единственным доказательством.
          expect(
            active.sourceUrl,
            `${product.id}: ${active.inci} ${active.declaredPct}% без источника`,
          ).toBeTruthy();
          continue;
        }
        // Число есть только в описании витрины: карточка обязана это признать
        // явно, иначе харнесс требовал бы от движка того, что тот не видит.
        expect(
          active.declaredInInci,
          `${product.id}: ${active.inci} не напечатан в тексте, но флаг declaredInInci не выставлен`,
        ).toBe(false);
        expect(
          active.sourceUrl,
          `${product.id}: доза из описания без ссылки на страницу`,
        ).toBeTruthy();
      }
    }
  });

  it('ни одна карточка не приписывает бренду число, которого нет ни в одном тексте', () => {
    // Обратная сторона: если declaredInInci === false и источника нет — данные
    // выдуманы. Проверка отдельным проходом, чтобы falla была объяснима.
    for (const product of QA_MATRIX) {
      for (const active of product.keyActives) {
        if (active.declaredPct === null) continue;
        if (!active.sourceUrl) throw new Error(`${product.id}: ${active.inci} без sourceUrl`);
        expect(active.sourceUrl, `${product.id}: sourceUrl не URL`).toMatch(/^https?:\/\//);
      }
    }
  });

  it('заявленный pH сворачивается в зону и согласован с зонами активов', () => {
    for (const product of QA_MATRIX) {
      if (product.ph === null) continue;
      const zone = expectedPhRange(product);
      expect(zone, `${product.id}: pH «${product.ph}» не читается`).not.toBeNull();
      const [min, max] = zone!;
      expect(min).toBeGreaterThanOrEqual(0);
      expect(max).toBeLessThanOrEqual(14);
      // Ложной тревоги здесь быть не должно: если актив выпадает из зоны, это
      // обязан показать warn в харнессе, а не молча промолчать в тесте.
      const clash = phZoneClashes(
        zone!,
        product.keyActives.map((a) => a.inci),
      );
      for (const item of clash) {
        expect(
          item.max,
          `${product.id}: заявленный pH ${product.ph} против актива ${item.name}`,
        ).toBeLessThan(max);
      }
    }
  });

  it('каждый safetyRefs — живая ссылка на акт по компоненту из этого состава', () => {
    let refCount = 0;
    for (const product of QA_MATRIX) {
      for (const ref of product.safetyRefs ?? []) {
        refCount += 1;
        expect(ref.url, `${product.id}: safetyRef не URL`).toMatch(/^https?:\/\//);
        expect(['CIR', 'SCCS', 'regulatory'], `${product.id}: неизвестный kind`).toContain(
          ref.kind,
        );
        expect(ref.accessedAt, `${product.id}: дата safetyRef`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(
          inciMentions(product.inci, ref.name),
          `${product.id}: «${ref.name}» нет в составе`,
        ).toBe(true);
      }
    }
    // Ссылки на первичный акт — минимальный набор, без которого вердикт «опасно»
    // остаётся мнением приложения.
    expect(refCount).toBeGreaterThan(0);
  });

  it('движок не выдаёт бренд-дозу там, где карточка её не раскрывала', async () => {
    const sample = QA_MATRIX.filter(
      (p) => p.regression || p.keyActives.some((a) => a.declaredPct !== null),
    );
    for (const product of sample) {
      const result = await analyze(product);
      const signals = result.concentrationAnalysis?.activeSignals ?? [];
      for (const active of product.keyActives) {
        if (active.declaredPct !== null) continue;
        const signal = signals.find((s) => norm(s.name).includes(norm(active.inci)));
        if (signal?.source !== 'declared_by_brand') continue;
        // Разбор имел право назвать число заявленным, только если оно физически
        // напечатано в списке ингредиентов (там его видит парсер).
        expect(
          pctPrintedBeside(product.inci, active.inci),
          `${product.id}: движок объявил брендом ${signal.estimatedPctValue}% актива ${active.inci}, чего в тексте нет`,
        ).toBe(true);
      }
    }
  }, 180_000);

  it('конфликт pH в разборе обоснован реестром, а не придуман', async () => {
    const sample = QA_MATRIX.filter((p) => p.regression);
    for (const product of sample) {
      const result = await analyze(product);
      for (const conflict of result.phConflicts ?? []) {
        const zone1 = phZoneFor(conflict.ingredient1);
        const zone2 = phZoneFor(conflict.ingredient2);
        expect(
          zone1,
          `${product.id}: конфликт по активу вне реестра: ${conflict.ingredient1}`,
        ).not.toBeNull();
        expect(
          zone2,
          `${product.id}: конфликт по активу вне реестра: ${conflict.ingredient2}`,
        ).not.toBeNull();
        const noOverlap = zone1!.max < zone2!.min || zone2!.max < zone1!.min;
        expect(
          noOverlap,
          `${product.id}: ложный конфликт ${conflict.ingredient1} ↔ ${conflict.ingredient2}`,
        ).toBe(true);
      }
    }
  }, 180_000);
});
