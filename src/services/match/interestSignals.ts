/** Всё, что человек рассказал о себе делами, кроме самих средств: один снимок для подбора. */
import { useAppStore } from '../../store';
import { normalizeBagProductType } from '../../utils/translationUtils';
import { useInterest } from '../interest/interestStore';
import { analysisSignals, topicSignals } from '../interest/topics';
import type { Signal } from '../interest/taste';
import { productFeatures } from './recommend';
import { matchShelfForProductType } from './routineBuilder';
import { useWishlistStore } from './wishlistStore';

/** Сердечко поставили осознанно; старые сердечки следа в памяти интересов не оставили. */
const WISH_WEIGHT = 2;

export function interestSignals(actives: ReadonlySet<string>): Signal[] {
  const { products, topics } = useInterest.getState();
  return [
    ...topicSignals(topics),
    ...analysisSignals(
      useAppStore.getState().historyMeta,
      (inci) => actives.has(inci),
      (type) => matchShelfForProductType(normalizeBagProductType(type))?.cat,
    ),
    ...useWishlistStore
      .getState()
      .entries.filter(({ productId, stale }) => !stale && !products[productId]?.liked)
      .map(({ snapshot, addedAt }) => ({
        features: productFeatures(snapshot),
        weight: WISH_WEIGHT,
        at: Math.floor(new Date(addedAt).getTime() / 1000) || 0,
        source: 'liked' as const,
      })),
  ];
}
