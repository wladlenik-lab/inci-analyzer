import { useEffect, useRef, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { CalendarDays, Check, Moon, Plus, RefreshCw, Sun, type LucideIcon } from 'lucide-react';
import type { RoutineShelvesState } from '../../hooks/useRoutineShelves';
import { useTranslation } from '../../i18n';
import {
  SHELF_SIZE,
  shelfActiveTags,
  type ShelfPhase,
  type ShelfSpec,
} from '../../services/match/routineShelves';
import type { MatchProduct } from '../../services/match/types';
import { useAppStore } from '../../store';
import { translateActiveTag } from '../routine/planUtils';
import { PrimaryButton, Thumb } from '../ui';
import { TILE, type Tile } from '../ui/tiles';
import { PickTile } from './ForYou';

const PHASE: Record<ShelfPhase, [LucideIcon, Tile]> = {
  am: [Sun, 'sand'],
  pm: [Moon, 'lilac'],
  weekly: [CalendarDays, 'sky'],
};

function StepHead({
  number,
  done = false,
  title,
  text,
  action,
}: {
  number: number;
  done?: boolean;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={clsx(
          'metric-value flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold',
          done ? 'bg-primary text-text-on-primary' : 'bg-primary-soft text-primary',
        )}
      >
        {done ? <Check size={18} strokeWidth={3} aria-hidden /> : number}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <h3 className="text-text-primary text-[18px] leading-tight font-bold">{title}</h3>
        {text && <p className="text-text-secondary mt-1 text-[14px] leading-snug">{text}</p>}
      </div>
      {action}
    </div>
  );
}

/** Шаги ухода лентами: листай вбок, нажми «Выбрать». Общий для «Подбора» и мастера ухода. */
export function RoutineShelves({
  routine,
  tapChooses = false,
}: {
  routine: RoutineShelvesState;
  /** Нажатие на плитку выбирает средство, а не открывает его карточку. */
  tapChooses?: boolean;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const { plan, chosen, choose, failed } = routine;

  const names = (list: readonly { name: string }[]): string => {
    const shown = list.slice(0, 2).map(({ name }) => name);
    const rest = list.length - shown.length;
    return shown.join(', ') + (rest > 0 ? ` ${t('match.shelves.more', { count: rest })}` : '');
  };

  const about = (spec: ShelfSpec): string => {
    const owned = routine.ownedFor(spec);
    const actives = shelfActiveTags(spec)
      .map((tag) => translateActiveTag(t as never, tag))
      .join(', ');
    const exactness = routine.exactness(spec);
    return [
      spec.phases.length === 2 && t('match.shelves.both'),
      spec.remover && t('match.shelves.removerText'),
      actives &&
        t(exactness === 'none' ? 'match.shelves.noActive' : 'match.shelves.actives', { actives }),
      !spec.remover && owned.length > 0 && t('match.shelves.owned', { names: names(owned) }),
    ]
      .filter(Boolean)
      .join('. ');
  };

  return (
    <div className="space-y-9" data-testid="routine-shelves">
      {failed && (
        <div className="bg-surface-secondary rounded-3xl px-5 py-6 text-center">
          <p className="text-text-secondary text-[15px]">{t('match.error')}</p>
          <PrimaryButton
            tone="soft"
            className="mx-auto mt-4 max-w-48"
            data-testid="routine-retry"
            onClick={routine.retry}
          >
            {t('match.picks.retry')}
          </PrimaryButton>
        </div>
      )}
      {(Object.keys(PHASE) as ShelfPhase[]).map((phase) => {
        const [Icon, tile] = PHASE[phase];
        return (
          <section key={phase} className="space-y-6" data-testid={`routine-phase-${phase}`}>
            <h2 className="text-text-primary flex items-center gap-3 font-serif text-[24px] font-bold">
              <span
                className={clsx(
                  'flex h-11 w-11 items-center justify-center rounded-2xl',
                  TILE[tile],
                )}
              >
                <Icon size={21} aria-hidden />
              </span>
              {t(`match.shelves.phase.${phase}`)}
            </h2>
            {plan[phase].map(({ kind, spec }, index) => {
              const title = String(t(`match.shelves.step.${spec.remover ? 'remover' : spec.type}`));
              const picked = chosen[spec.id];
              if (kind === 'same')
                return (
                  <div key={`same-${spec.id}`} className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <StepHead
                        number={index + 1}
                        done={Boolean(picked)}
                        title={title}
                        text={picked ? picked.n : t('match.shelves.same')}
                      />
                    </div>
                    {picked && (
                      <Thumb
                        src={picked.img}
                        name={picked.n}
                        brand={picked.b}
                        category={picked.c[0]}
                      />
                    )}
                  </div>
                );
              return (
                <Shelf
                  key={spec.id}
                  spec={spec}
                  products={routine.productsOf(spec)}
                  picked={picked}
                  onChoose={(product) => choose(spec, product)}
                  onOpen={tapChooses ? (product) => choose(spec, product) : undefined}
                  head={
                    <StepHead
                      number={index + 1}
                      done={Boolean(picked)}
                      title={title}
                      text={about(spec)}
                      action={
                        <button
                          type="button"
                          data-testid={`shelf-refresh-${spec.id}`}
                          aria-label={`${t('match.shelves.refresh')}: ${title}`}
                          disabled={routine.refreshing !== null || !routine.productsOf(spec)}
                          onClick={() => routine.refresh(spec)}
                          className="text-primary flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
                        >
                          <RefreshCw
                            size={18}
                            className={routine.refreshing === spec.id ? 'animate-spin' : undefined}
                            aria-hidden
                          />
                        </button>
                      }
                    />
                  }
                />
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

function Shelf({
  spec,
  head,
  products,
  picked,
  onChoose,
  onOpen,
}: {
  spec: ShelfSpec;
  head: ReactNode;
  products: MatchProduct[] | null;
  picked?: MatchProduct;
  onChoose: (product: MatchProduct) => void;
  onOpen?: (product: MatchProduct) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const strip = useRef<HTMLDivElement>(null);
  const first = products?.[0]?.i;
  useEffect(() => {
    strip.current?.scrollTo?.({ left: 0 });
  }, [first]);

  return (
    <div className="space-y-3" data-testid={`shelf-${spec.id}`}>
      {head}
      {products?.length === 0 ? (
        <p className="bg-surface-secondary text-text-secondary rounded-3xl px-5 py-5 text-[15px] leading-snug">
          {t('match.shelves.empty')}
        </p>
      ) : (
        <div
          ref={strip}
          className="no-scrollbar -mx-5 flex items-stretch gap-3 overflow-x-auto px-5 pb-1"
          aria-busy={!products}
        >
          {products
            ? products.slice(0, SHELF_SIZE + 1).map((product) => {
                const on = picked?.i === product.i;
                return (
                  <PickTile
                    key={product.i}
                    product={product}
                    testId="shelf-product"
                    selected={on}
                    onOpen={onOpen}
                    footer={
                      <button
                        type="button"
                        aria-pressed={on}
                        data-testid="shelf-choose"
                        aria-label={`${t(on ? 'match.shelves.chosen' : 'match.shelves.choose')}: ${product.n}`}
                        onClick={() => onChoose(product)}
                        className={clsx(
                          'flex min-h-12 items-center justify-center gap-1.5 text-[14px] font-semibold',
                          on ? 'bg-primary text-text-on-primary' : 'bg-primary-soft text-primary',
                        )}
                      >
                        {on ? <Check size={17} aria-hidden /> : <Plus size={17} aria-hidden />}
                        {t(on ? 'match.shelves.chosen' : 'match.shelves.choose')}
                      </button>
                    }
                  />
                );
              })
            : Array.from({ length: 3 }, (_, i) => (
                <span
                  key={i}
                  aria-hidden
                  className="bg-surface-secondary h-80 w-44 shrink-0 animate-pulse rounded-3xl"
                />
              ))}
        </div>
      )}
    </div>
  );
}
