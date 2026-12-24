import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Trophy } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import { toMatchProfileContext } from '../services/match/profileContext';
import { useWishlistStore } from '../services/match/wishlistStore';
import { matchProductType, phaseToTimeOfDay, toBagItem } from '../services/match/routineBuilder';
import { copyProductTitle } from '../services/match/clipboard';
import { recordEngagement } from '../services/productEngagementService';
import type { GoalResult } from '../services/match/goalEngine';
import type { MatchProduct } from '../services/match/types';
import { TopsAndHypeStage } from '../components/match/TopsAndHypeStage';

/**
 * First-level `/tops` screen — hosts honest INCI Formula Leaderboards
 * and curated "Hype vs Formula" live editorial evaluations.
 */
export function TopsScreen() {
  const { profile, cosmeticBag, addToCosmeticBag, addToast } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      cosmeticBag: s.cosmeticBag,
      addToCosmeticBag: s.addToCosmeticBag,
      addToast: s.addToast,
    })),
  );
  const { t } = useTranslation(profile.language);
  const lang = profile.language === 'en' ? 'en' : 'ru';
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'hype' ? 'hype' : 'formula';

  const [db, setDb] = useState<MatchDb | null>(null);
  const [loading, setLoading] = useState(true);

  const wishlistItems = useWishlistStore((s) => s.items);
  const addToWishlist = useWishlistStore((s) => s.addToWishlist);
  const removeFromWishlist = useWishlistStore((s) => s.removeFromWishlist);

  useEffect(() => {
    let active = true;
    loadProductDb()
      .then((loaded) => {
        if (active) setDb(loaded);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const matchProfile = useMemo(() => toMatchProfileContext(profile), [profile]);
  const wishlistIds = useMemo(() => new Set(wishlistItems.map((p) => p.i)), [wishlistItems]);
  const bagIds = useMemo(
    () =>
      new Set(
        cosmeticBag.map((item) => item.catalogProductId).filter((id): id is string => Boolean(id)),
      ),
    [cosmeticBag],
  );

  const handleToggleWishlist = (result: GoalResult) => {
    const p = result.product;
    if (wishlistIds.has(p.i)) {
      removeFromWishlist(p.i);
    } else {
      addToWishlist(p);
      recordEngagement(p.i, 'wishlist');
      addToast(String(t('brand.inWishlist')), 'success');
    }
  };

  const handleAddToBag = (result: GoalResult) => {
    const p = result.product;
    const type = matchProductType(p);
    const timeOfDay = phaseToTimeOfDay(type === 'spf' ? ['am'] : ['am', 'pm']);
    addToCosmeticBag(toBagItem(p, type, timeOfDay));
    recordEngagement(p.i, 'add_bag');
    addToast(String(t('shelf.movedToShelfToast', { name: p.n })), 'success');
  };

  const handleCopyProduct = (product: MatchProduct) => {
    void copyProductTitle(product, lang);
    recordEngagement(product.i, 'copy_name');
    addToast(String(t('common.copied')), 'info');
  };

  const handleViewProduct = (product: MatchProduct) => {
    recordEngagement(product.i, 'card_view');
  };

  return (
    <div
      className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-28 lg:pb-10"
      data-testid="tops-screen"
    >
      <header className="bg-surface border-border-light pt-safe sticky top-0 z-20 border-b px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="bg-primary-soft text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
            <Trophy size={18} />
          </div>
          <div className="min-w-0">
            <h1 className="heading-ui text-text-primary truncate text-[20px] leading-tight">
              {t('match.tops.title')}
            </h1>
            <p className="text-text-secondary truncate font-sans text-[12px]">
              {lang === 'en'
                ? 'INCI-only rankings & live viral formula checks'
                : 'Рейтинги по формуле INCI и живые разборы хитов'}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-4 py-4 sm:px-5">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2 size={24} className="text-primary animate-spin" />
          </div>
        ) : (
          <TopsAndHypeStage
            products={db?.products ?? []}
            matchProfile={matchProfile}
            wishlistIds={wishlistIds}
            bagIds={bagIds}
            onToggleWishlist={handleToggleWishlist}
            onAddToBag={handleAddToBag}
            onCopyProduct={handleCopyProduct}
            onViewProduct={handleViewProduct}
            language={lang}
            t={t}
            initialTab={initialTab}
          />
        )}
      </div>
    </div>
  );
}
