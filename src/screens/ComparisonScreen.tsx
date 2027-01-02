import { useState } from 'react';
import { ArrowLeftRight, Heart } from 'lucide-react';
import { ProductPickerSheet } from '../components/match/ProductPickerSheet';
import { DuelResult } from '../components/compare/DuelResult';
import { DuelSlot } from '../components/compare/DuelSlot';
import { PrimaryButton, ScreenHeader } from '../components/ui';
import { useDuel } from '../hooks/useDuel';
import { useGoBack } from '../hooks/useGoBack';
import { useTranslation } from '../i18n';
import { shortName, type SideKey } from '../services/comparison/duel';
import { useWishlistStore } from '../services/match/wishlistStore';
import { recordEngagement } from '../services/productEngagementService';
import { useAppStore } from '../store';

const KEYS: readonly SideKey[] = ['a', 'b'];

/** Сравнение: слева и справа средства, под ними ответ, кто лучше и чем. */
export function ComparisonScreen() {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const goBack = useGoBack();
  const { sides, loading, duel, choose } = useDuel();
  const [picking, setPicking] = useState<SideKey | null>(null);
  const { items, addToWishlist, removeFromWishlist } = useWishlistStore();

  const best = duel?.winner ? sides[duel.winner] : null;
  const wished = Boolean(best?.product && items.some(({ i }) => i === best.product!.i));
  const empty = !sides.a && !sides.b && !loading.a && !loading.b;

  return (
    <div
      className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-10"
      data-testid="comparison-screen"
    >
      <ScreenHeader title={t('comparison.title')} onBack={goBack} />
      <div className="mx-auto w-full max-w-2xl space-y-6 px-5 pt-3">
        <div className="relative grid grid-cols-2 gap-3">
          {KEYS.map((key) => (
            <DuelSlot
              key={key}
              at={key}
              side={sides[key]}
              loading={loading[key]}
              score={duel?.score[key] ?? null}
              fit={duel?.fit[key] ?? 'unknown'}
              best={duel?.winner === key}
              onPick={() => setPicking(key)}
            />
          ))}
          <span
            aria-hidden
            className="bg-surface border-background text-primary absolute top-[5.2rem] left-1/2 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full border-4"
          >
            <ArrowLeftRight size={17} />
          </span>
        </div>

        {empty && (
          <p className="text-text-secondary px-4 text-center text-[15px] leading-relaxed">
            {t('comparison.pickText')}
          </p>
        )}

        {duel && sides.a && sides.b && <DuelResult duel={duel} a={sides.a} b={sides.b} />}

        {best?.product && duel && (
          <PrimaryButton
            tone={wished ? 'soft' : 'solid'}
            data-testid="comparison-want"
            aria-pressed={wished}
            onClick={() => {
              if (wished) return removeFromWishlist(best.product!.i);
              addToWishlist(best.product!);
              recordEngagement(best.product!.i, 'wishlist', best.product!.b);
            }}
          >
            <Heart size={18} aria-hidden fill={wished ? 'currentColor' : 'none'} />
            {t(wished ? 'comparison.wanted' : 'comparison.want', {
              name: shortName(best, sides[duel.winner === 'a' ? 'b' : 'a']!),
            })}
          </PrimaryButton>
        )}
      </div>

      {picking && (
        <ProductPickerSheet
          title={String(t(picking === 'a' ? 'comparison.pickFirst' : 'comparison.pickSecond'))}
          excludeId={sides[picking === 'a' ? 'b' : 'a']?.id}
          near={sides[picking === 'a' ? 'b' : 'a']?.product}
          onClose={() => setPicking(null)}
          onPick={(id) => {
            choose(picking, id);
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}
