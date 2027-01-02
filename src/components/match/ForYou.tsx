import { useEffect, useRef } from 'react';
import { clsx } from 'clsx';
import { ArrowRight, RefreshCw, ThumbsDown } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useRecommendations } from '../../hooks/useRecommendations';
import { useSeen } from '../../hooks/useSeen';
import { useTranslation } from '../../i18n';
import { useInterest } from '../../services/interest/interestStore';
import { goalLabelKey } from '../../services/match/query/refineQuery';
import type { ProductPick } from '../../services/match/recommend';
import { useWishlistStore } from '../../services/match/wishlistStore';
import { recordEngagement } from '../../services/productEngagementService';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { useAppStore } from '../../store';
import { SectionTitle } from '../ui';
import { TILE } from '../ui/tiles';
import { CatalogTile } from './CatalogLine';

function Pick({ pick, caption }: { pick: ProductPick; caption: string }) {
  const { product } = pick;
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const note = useInterest((s) => s.note);
  const { items, addToWishlist, removeFromWishlist } = useWishlistStore();
  const addToast = useAppStore((s) => s.addToast);
  const wished = items.some(({ i }) => i === product.i);
  const ref = useSeen<HTMLDivElement>(product.i, (id) => note('products', id, 'shown'));

  return (
    <div ref={ref} className="relative flex w-40 shrink-0 flex-col">
      <p className="text-text-secondary mb-1.5 line-clamp-2 min-h-8 px-1 text-[12px] leading-tight">
        {caption}
      </p>
      <CatalogTile
        product={product}
        testId="match-pick"
        wished={wished}
        onOpen={() => {
          recordEngagement(product.i, 'card_view', product.b);
          navigate(`/product/${encodeURIComponent(product.i)}`);
        }}
        onToggleWish={() => {
          if (wished) {
            removeFromWishlist(product.i);
            note('products', product.i, 'unliked');
            return;
          }
          addToWishlist(product);
          recordEngagement(product.i, 'wishlist', product.b);
        }}
        lead={
          <button
            type="button"
            data-testid="pick-hide"
            aria-label={`${t('match.picks.hide')}: ${product.n}`}
            title={String(t('match.picks.hide'))}
            onClick={() => {
              note('products', product.i, 'hidden');
              addToast(String(t('match.picks.hidden')), 'info', 5000, {
                label: String(t('match.picks.undo')),
                onClick: () => note('products', product.i, 'back'),
              });
            }}
            className="text-text-tertiary absolute top-1 left-1 flex h-11 w-11 items-center justify-center rounded-full"
          >
            <ThumbsDown size={18} aria-hidden />
          </button>
        }
      />
    </div>
  );
}

/** «Для вас»: новая подборка при каждом заходе и по кнопке. */
export function ForYou({ place, limit = 8 }: { place: string; limit?: number }) {
  const profile = useAppStore((s) => s.profile);
  const { t, lang } = useTranslation(profile.language);
  const navigate = useNavigate();
  const { picks, refreshing, refresh } = useRecommendations(place, limit);
  const strip = useRef<HTMLDivElement>(null);
  const first = picks?.[0]?.product.i;
  useEffect(() => {
    strip.current?.scrollTo?.({ left: 0 });
  }, [first]);

  const caption = ({ reason }: ProductPick): string => {
    switch (reason.kind) {
      case 'gap':
        return String(t(`match.picks.gap.${reason.category}`));
      case 'taste': {
        const active =
          (lang === 'ru' && getRuIngredientDisplayName(reason.active)) || reason.active;
        return String(t('match.picks.taste', { active }));
      }
      case 'brand':
        return String(t('match.picks.brand', { brand: reason.brand }));
      case 'goal':
        return String(t('match.picks.goal', { goal: String(t(goalLabelKey(reason.goal))) }));
      case 'sun':
        return String(t('match.picks.sun'));
      case 'formula':
        return String(t('match.picks.formula'));
    }
  };

  // Всё скрыли или ничего не прошло проверку: пустую ленту не показываем.
  if (picks?.length === 0 && !refreshing) return null;
  return (
    <section className="space-y-3" data-testid="match-picks">
      <div className="flex items-start justify-between gap-2">
        <SectionTitle>{t('match.picks.title')}</SectionTitle>
        <button
          type="button"
          data-testid="picks-refresh"
          onClick={refresh}
          disabled={refreshing || !picks}
          className="text-primary -my-2 flex min-h-11 shrink-0 items-center gap-1.5 text-[14px] font-semibold disabled:opacity-50"
        >
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : undefined} aria-hidden />
          {t('match.picks.refresh')}
        </button>
      </div>

      {!profile.personalized && (
        <button
          type="button"
          data-testid="match-picks-profile"
          onClick={() => navigate('/profile', { state: { edit: 'skinType' } })}
          className={clsx(
            'flex w-full items-center gap-3 rounded-3xl px-4 py-3.5 text-left',
            TILE.peach,
          )}
        >
          <span className="min-w-0 flex-1">
            <span className="text-text-primary block text-[15px] leading-tight font-semibold">
              {t('match.picks.askTitle')}
            </span>
            <span className="text-text-secondary mt-0.5 block text-[13px] leading-snug">
              {t('match.picks.askText')}
            </span>
          </span>
          <ArrowRight size={18} aria-hidden className="text-text-secondary shrink-0" />
        </button>
      )}

      <div
        ref={strip}
        className="no-scrollbar -mx-5 flex items-stretch gap-3 overflow-x-auto px-5 pb-1"
        aria-busy={refreshing || !picks}
      >
        {picks
          ? picks.map((pick) => <Pick key={pick.product.i} pick={pick} caption={caption(pick)} />)
          : Array.from({ length: 3 }, (_, i) => (
              <div
                key={i}
                className="bg-surface-secondary mt-9 h-64 w-40 shrink-0 animate-pulse rounded-3xl"
                aria-hidden
              />
            ))}
      </div>
    </section>
  );
}
