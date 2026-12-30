import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { clsx } from 'clsx';
import { ArrowRight } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchDb } from '../../services/match/productDb';
import { profilePicks } from '../../services/match/profilePicks';
import { useWishlistStore } from '../../services/match/wishlistStore';
import { recordEngagement } from '../../services/productEngagementService';
import { SectionTitle } from '../ui';
import { TILE } from '../ui/tiles';
import { CatalogTile } from './CatalogLine';

/** «Для вашей кожи»: лента под профиль или приглашение его заполнить. */
export function ProfilePicks({ db }: { db: MatchDb }) {
  const navigate = useNavigate();
  const profile = useAppStore((s) => s.profile);
  const { t } = useTranslation(profile.language);
  const { items, addToWishlist, removeFromWishlist } = useWishlistStore();
  const [picks, setPicks] = useState<GoalResult[]>([]);

  useEffect(() => {
    // Пустой список не меняем на новый пустой: это лишняя перерисовка, а то и цикл.
    if (!profile.personalized) return setPicks((prev) => (prev.length > 0 ? [] : prev));
    let alive = true;
    // Сначала экран, потом подсчёт: лента не должна задерживать первый показ.
    const timer = setTimeout(() => {
      profilePicks(db, profile)
        .then((found) => alive && setPicks(found))
        .catch(() => {});
    }, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [db, profile]);

  if (!profile.personalized)
    return (
      <button
        type="button"
        data-testid="match-picks-profile"
        onClick={() => navigate('/profile', { state: { edit: 'skinType' } })}
        className={clsx('flex w-full items-center gap-4 rounded-3xl p-5 text-left', TILE.peach)}
      >
        <span className="min-w-0 flex-1">
          <span className="text-text-primary block font-serif text-[21px] leading-tight font-bold">
            {t('match.picks.askTitle')}
          </span>
          <span className="text-text-secondary mt-1 block text-[14px] leading-snug">
            {t('match.picks.askText')}
          </span>
        </span>
        <ArrowRight size={20} aria-hidden className="text-text-secondary shrink-0" />
      </button>
    );

  if (picks.length === 0) return null;
  return (
    <section className="space-y-3" data-testid="match-picks">
      <SectionTitle hint={t('match.picks.hint')}>{t('match.picks.title')}</SectionTitle>
      <div className="no-scrollbar -mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
        {picks.map(({ product }) => {
          const wished = items.some(({ i }) => i === product.i);
          return (
            <CatalogTile
              key={product.i}
              product={product}
              testId="match-pick"
              wished={wished}
              onOpen={() => {
                recordEngagement(product.i, 'card_view', product.b);
                navigate(`/product/${encodeURIComponent(product.i)}`);
              }}
              onToggleWish={() => {
                if (wished) return removeFromWishlist(product.i);
                addToWishlist(product);
                recordEngagement(product.i, 'wishlist', product.b);
              }}
            />
          );
        })}
      </div>
    </section>
  );
}
