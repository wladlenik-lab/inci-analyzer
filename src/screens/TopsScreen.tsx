import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { loadProductDb, type MatchDb } from '../services/match/productDb';
import { useWishlistStore } from '../services/match/wishlistStore';
import { matchProductType, phaseToTimeOfDay, toBagItem } from '../services/match/routineBuilder';
import { recordEngagement } from '../services/productEngagementService';
import type { MatchProduct } from '../services/match/types';
import { FormulaTops } from '../components/tops/FormulaTops';
import { HypeTops } from '../components/tops/HypeTops';
import { ScreenHeader, Segmented } from '../components/ui';

const NOTHING: MatchProduct[] = [];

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
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'hype' ? 'hype' : 'formula';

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

  const wishlistIds = useMemo(() => new Set(wishlistItems.map((p) => p.i)), [wishlistItems]);
  const bagIds = useMemo(
    () =>
      new Set(
        cosmeticBag.map((item) => item.catalogProductId).filter((id): id is string => Boolean(id)),
      ),
    [cosmeticBag],
  );

  const handleToggleWishlist = (p: MatchProduct) => {
    if (wishlistIds.has(p.i)) {
      removeFromWishlist(p.i);
    } else {
      addToWishlist(p);
      recordEngagement(p.i, 'wishlist');
      addToast(String(t('brand.inWishlist')), 'success');
    }
  };

  const handleAddToBag = (p: MatchProduct) => {
    const type = matchProductType(p);
    const timeOfDay = phaseToTimeOfDay(type === 'spf' ? ['am'] : ['am', 'pm']);
    addToCosmeticBag(toBagItem(p, type, timeOfDay));
    recordEngagement(p.i, 'add_bag');
    addToast(String(t('shelf.movedToShelfToast', { name: p.n })), 'success');
  };

  return (
    <div
      className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-28 lg:pb-10"
      data-testid="tops-screen"
    >
      <ScreenHeader title={t('match.tops.title')} subtitle={t('match.tops.subtitle')}>
        <Segmented
          className="mt-4"
          label={t('match.tops.tabLabel')}
          value={tab}
          onChange={(next) =>
            setSearchParams(next === 'hype' ? { tab: next } : {}, { replace: true })
          }
          options={[
            {
              id: 'formula',
              label: t('match.tops.formulaTab'),
              testId: 'match-tops-subtab-formula',
            },
            { id: 'hype', label: t('match.tops.hypeTab'), testId: 'match-tops-subtab-hype' },
          ]}
        />
      </ScreenHeader>

      <div className="mx-auto w-full max-w-5xl px-5 pt-2" data-testid="match-tops-stage">
        {tab === 'hype' ? (
          <HypeTops />
        ) : loading ? (
          <Loader2 size={24} className="text-primary mx-auto my-16 animate-spin" />
        ) : (
          <FormulaTops
            products={db?.products ?? NOTHING}
            wishlistIds={wishlistIds}
            bagIds={bagIds}
            onOpen={(product) => {
              recordEngagement(product.i, 'card_view', product.b);
              navigate(`/product/${encodeURIComponent(product.i)}`);
            }}
            onToggleWishlist={handleToggleWishlist}
            onAddToBag={handleAddToBag}
          />
        )}
      </div>
    </div>
  );
}
