import type { AnalysisResult, UserProfile } from '../../types';
import { getAnalysis } from '../analysisDb';
import { canonicalBrandOf } from '../match/brandCatalog';
import { analyzeCatalogProduct } from '../match/catalogAnalysis';
import type { DuelSide } from './duel';

/** Разбор, который человек сделал сам: фото и марки у него нет. */
export const sideOfAnalysis = (analysis: AnalysisResult): DuelSide => ({
  id: analysis.id,
  name: analysis.productName?.trim() || analysis.productTypeRu,
  analysis,
});

async function catalogSide(id: string, profile: UserProfile): Promise<DuelSide | null> {
  const found = await analyzeCatalogProduct(id, profile);
  return (
    found && {
      id,
      name: found.product.n,
      brand: canonicalBrandOf(found.product),
      product: found.product,
      analysis: found.analysis,
    }
  );
}

/** Средство по адресу: из каталога или из истории. Ссылки бывают и старые, и смешанные. */
export async function loadDuelSide(
  id: string,
  profile: UserProfile,
  catalogFirst: boolean,
): Promise<DuelSide | null> {
  const own = async () => {
    const saved = await getAnalysis(id).catch(() => null);
    return saved ? sideOfAnalysis(saved) : null;
  };
  return catalogFirst
    ? ((await catalogSide(id, profile)) ?? (await own()))
    : ((await own()) ?? (await catalogSide(id, profile)));
}
