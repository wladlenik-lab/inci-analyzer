/**
 * catalogAnalysis.ts — полный разбор ОДНОЙ карточки каталога «Мэтча».
 *
 * Почему это отдельный модуль: тот же самый разбор нужен в двух местах — на
 * странице результата (`/result?src=match&id=…`) и в подробном сравнении двух
 * карточек (`/compare?src=match`). Если их собирать по-разному, «анализ» и
 * «сравнение» одного и того же товара начнут расходиться, а это ровно тот класс
 * неправды, который проект ловит в своих гейтах.
 *
 * Составы здесь полные: средство, этикетку которого не удалось прочесть целиком,
 * в каталог не попадает (scripts/complete-labels.ts).
 *
 * Ничего не сохраняется: ни в IndexedDB, ни в историю. Экран решает сам,
 * показывать ли кнопку «сохранить».
 */
import { analyzeProductLocally } from '../localAnalysisService';
import { currentId } from './productAlias';
import { loadProductDb } from './productDb';
import { matchProductType } from './routineBuilder';
import type { AnalysisResult, ProductType, UserProfile } from '../../types';
import type { MatchProduct } from './types';

export interface CatalogAnalysis {
  product: MatchProduct;
  analysis: AnalysisResult;
  productType: ProductType;
}

/** INCI-состав карточки: у сверенных формул сохранено написание с упаковки. */
export function catalogComposition(p: MatchProduct): string {
  return (p.face?.rawInci ?? p.ci).map((n) => n.charAt(0).toUpperCase() + n.slice(1)).join(', ');
}

/** Заголовок разбора: бренд + название, чтобы в истории/шаре было понятно, о чём речь. */
export const catalogTitle = (p: MatchProduct): string => `${p.b} · ${p.n}`.trim();

export async function findCatalogProduct(id: string): Promise<MatchProduct | undefined> {
  const db = await loadProductDb();
  const wanted = currentId(id);
  return db.products.find((p) => p.i === wanted);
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
  return {
    product,
    analysis: { ...analysis, id: `catalog-${product.i}`, productName: title },
    productType,
  };
}
