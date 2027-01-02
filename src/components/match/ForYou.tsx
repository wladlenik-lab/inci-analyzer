import { useEffect, useRef, type ReactNode } from 'react';
import { clsx } from 'clsx';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CirclePlus,
  Eye,
  FlaskConical,
  Heart,
  Info,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Target,
  ThumbsDown,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { useRecommendations } from '../../hooks/useRecommendations';
import { useSeen } from '../../hooks/useSeen';
import { useTranslation } from '../../i18n';
import { useInterest } from '../../services/interest/interestStore';
import type { Source } from '../../services/interest/taste';
import { GOOD_SCORE } from '../../services/match/fitFirst';
import { goalLabelKey } from '../../services/match/query/refineQuery';
import type { PickReason, ProductPick } from '../../services/match/recommend';
import type { MatchProduct } from '../../services/match/types';
import { useWishlistStore } from '../../services/match/wishlistStore';
import { recordEngagement } from '../../services/productEngagementService';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { useAppStore } from '../../store';
import { PrimaryButton, SectionTitle } from '../ui';
import { TILE, type Tile } from '../ui/tiles';
import { CatalogTile } from './CatalogLine';

const SOURCE_LOOK: Record<Source, [LucideIcon, Tile]> = {
  favorite: [Heart, 'rose'],
  seen: [Eye, 'sky'],
  liked: [Bookmark, 'peach'],
  search: [Search, 'sky'],
  page: [FlaskConical, 'lilac'],
  article: [BookOpen, 'lilac'],
  analysis: [FlaskConical, 'sage'],
};

const lookOf = (reason: PickReason): [LucideIcon, Tile] => {
  switch (reason.kind) {
    case 'gap':
      return [CirclePlus, 'peach'];
    case 'taste':
    case 'brand':
      return SOURCE_LOOK[reason.source];
    case 'goal':
      return [Target, 'sage'];
    case 'sun':
      return [Sun, 'sand'];
    case 'caution':
      return [Info, 'sand'];
    case 'formula':
      return [Sparkles, 'sand'];
  }
};

/** «Не моё»: средство уходит, его место занимает следующее. */
export function DislikeButton({ product }: { product: MatchProduct }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const addToast = useAppStore((s) => s.addToast);
  const note = useInterest((s) => s.note);
  return (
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
  );
}

/** Плитка подборки: сердечко, дизлайк и, если есть, причина на подошве карточки. */
export function PickTile({
  product,
  footer,
  selected,
  onOpen,
  testId,
}: {
  product: MatchProduct;
  footer?: ReactNode;
  selected?: boolean;
  onOpen?: (product: MatchProduct) => void;
  testId: string;
}) {
  const navigate = useNavigate();
  const note = useInterest((s) => s.note);
  const { items, addToWishlist, removeFromWishlist } = useWishlistStore();
  const wished = items.some(({ i }) => i === product.i);
  const ref = useSeen<HTMLDivElement>(product.i, (id) => note('products', id, 'shown'));
  return (
    <div ref={ref} className="animate-in fade-in flex shrink-0 duration-300">
      <CatalogTile
        product={product}
        testId={testId}
        wished={wished}
        onOpen={() => {
          if (onOpen) return onOpen(product);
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
        lead={<DislikeButton product={product} />}
        footer={footer}
        selected={selected}
      />
    </div>
  );
}

/** «Для вас»: новая подборка при каждом заходе и по кнопке. */
export function ForYou({ limit = 10 }: { limit?: number }) {
  const profile = useAppStore((s) => s.profile);
  const { t, lang } = useTranslation(profile.language);
  const navigate = useNavigate();
  const { picks, failed, refreshing, refresh } = useRecommendations(limit);
  const traces = useInterest((s) => s.products);
  const note = useInterest((s) => s.note);
  const hidden = Object.keys(traces).filter((id) => traces[id].hidden);
  const restore = () => {
    hidden.forEach((id) => note('products', id, 'back'));
    refresh();
  };
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!refreshing) strip.current?.scrollTo?.({ left: 0 });
  }, [refreshing]);

  const caption = ({ reason }: ProductPick): string => {
    switch (reason.kind) {
      case 'gap':
        return String(t(`match.picks.gap.${reason.category}`));
      case 'taste':
      case 'brand': {
        const what =
          reason.kind === 'brand'
            ? reason.brand
            : (lang === 'ru' && getRuIngredientDisplayName(reason.active)) || reason.active;
        return String(t(`match.picks.because.${reason.source}`, { what }));
      }
      case 'goal':
        return String(t('match.picks.goal', { goal: String(t(goalLabelKey(reason.goal))) }));
      case 'caution':
        return String(
          t('match.picks.caution', {
            why: reason.why.charAt(0).toLowerCase() + reason.why.slice(1),
          }),
        );
      case 'sun':
      case 'formula':
        return String(t(`match.picks.${reason.kind}`));
    }
  };

  return (
    <section className="space-y-3" data-testid="match-picks">
      <div>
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
        <p className="text-text-secondary mt-0.5 text-[14px]">
          {t(profile.personalized ? 'match.picks.text' : 'match.picks.textGuest', {
            score: GOOD_SCORE,
          })}
        </p>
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

      {(failed && !picks) || (picks?.length === 0 && !refreshing) ? (
        <div className="bg-surface-secondary rounded-3xl px-5 py-6 text-center">
          <p className="text-text-secondary text-[15px] leading-snug">
            {t(failed ? 'match.picks.failed' : 'match.picks.empty')}
          </p>
          {failed ? (
            <PrimaryButton tone="soft" className="mx-auto mt-4 max-w-48" onClick={refresh}>
              {t('match.picks.retry')}
            </PrimaryButton>
          ) : (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {hidden.length > 0 && (
                <PrimaryButton
                  tone="soft"
                  className="max-w-48"
                  data-testid="picks-restore"
                  onClick={restore}
                >
                  {t('match.picks.restore')}
                </PrimaryButton>
              )}
              <PrimaryButton
                tone="soft"
                className="max-w-48"
                data-testid="picks-edit"
                onClick={() => navigate('/profile', { state: { edit: 'skinType' } })}
              >
                {t('match.picks.edit')}
              </PrimaryButton>
            </div>
          )}
        </div>
      ) : (
        <div
          ref={strip}
          className="no-scrollbar -mx-5 flex items-stretch gap-3 overflow-x-auto px-5 pb-1"
          aria-busy={refreshing || !picks}
        >
          {picks
            ? picks.map((pick) => {
                const [Icon, tile] = lookOf(pick.reason);
                return (
                  <PickTile
                    key={pick.product.i}
                    product={pick.product}
                    testId="match-pick"
                    footer={
                      <p
                        data-testid="pick-reason"
                        className={clsx(
                          'text-text-primary flex min-h-13 items-center gap-2 px-3 py-2 text-[13px] leading-tight font-medium',
                          TILE[tile],
                        )}
                      >
                        <Icon size={16} className="shrink-0 opacity-70" aria-hidden />
                        <span className="line-clamp-2 min-w-0 break-words">{caption(pick)}</span>
                      </p>
                    }
                  />
                );
              })
            : Array.from({ length: 3 }, (_, i) => (
                <div
                  key={i}
                  className="bg-surface-secondary h-80 w-44 shrink-0 animate-pulse rounded-3xl"
                  aria-hidden
                />
              ))}
        </div>
      )}
    </section>
  );
}
