import { useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import {
  Check,
  Coins,
  Droplet,
  FlaskConical,
  Flower2,
  Heart,
  MoonStar,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from '../../i18n';
import {
  shortName,
  type Duel,
  type DuelGoal,
  type DuelReason,
  type DuelRow,
  type DuelSide,
  type SideKey,
} from '../../services/comparison/duel';
import type { IngredientCard } from '../../services/ingredients/types';
import { useAppStore } from '../../store';
import { IngredientSheet } from '../ingredients/IngredientSheet';

const ROW_ICON: Record<DuelRow['id'], LucideIcon> = {
  fit: Heart,
  formula: FlaskConical,
  actives: Sparkles,
  fragrance: Flower2,
  pores: Droplet,
  price: Coins,
};
const GOALS_FIRST = 5;
const CHIPS_FIRST = 6;

const Card = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className="bg-surface border-border-main rounded-[28px] border px-4 py-5">
    {title && (
      <h2 className="text-text-primary mb-4 font-serif text-[20px] leading-tight font-bold">
        {title}
      </h2>
    )}
    {children}
  </section>
);

function Verdict({ duel, a, b }: { duel: Duel; a: DuelSide; b: DuelSide }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const best = duel.winner === 'a' ? a : duel.winner === 'b' ? b : null;
  const say = (reason: DuelReason): string => {
    switch (reason.kind) {
      case 'goals':
        return String(
          t('comparison.why.goals', {
            goals: reason.goals
              .map((goal) => String(t(`ingredientCard.goal.${goal}`)).toLowerCase())
              .join(', '),
          }),
        );
      case 'formula':
      case 'actives':
        return String(t(`comparison.why.${reason.kind}`, { own: reason.own, other: reason.other }));
      default:
        return String(t(`comparison.why.${reason.kind}`));
    }
  };
  return (
    <section data-testid="comparison-verdict" data-outcome={duel.outcome} className="px-1">
      <h2 className="text-text-primary font-serif text-[25px] leading-[1.15] font-bold">
        {best
          ? t('comparison.verdict.winner', { name: shortName(best, best === a ? b : a) })
          : t(`comparison.verdict.${duel.outcome}`)}
      </h2>
      {best ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {duel.reasons.map((reason) => (
            <li
              key={reason.kind}
              data-testid="comparison-reason"
              className="bg-primary-soft text-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[14px] leading-none font-semibold"
            >
              <Check size={15} strokeWidth={3} aria-hidden />
              {say(reason)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-text-secondary mt-1.5 text-[15px] leading-snug">
          {t(`comparison.hint.${duel.outcome}`, { percent: duel.overlap })}
        </p>
      )}
    </section>
  );
}

function Rows({ rows }: { rows: DuelRow[] }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const value = (raw: string | number, good: boolean) => (
    <span
      className={clsx(
        'min-w-0 leading-tight',
        typeof raw === 'number' ? 'metric-value text-[22px]' : 'text-[15px]',
        good ? 'text-primary font-bold' : 'text-text-secondary font-medium',
      )}
    >
      {typeof raw === 'number' ? raw : t(raw)}
    </span>
  );
  return (
    <section
      className="bg-surface border-border-main divide-border-light divide-y rounded-[28px] border px-3"
      data-testid="comparison-rows"
    >
      {rows.map(({ id, a, b, better }) => {
        const Icon = ROW_ICON[id];
        return (
          <div
            key={id}
            data-testid={`comparison-row-${id}`}
            data-better={better ?? undefined}
            className="grid min-h-16 grid-cols-[1fr_6rem_1fr] items-center gap-2 py-2 text-center"
          >
            {value(a, better === 'a')}
            <span className="text-text-tertiary flex flex-col items-center gap-1 text-[13px] leading-tight">
              <Icon size={17} aria-hidden />
              {t(`comparison.row.${id}`)}
            </span>
            {value(b, better === 'b')}
          </div>
        );
      })}
    </section>
  );
}

/** Полоски навстречу друг другу: чья длиннее, тот сильнее закрывает цель. */
function Goals({ goals }: { goals: DuelGoal[] }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const [all, setAll] = useState(false);
  if (goals.length === 0) return null;
  const most = Math.max(...goals.flatMap(({ a, b }) => [a, b]), 1);
  const bar = (count: number, key: SideKey) => (
    <span className={clsx('flex h-3 items-center', key === 'a' && 'justify-end')}>
      <span
        className={clsx('h-full rounded-full', key === 'a' ? 'bg-primary' : 'bg-evening')}
        style={{ width: count === 0 ? 0 : `${Math.max(12, (count / most) * 100)}%` }}
      />
      {count === 0 && <span className="bg-border-main h-1.5 w-1.5 rounded-full" />}
    </span>
  );
  return (
    <Card title={String(t('comparison.goals'))}>
      <ul className="space-y-3.5" data-testid="comparison-goals">
        {goals.slice(0, all ? undefined : GOALS_FIRST).map(({ goal, a, b, mine }) => (
          <li
            key={goal}
            className="grid grid-cols-[1fr_7rem_1fr] items-center gap-2.5"
            aria-label={`${t(`ingredientCard.goal.${goal}`)}: ${a} / ${b}`}
          >
            {bar(a, 'a')}
            <span
              className={clsx(
                'text-center text-[14px] leading-tight',
                mine ? 'text-text-primary font-bold' : 'text-text-secondary',
              )}
            >
              {t(`ingredientCard.goal.${goal}`)}
            </span>
            {bar(b, 'b')}
          </li>
        ))}
      </ul>
      {goals.length > GOALS_FIRST && !all && (
        <button
          type="button"
          data-testid="comparison-goals-all"
          onClick={() => setAll(true)}
          className="text-primary mx-auto mt-3 -mb-2 block min-h-11 px-4 text-[14px] font-semibold"
        >
          {t('comparison.more')}
        </button>
      )}
    </Card>
  );
}

function Chips({
  title,
  cards,
  tone,
  onOpen,
}: {
  title: string;
  cards: IngredientCard[];
  tone: string;
  onOpen: (name: string) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const [all, setAll] = useState(false);
  if (cards.length === 0) return null;
  const rest = cards.length - CHIPS_FIRST;
  return (
    <div>
      <h3 className="text-text-secondary mb-2 truncate text-[14px]">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {cards.slice(0, all ? undefined : CHIPS_FIRST).map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => onOpen(card.id)}
            className={clsx(
              'text-text-primary min-h-9 rounded-full px-3.5 text-left text-[14px] font-medium',
              tone,
            )}
          >
            {card.name}
          </button>
        ))}
        {rest > 0 && !all && (
          <button
            type="button"
            onClick={() => setAll(true)}
            aria-label={String(t('comparison.more'))}
            className="text-primary min-h-9 rounded-full px-3 text-[14px] font-semibold"
          >
            +{rest}
          </button>
        )}
      </div>
    </div>
  );
}

export function DuelResult({ duel, a, b }: { duel: Duel; a: DuelSide; b: DuelSide }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const [opened, setOpened] = useState<string | null>(null);
  const { shared, only, together, outcome } = duel;
  const Pair = together === 'fine' ? ShieldCheck : MoonStar;
  return (
    <div className="space-y-5">
      <Verdict duel={duel} a={a} b={b} />
      <Rows rows={duel.rows} />
      <Goals goals={duel.goals} />
      {shared.length + only.a.length + only.b.length > 0 && (
        <Card title={String(t('comparison.actives'))}>
          <div className="space-y-4" data-testid="comparison-actives">
            <Chips title={shortName(a, b)} cards={only.a} tone="bg-tile-sage" onOpen={setOpened} />
            <Chips title={shortName(b, a)} cards={only.b} tone="bg-tile-lilac" onOpen={setOpened} />
            <Chips
              title={String(t('comparison.shared'))}
              cards={shared}
              tone="bg-surface-secondary"
              onOpen={setOpened}
            />
          </div>
        </Card>
      )}
      {outcome !== 'same' && (
        <p
          data-testid="comparison-together"
          data-together={together}
          className={clsx(
            'text-text-primary flex items-center gap-3 rounded-3xl px-4 py-3.5 text-[15px] leading-snug font-medium',
            together === 'fine' ? 'bg-tile-sage' : 'bg-tile-sand',
          )}
        >
          <Pair size={20} className="text-primary shrink-0" aria-hidden />
          {t(`comparison.together.${together}`)}
        </p>
      )}
      {opened && <IngredientSheet name={opened} onClose={() => setOpened(null)} />}
    </div>
  );
}
