import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { PackageX } from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { findCatalogProduct } from '../services/match/catalogAnalysis';
import { copyProductTitle } from '../services/match/clipboard';
import { toGoalResult } from '../services/match/query/searchProducts';
import { matchProductType, toBagItem } from '../services/match/routineBuilder';
import { useWishlistStore } from '../services/match/wishlistStore';
import { recordEngagement } from '../services/productEngagementService';
import type { MatchProduct } from '../services/match/types';
import type { GoalResult } from '../services/match/goalEngine';
import { ProductCard } from '../components/match/ProductCard';
import { AddToBagDestination, type BagDestination } from '../components/routine';
import { resolveCardDisplayName } from '../components/routine/planUtils';
import { allBagItems, findBagDuplicate } from '../services/bagIdentity';

/** Запись каталога без запроса, по которому её нашли: сравнивать не с чем. */
const asResult = (product: MatchProduct): GoalResult =>
  toGoalResult({
    product,
    score: 0,
    relevance: 0,
    bonus: 0,
    matched: [],
    matchedConcerns: [],
    matchedTraits: [],
    originVerified: true,
    signals: 0,
    hits: 0,
  });

/** `/product/:id` — карточка по ссылке и место, куда возвращает «назад». */
export function ProductScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { profile, addItemToCard, createScenario, addToast, scenarios, cosmeticBag } =
    useAppStore();
  const { t } = useTranslation(profile.language);
  const wishlist = useWishlistStore();
  const [product, setProduct] = useState<MatchProduct | null | undefined>(undefined);
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    let alive = true;
    setProduct(undefined);
    findCatalogProduct(id)
      .then((found) => {
        if (!alive) return;
        setProduct(found ?? null);
        if (found) recordEngagement(found.i, 'card_view', found.b);
      })
      .catch(() => {
        if (alive) setProduct(null);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  const result = useMemo(() => (product ? asResult(product) : null), [product]);

  const back = () => {
    const index = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof index === 'number' && index > 0) navigate(-1);
    else navigate('/match', { replace: true });
  };

  if (product === undefined)
    return (
      <div className="bg-background flex flex-1 items-center justify-center" aria-busy="true">
        <p className="text-text-secondary animate-pulse text-[15px]">{t('common.loading')}</p>
      </div>
    );

  if (!product || !result)
    return (
      <div
        className="bg-background flex flex-1 flex-col items-center justify-center px-8 text-center"
        data-testid="product-missing"
      >
        <PackageX size={36} className="text-text-tertiary" aria-hidden />
        <h1 className="text-text-primary mt-4 text-[19px] font-bold">{t('fit.missingTitle')}</h1>
        <p className="text-text-secondary mt-2 text-[15px] leading-relaxed">
          {t('fit.missingText')}
        </p>
        <button
          type="button"
          onClick={() => navigate('/match', { replace: true })}
          className="bg-primary text-text-on-primary mt-5 h-12 rounded-2xl px-6 text-[15px] font-semibold"
        >
          {t('fit.missingAction')}
        </button>
      </div>
    );

  const saved = wishlist.hasInWishlist(product.i);
  const inBag = Boolean(
    findBagDuplicate(allBagItems({ scenarios, cosmeticBag }), { catalogProductId: product.i }),
  );

  const toggleWishlist = () => {
    if (saved) {
      wishlist.removeFromWishlist(product.i);
      return;
    }
    wishlist.addToWishlist(product);
    recordEngagement(product.i, 'wishlist', product.b);
    addToast(String(t('brand.inWishlist')), 'success');
  };

  const copyName = async () => {
    const { ok, text } = await copyProductTitle(product, profile.language);
    if (ok) recordEngagement(product.i, 'copy_name', product.b);
    addToast(
      String(t(ok ? 'match.search.copied' : 'match.search.copyFailed', { title: text })),
      ok ? 'success' : 'error',
    );
  };

  const addToCard = (destination: BagDestination) => {
    const existing = scenarios.find((card) => card.id === destination.cardId);
    const name =
      existing?.name ??
      (destination.newCardName.trim() || String(t('cosmeticBag.scenarios.untitledCard')));
    const cardId = existing?.id ?? createScenario(name, []);
    addItemToCard(cardId, toBagItem(product, matchProductType(product), destination.timeOfDay));
    recordEngagement(product.i, 'add_bag', product.b);
    addToast(
      String(t('match.bag.addedTo', { name: product.n, card: resolveCardDisplayName(t, name) })),
      'success',
    );
    setChoosing(false);
  };

  return (
    <div className="flex min-h-0 flex-1 justify-center" data-testid="product-screen">
      <ProductCard
        key={product.i}
        result={result}
        inWishlist={saved}
        inBag={inBag}
        language={profile.language}
        onToggleWishlist={toggleWishlist}
        onCopyProduct={() => void copyName()}
        onAddToBag={() => setChoosing(true)}
        onBack={back}
        onOpen={(path) => navigate(path)}
        t={t}
      />
      {choosing && (
        <AddToBagDestination
          subject={product.n}
          askTimeOfDay
          initialTimeOfDay={matchProductType(product) === 'spf' ? 'am' : 'both'}
          onClose={() => setChoosing(false)}
          onConfirm={addToCard}
        />
      )}
    </div>
  );
}
