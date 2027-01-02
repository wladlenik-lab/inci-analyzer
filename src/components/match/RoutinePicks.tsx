import { useLayoutEffect, useMemo, type RefObject } from 'react';
import {
  useRoutineShelves,
  routineSession,
  type RoutinePicked,
} from '../../hooks/useRoutineShelves';
import { useTranslation } from '../../i18n';
import type { MatchDb } from '../../services/match/productDb';
import {
  readExplicitBudget,
  readExplicitPriceClass,
} from '../../services/match/shoppingPreferences';
import { useAppStore } from '../../store';
import type { CosmeticBagItem, CosmeticGoal } from '../../types';
import { Thumb } from '../ui';
import { RoutineShelves } from './RoutineShelves';

/** «Уход целиком» в «Подборе»: ленты шагов и корзинка выбранного внизу. */
export function RoutinePicks({
  db,
  goals,
  owned,
  scroller,
  onAdd,
}: {
  db: MatchDb;
  goals: CosmeticGoal[];
  owned: readonly CosmeticBagItem[];
  scroller: RefObject<HTMLDivElement | null>;
  /** `done` вызывается, когда средства записаны: выбор больше не нужен. */
  onAdd: (picked: RoutinePicked[], done: () => void) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  // Цену шагам называем, только если человек сам её назвал в подборе.
  const options = useMemo(
    () => ({
      priceClass: readExplicitPriceClass() ?? undefined,
      budget: readExplicitBudget() ?? undefined,
    }),
    [],
  );
  const routine = useRoutineShelves(db, goals, owned, options);
  const { picked, clearChosen } = routine;

  // Вернулись из карточки средства — стоим на том же шаге.
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = routineSession.scroll;
  }, [scroller]);

  return (
    <div className="space-y-6 px-5 pt-2 pb-20" data-testid="routine-picks">
      <p className="text-text-secondary text-[15px] leading-snug">{t('match.shelves.hint')}</p>
      <RoutineShelves routine={routine} />
      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(var(--tabbar-h)+10px)] z-[45] mx-auto max-w-120 px-4">
          <div className="bg-surface border-border-main flex items-center gap-3 rounded-3xl border p-2.5 pl-3 shadow-xl">
            <span className="flex shrink-0 -space-x-7">
              {picked.slice(-3).map(({ product }) => (
                <span key={product.i} className="ring-surface rounded-2xl ring-2">
                  <Thumb
                    src={product.img}
                    name={product.n}
                    brand={product.b}
                    category={product.c[0]}
                    size="sm"
                  />
                </span>
              ))}
            </span>
            <span
              className="text-text-primary min-w-0 flex-1 truncate text-[15px] font-semibold"
              data-testid="routine-count"
              aria-live="polite"
            >
              {t('match.shelves.bar', { count: picked.length })}
            </span>
            <button
              type="button"
              data-testid="match-routine-add-all"
              onClick={() => onAdd(picked, clearChosen)}
              className="bg-primary text-text-on-primary min-h-12 shrink-0 rounded-full px-6 text-[15px] font-semibold"
            >
              {t('match.shelves.add')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
