import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { ArticleFeed } from '../components/articles/ArticleFeed';
import { articleSession, type FeedFilter } from '../hooks/useArticles';
import { ARTICLE_KINDS } from '../services/articles/types';
import { ScreenHeader, Segmented } from '../components/ui';

const NOTHING: MatchProduct[] = [];
const TOPICS: FeedFilter[] = ['all', ...ARTICLE_KINDS, 'saved'];

/** «Топы»: рейтинг по составу и журнал со статьями. */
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
  // `hype` — прежнее имя раздела, такие ссылки уже разослали.
  const tab = ['journal', 'hype'].includes(searchParams.get('tab') ?? '') ? 'journal' : 'formula';
  const filter =
    TOPICS.find((topic) => topic === searchParams.get('topic')) ?? ('all' satisfies FeedFilter);

  const query = searchParams.get('q') ?? '';
  const openJournal = useCallback(
    (topic: FeedFilter, q: string) =>
      setSearchParams(
        { tab: 'journal', ...(topic === 'all' ? {} : { topic }), ...(q ? { q } : {}) },
        { replace: true },
      ),
    [setSearchParams],
  );
  const openTops = () => setSearchParams({}, { replace: true });
  const onQuery = useCallback((q: string) => openJournal(filter, q), [openJournal, filter]);

  // Вернулись из статьи — лента стоит там же, где её оставили.
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (tab === 'journal' && scroller.current) scroller.current.scrollTop = articleSession.scroll;
  }, [tab]);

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
      className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-8 lg:pb-10"
      data-testid="tops-screen"
      ref={scroller}
      onScroll={(event) => {
        if (tab === 'journal') articleSession.scroll = event.currentTarget.scrollTop;
      }}
    >
      <ScreenHeader title={t('match.tops.title')} subtitle={t('match.tops.subtitle')}>
        <Segmented
          className="mt-4"
          label={t('match.tops.tabLabel')}
          value={tab}
          onChange={(next) => (next === 'journal' ? openJournal('all', '') : openTops())}
          options={[
            {
              id: 'formula',
              label: t('match.tops.formulaTab'),
              testId: 'match-tops-subtab-formula',
            },
            {
              id: 'journal',
              label: t('match.tops.journalTab'),
              testId: 'match-tops-subtab-journal',
            },
          ]}
        />
      </ScreenHeader>

      <div className="mx-auto w-full max-w-5xl px-5 pt-2" data-testid="match-tops-stage">
        {tab === 'journal' ? (
          <ArticleFeed
            filter={filter}
            onFilter={(next) => openJournal(next, '')}
            query={query}
            onQuery={onQuery}
          />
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
