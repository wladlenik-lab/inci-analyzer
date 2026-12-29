/**
 * analysisAnchor.ts — превращает разбор средства в якорь для «похожих».
 *
 * relatedProducts() (единый рекоммендер «Мэтча») работает с карточкой каталога.
 * Когда человек ввёл состав руками, карточки у нас нет, и этот модуль строит
 * минимально честный аналог: то, что разбор действительно знает.
 *
 * Что НЕ выдумывается:
 *  • `b` (бренд) остаётся пустым — по INCI бренд не определяется, а «похожие»
 *    дают +10 за другой бренд и −4 за тот же; подставленный бренд решил бы за
 *    человека, какие марки считать чужими;
 *  • `cf` (теги «для чего») отсутствует: разбор отдаёт русские отображаемые
 *    метки («Ослабленный барьер»), а каталог — английские слаги
 *    («damaged barrier»), пересечение пустое. Мёртвый сигнал выглядел бы живым,
 *    поэтому его нет;
 *  • `t` (ценовой уровень) — медиана полки. У ручного ввода уровень неизвестен,
 *    а `similarScore` без цены сравнивает именно тиры: любая своя цифра
 *    систематически штрафовала бы половину каталога.
 */
import type { AnalysisResult, ProductType } from '../../types';
import type { MatchProduct, MatchProfileContext } from './types';
import type { BudgetTier } from './productsCompile';
import type { GoalResult } from './goalEngine';
import { matchShelfForProductType } from './routineBuilder';
import { relatedProducts } from './query/relatedProducts';
import { autoDetectProductType } from '../autoDetectProductType';

/** Минимум позиций, ниже которого состав непонятно для чего: блок не показываем. */
const MIN_INGREDIENTS = 3;

/**
 * Полка каталога под разбор.
 *
 * «Универсальный анализ» — самый частый путь, и у него форма средства НЕ
 * выбрана. Значение этого «не выбрано» в разных потоках разное: в API-разборе
 * это `'universal'`, в детекторе — `'other'` (замер 08.10.2026: проверка по
 * одному литералу молча прятала блок на всём API-пути). Поэтому правило по
 * свойству, а не по строке: если полки по объявленной форме нет — выводим форму
 * из состава тем же `autoDetectProductType`, который подсказывает тип на экране
 * ввода (96% на корпусе реальных средств). Это вывод, а не утверждение: если и
 * он не уверен, полки нет и блока нет.
 */
export function shelfForAnalysis(analysis: AnalysisResult) {
  const direct = matchShelfForProductType(analysis.productType as ProductType);
  if (direct) return direct;
  return matchShelfForProductType(
    autoDetectProductType(analysis.rawComposition ?? '', analysis.productName ?? ''),
  );
}

/**
 * Медиана ценовых уровней карточек полки — нейтральное «не знаем» для тира, без
 * систематического предпочтения одному уровню. Чётная выборка берёт верхний из
 * двух средних, чтобы при уровнях 1 и 2 не выдумывать дробный тир.
 */
function neutralTier(pool: MatchProduct[]): BudgetTier {
  if (!pool.length) return 1;
  const tiers = pool.map((p) => p.t).sort((a, b) => a - b);
  const mid = tiers[Math.floor(tiers.length / 2)];
  return ([0, 1, 2, 3] as BudgetTier[]).includes(mid) ? mid : 1;
}

/**
 * Якорь по разбору. `null` — если тип средства не соответствует ни одной полке
 * каталога (например «other»): придумывать стеллаж мы не будем, экран просто не
 * покажет блок.
 *
 * `pool` — карточки той же полки (до фильтрации); нужны только для медианы тира.
 */
export function anchorFromAnalysis(
  analysis: AnalysisResult,
  pool: MatchProduct[],
): MatchProduct | null {
  const shelf = shelfForAnalysis(analysis);
  if (!shelf) return null;

  const ci = analysis.ingredients
    .map((ing) => (ing.name ?? '').trim().toLowerCase())
    .filter((name) => name.length > 1);
  if (ci.length < MIN_INGREDIENTS) return null;

  return {
    // Приставка local: исключает случайное совпадение с id каталога (штрихкод
    // или slug) — иначе relatedProducts выкинет «сам себя» не из того списка.
    i: `local:${analysis.id}`,
    b: '',
    n: analysis.productName ?? '',
    c: [shelf.cat],
    ci,
    tr: [],
    t: neutralTier(pool),
    img: '',
    src: 'seed',
    ...(shelf.hairSub ? { hc: shelf.hairSub } : {}),
  };
}

/**
 * «Похожие» к разбору: единый рекоммендер «Мэтча» + два требования, важных
 * именно для этого экрана.
 *
 * 1. Хотя бы один общий актив. `similarScore` даёт 18 баллов за сам факт общей
 *    полки и 10 за другой бренд, поэтому порог движка (20) пропускает карточку
 *    с нулём общих активов — для поиска это нормально («хоть что-то с этой
 *    полки»), а фраза «вам может подойти» обещает сходство по смыслу. Фильтруем
 *    ВЫВОД, а не движок: иначе «Мэтч» тихо изменил бы поведение.
 * 2. Наличие картинки: блок из трёх серых квадратов читается как сломанный.
 */
export function similarForAnalysis(
  products: MatchProduct[],
  opts: {
    analysis: AnalysisResult;
    /** Для разбора карточки каталога — она и есть якорь (с настоящими cf/ролью). */
    catalogAnchor?: MatchProduct | null;
    profile: MatchProfileContext;
    limit?: number;
  },
): GoalResult[] {
  const limit = opts.limit ?? 3;
  const shelf = shelfForAnalysis(opts.analysis);
  const pool = shelf ? products.filter((p) => p.c.includes(shelf.cat)) : products;
  const anchor = opts.catalogAnchor ?? anchorFromAnalysis(opts.analysis, pool);
  if (!anchor) return [];

  // Блок показывает карточки с фото, поэтому и отбираем только среди них: иначе
  // ближайшие по составу карточки без фото занимают весь короткий список.
  // Берём с запасом: часть отсеется требованиями ниже (плюс разнообразие брендов).
  const withPhoto = products.filter((p) => !!p.img);
  const { similar } = relatedProducts(withPhoto, anchor, opts.profile, limit * 6);
  const filtered = similar.filter((r) => r.product.i !== anchor.i && r.matched.length > 0);
  const picked: GoalResult[] = [];
  const seenBrands = new Set<string>();
  for (const r of filtered) {
    const brandKey = (r.product.b ?? '').trim().toLowerCase();
    if (brandKey && seenBrands.has(brandKey)) continue;
    if (brandKey) seenBrands.add(brandKey);
    picked.push(r);
    if (picked.length >= limit) break;
  }
  return picked;
}
