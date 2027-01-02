/**
 * Средства, которые человек сохранил из прежнего каталога, несут список без
 * части имён (`compositionComplete: false`). Сейчас в каталоге у всех карточек
 * этикетка целиком, поэтому такие записи один раз получают полный состав.
 */
import type { CosmeticBagItem } from '../../types';
import { findCatalogProduct } from './catalogAnalysis';
import { toBagItem } from './routineBuilder';

export const needsFullLabel = (item: CosmeticBagItem): boolean =>
  item.compositionComplete === false && Boolean(item.catalogProductId);

/**
 * Что поменять в записи. null — средства больше нет в каталоге: пометка остаётся, и
 * план ухода не станет ручаться за него перед аллергиком (scheduleEngine.ts).
 */
export async function fullLabel(item: CosmeticBagItem): Promise<Partial<CosmeticBagItem> | null> {
  const product = await findCatalogProduct(item.catalogProductId!);
  if (!product) return null;
  const { ingredients, rawComposition, catalogFormula, catalogProductId } = toBagItem(
    product,
    item.productType,
    'both',
  );
  return {
    ingredients,
    rawComposition,
    catalogProductId,
    catalogFormula,
    compositionComplete: undefined,
  };
}
