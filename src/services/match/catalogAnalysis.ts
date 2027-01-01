/**
 * catalogAnalysis.ts — полный разбор ОДНОЙ карточки каталога «Мэтча».
 *
 * Почему это отдельный модуль: тот же самый разбор нужен в двух местах — на
 * странице результата (`/result?src=match&id=…`) и в подробном сравнении двух
 * карточек (`/compare?src=match`). Если их собирать по-разному, «анализ» и
 * «сравнение» одного и того же товара начнут расходиться, а это ровно тот класс
 * неправды, который проект ловит в своих гейтах.
 *
 * Честность происхождения: `ci` каталога — это только РАСПОЗНАННАЯ часть
 * этикетки (`cmp` < 1), поэтому состав, собранный отсюда, не равен введённому
 * пользователем: экран обязан это говорить, а не выдавать его за свой разбор.
 *
 * Ничего не сохраняется: ни в IndexedDB, ни в историю. Экран решает сам,
 * показывать ли кнопку «сохранить».
 */
import { analyzeProductLocally } from '../localAnalysisService';
import { filtersMissing, withoutScore } from '../scoring/hiddenFilters';
import { loadProductDb } from './productDb';
import { matchProductType } from './routineBuilder';
import type { AnalysisResult, ProductType, UserProfile } from '../../types';
import type { MatchProduct } from './types';

export interface CatalogAnalysis {
  product: MatchProduct;
  analysis: AnalysisResult;
  productType: ProductType;
  /** Насколько полон список INCI, на котором построен разбор. */
  completeness: CatalogCompleteness;
}

/** INCI-состав карточки: кура-формула полнее, чем распознанное подмножество OBF. */
export function catalogComposition(p: MatchProduct): string {
  return (p.face?.rawInci ?? p.ci).map((n) => n.charAt(0).toUpperCase() + n.slice(1)).join(', ');
}

/** Заголовок разбора: бренд + название, чтобы в истории/шаре было понятно, о чём речь. */
export const catalogTitle = (p: MatchProduct): string => `${p.b} · ${p.n}`.trim();

/**
 * Полнота списка INCI, на котором построен разбор карточки.
 *
 * `cmp` (доля распознанных тегов этикетки) считается на сборке каталога, но в
 * текущем дампе его нет ни у одной карточки. Значит «не partial» для 1411 из
 * 1423 карт означает не «состав полный», а «мы про это ничего не знаем» — а
 * экран говорил именно что состав распознан целиком: плашка о неполноте не
 * могла появиться вовсе.
 */
export type CatalogCompleteness =
  /** Кура-формула: список сверен с этикеткой целиком. */
  | 'verified'
  /** Каталог сообщил долю распознанных тегов, и она меньше единицы. */
  | 'partial'
  /** Доли нет: в списке только распознанные теги, полный ли он — неизвестно. */
  | 'unknown';

export function catalogCompleteness(p: MatchProduct): CatalogCompleteness {
  if (p.face) return 'verified';
  if (filtersMissing(p)) return 'partial';
  if (typeof p.cmp === 'number') return p.cmp < 1 ? 'partial' : 'verified';
  return 'unknown';
}

/** Самый слабый из статусов: сравнение обязано рассказать и о неполной карточке. */
export function weakestCompleteness(...statuses: CatalogCompleteness[]): CatalogCompleteness {
  if (statuses.includes('partial')) return 'partial';
  if (statuses.includes('unknown')) return 'unknown';
  return 'verified';
}

export async function findCatalogProduct(id: string): Promise<MatchProduct | undefined> {
  const db = await loadProductDb();
  return db.products.find((p) => p.i === id);
}

/**
 * Разбор карточки каталога через тот же локальный движок, что и ручной ввод.
 * null — карточки нет в каталоге (ссылка устарела: составы обновляются).
 */
export async function analyzeCatalogProduct(
  id: string,
  profile: UserProfile,
): Promise<CatalogAnalysis | null> {
  const product = await findCatalogProduct(id);
  if (!product) return null;
  const productType = matchProductType(product);
  const title = catalogTitle(product);
  const analysis = await analyzeProductLocally(
    catalogComposition(product),
    productType,
    title,
    profile,
    title,
  );
  // Нарратив выбирает формулировки по хешу `analysis.id` (см.
  // narrative/context.ts: «выбор вариантов детерминирован hash analysis.id»),
  // а analyzeProductLocally каждый раз выдаёт новый random UUID. Для
  // сохранённого анализа это незаметно (id лежит в IndexedDB), но каталожная
  // карточка пересчитывается на каждый заход — и одна и та же ссылка начала бы
  // рассказывать разную историю («Заслуженная покупка» / «Рабочий состав»). id
  // привязываем к карточке: вариант нарратива становится стабильным.
  const named = { ...analysis, id: `catalog-${product.i}`, productName: title };
  return {
    product,
    analysis: filtersMissing(product) ? withoutScore(named) : named,
    productType,
    completeness: catalogCompleteness(product),
  };
}
