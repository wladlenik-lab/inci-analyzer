import { useCallback, useEffect, useMemo, useState } from 'react';
import type { UserProfile } from '../types';
import type { MatchProduct } from '../services/match/types';
import { analyzeCatalogProduct, type CatalogAnalysis } from '../services/match/catalogAnalysis';
import { rejectedByPlan } from '../services/match/fitFirst';
import { loadProductDb } from '../services/match/productDb';
import { relatedProducts } from '../services/match/query/relatedProducts';
import { toMatchProfileContext } from '../services/match/profileContext';
import { evaluatePersonalFit, isSafeSwap, type PersonalFit } from '../services/scoring/personalFit';
import { formulaView } from '../services/scoring/formulaView';

export interface FitAlternative {
  product: MatchProduct;
  score: number;
  fit: PersonalFit;
}

const fitOf = (catalog: CatalogAnalysis, profile: UserProfile): PersonalFit =>
  evaluatePersonalFit(
    catalog.analysis,
    profile,
    profile.language === 'en' ? 'en' : 'ru',
    catalog.completeness === 'verified',
  );

/** Разбор карточки каталога и ответ «Подходит мне?» для текущего профиля. */
export function useProductFit(productId: string | null, profile: UserProfile) {
  const [catalog, setCatalog] = useState<CatalogAnalysis | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setCatalog(null);
    setFailed(false);
    if (!productId) return;
    let alive = true;
    analyzeCatalogProduct(productId, profile)
      .then((result) => {
        if (!alive) return;
        if (result) setCatalog(result);
        else setFailed(true);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
    // Балл и состав от профиля не зависят: при его смене пересчитывается только fit.
  }, [productId, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const fit = useMemo(() => (catalog ? fitOf(catalog, profile) : null), [catalog, profile]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { catalog, fit, failed, retry };
}

const SHOWN = 6;
const CHECKED = 24;

/**
 * Похожие средства. Если это не подошло, оставляем только те, что подходят
 * человеку: предлагать замену с тем же аллергеном нельзя.
 */
export function useFitAlternatives(
  catalog: CatalogAnalysis | null,
  fit: PersonalFit | null,
  profile: UserProfile,
): FitAlternative[] {
  const [items, setItems] = useState<FitAlternative[]>([]);
  const status = fit?.status;

  useEffect(() => {
    setItems([]);
    if (!catalog || !status) return;
    let alive = true;
    const pick = async () => {
      const { products } = await loadProductDb();
      const withPhoto = products.filter((product) => product.img);
      const { similar } = relatedProducts(
        withPhoto,
        catalog.product,
        toMatchProfileContext(profile),
        CHECKED,
      );
      const found: FitAlternative[] = [];
      for (const { product } of similar) {
        // Между разборами отдаём управление: на слабом телефоне карточка не должна замирать.
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (!alive) return;
        const candidate = await analyzeCatalogProduct(product.i, profile);
        if (!candidate || candidate.analysis.scoreWithheld) continue;
        const candidateFit = fitOf(candidate, profile);
        if (status !== 'unknown' && !isSafeSwap(candidateFit)) continue;
        if (rejectedByPlan(product, profile)) continue;
        found.push({
          product,
          score: formulaView(candidate.analysis).overallScore,
          fit: candidateFit,
        });
        if (found.length >= SHOWN) break;
      }
      // Сначала те, в ком уверены полностью.
      const sure = (item: FitAlternative) => (item.fit.status === 'caution' ? 1 : 0);
      if (alive) setItems(found.sort((a, b) => sure(a) - sure(b)));
    };
    pick().catch(() => {});
    return () => {
      alive = false;
    };
  }, [catalog, status, profile]);

  return items;
}
