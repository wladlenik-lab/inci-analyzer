/**
 * RoutineStage — общий этап «средства по шагам рутины».
 *
 * Один компонент на два входа: мастер карточки в косметичке («Подобрать
 * рутину») и режим «Собрать рутину» в «Мэтче». Раньше это были два разных
 * экрана с одной идеей и разным поведением, и человек, который увидел подбор в
 * «Мэтче», не находил его в косметичке — а именно там он решает, что купить.
 *
 * Что здесь принципиально:
 *  • порядок — лестница ухода (умывание → … → крем → SPF), а не порядок, в
 *    котором движок закрывал шаги: список читается как инструкция;
 *  • галочка снимает средство с записи в косметичку, и только: она не меняет
 *    подбор и не удаляет шаг;
 *  • «выбрать другое» и строка поиска внутри шага идут через тот же
 *    ранжировщик, что и выдача «Мэтча» (`rankWithin`), поэтому шаг и поиск не
 *    могут ответить по-разному на одни и те же слова;
 *  • пустой шаг — честная пустота с объяснением, а не ближайшее попавшееся
 *    средство.
 *
 * Компонент presentational: состояние выбора живёт у вызвавшего экрана
 * (`RoutineSelection` в routineProducts), здесь только отображение и запросы на
 * изменения.
 */
import { useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { ArrowLeftRight, RefreshCw, Search, X } from 'lucide-react';
import type { CosmeticGoal, ProductType } from '../../types';
import type { ResolvedStep } from '../../services/match/routineProducts';
import type { MatchProduct } from '../../services/match/types';
import { isHairType, isOccasionalType, ladderRank } from '../../data/goalSynergy';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { CheckMark, GlancePills, Thumb } from '../ui';
import { useProductGlance } from '../../hooks/useProductGlance';

type Phase = 'am' | 'pm' | 'weekly' | 'hair';

const phaseOf = (step: ResolvedStep): Phase => {
  const type = step.pick.productType;
  if (isHairType(type)) return 'hair';
  if (isOccasionalType(type)) return 'weekly';
  return step.pick.phases.includes('am') ? 'am' : 'pm';
};

const PHASE_ORDER: Phase[] = ['am', 'pm', 'weekly', 'hair'];
const PHASE_KEYS: Record<Phase, string> = {
  am: 'match.builder.phaseAm',
  pm: 'match.builder.phasePm',
  weekly: 'match.builder.phaseWeekly',
  hair: 'match.builder.phaseHair',
};

type T = (key: string, params?: Record<string, unknown>) => string;

interface RoutineStageProps {
  steps: ResolvedStep[];
  goals: CosmeticGoal[];
  language: 'ru' | 'en';
  /** id карточек, которые уже лежат в косметичке (по всем карточкам сразу). */
  bagIds: Set<string>;
  onToggleInclusion: (productId: string) => void;
  /** Открыть список кандидатов шага и выбрать другой. */
  onSwap: (stepKey: string, productId: string) => void;
  /** Текстовая просьба внутри шага: «от Косрикс», «без отдушки». */
  onQuery: (stepKey: string, query: string) => void;
  onClearOverride: (stepKey: string) => void;
  onAddOne: (step: ResolvedStep) => void;
  onAddAll: () => void;
  onWishlistAll: () => void;
  /** Пересобрать всё (`keys = []`) или отмеченные шаги. */
  onRebuild: (keys: string[]) => void;
  /** Шаг «назад» есть не у каждого вызывающего экрана. */
  onBack?: () => void;
  /** В мастере косметички свои кнопки подтверждения — общий низ не нужен. */
  variant?: 'page' | 'embedded';
  t: T;
}

export function RoutineStage({
  steps,
  language,
  bagIds,
  onToggleInclusion,
  onSwap,
  onQuery,
  onClearOverride,
  onAddOne,
  onAddAll,
  onWishlistAll,
  onRebuild,
  onBack,
  variant = 'page',
  t,
}: RoutineStageProps) {
  const [openRebuild, setOpenRebuild] = useState(false);
  const [rebuildKeys, setRebuildKeys] = useState<string[]>([]);

  const picked = steps.filter((s) => s.product);
  const selected = picked.filter((s) => s.included);
  const grouped = PHASE_ORDER.map((phase) => ({
    phase,
    items: steps
      .filter((s) => phaseOf(s) === phase)
      .sort((a, b) => ladderRank(a.pick.productType) - ladderRank(b.pick.productType)),
  })).filter((g) => g.items.length > 0);

  const confirmRebuild = () => {
    setOpenRebuild(false);
    onRebuild(rebuildKeys);
    setRebuildKeys([]);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="routine-stage">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <p className="text-text-secondary mb-3 font-sans text-[14px] leading-snug">
          {String(t('match.builder.subtitle'))}
        </p>

        {steps.some((s) => s.pick.required && !s.product) && (
          <p
            className="border-border-light bg-surface-secondary text-text-secondary mb-3 rounded-2xl border px-3 py-2 font-sans text-[14px] leading-snug"
            data-testid="routine-unmet"
          >
            {t('match.builder.unmet', {
              steps: steps
                .filter((s) => s.pick.required && !s.product)
                .map((s) => getProductTypeLabel(t, s.pick.productType))
                .join(', '),
            })}{' '}
            {t('match.builder.unmetNote')}
          </p>
        )}

        {grouped.map((group) => (
          <section key={group.phase} className="mb-5">
            <h3 className="text-text-primary mb-3 font-serif text-[21px] font-bold">
              {t(PHASE_KEYS[group.phase])}
            </h3>
            <div className="flex flex-col gap-3">
              {group.items.map((step) => (
                <StepCard
                  key={step.key}
                  step={step}
                  language={language}
                  variant={variant}
                  inBag={step.product ? bagIds.has(step.product.i) : false}
                  onToggleInclusion={onToggleInclusion}
                  onSwap={onSwap}
                  onQuery={onQuery}
                  onClearOverride={onClearOverride}
                  onAddOne={onAddOne}
                  t={t}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Нижняя панель: пересборка + куда положить. В embedded-режиме (мастер
          косметички) запись делает сам мастер, поэтому здесь только пересборка. */}
      <div className="border-border-light bg-surface shrink-0 border-t px-5 py-3">
        {openRebuild ? (
          <div data-testid="routine-rebuild-sheet">
            <p className="text-text-primary font-sans text-[14px] font-semibold">
              {t('match.builder.rebuildSheetTitle')}
            </p>
            <p className="text-text-tertiary mt-0.5 font-sans text-[13px] leading-snug">
              {t('match.builder.rebuildSheetNote')}
            </p>
            <div className="mt-2 max-h-40 overflow-y-auto">
              <label className="text-text-secondary flex items-center gap-2 font-sans text-[14px]">
                <input
                  type="checkbox"
                  data-testid="routine-rebuild-all-input"
                  checked={rebuildKeys.length === steps.length && steps.length > 0}
                  onChange={(e) => setRebuildKeys(e.target.checked ? steps.map((s) => s.key) : [])}
                />
                {t('match.builder.rebuildAll')}
              </label>
              {steps.map((s) => (
                <label
                  key={s.key}
                  className="text-text-secondary flex items-center gap-2 py-1 font-sans text-[14px]"
                >
                  <input
                    type="checkbox"
                    data-testid={`routine-rebuild-pick-${s.key}`}
                    checked={rebuildKeys.includes(s.key)}
                    onChange={(e) =>
                      setRebuildKeys((prev) =>
                        e.target.checked ? [...prev, s.key] : prev.filter((k) => k !== s.key),
                      )
                    }
                  />
                  {getProductTypeLabel(t, s.pick.productType)}
                </label>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                data-testid="routine-rebuild-cancel"
                onClick={() => {
                  setOpenRebuild(false);
                  setRebuildKeys([]);
                }}
                className="border-border-light text-text-secondary flex h-11 flex-1 items-center justify-center rounded-2xl border font-sans text-[14px]"
              >
                {t('profile.cancel')}
              </button>
              <button
                type="button"
                data-testid="routine-rebuild-confirm"
                disabled={rebuildKeys.length === 0}
                onClick={confirmRebuild}
                className={clsx(
                  'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl font-sans text-[14px] font-semibold',
                  rebuildKeys.length
                    ? 'bg-primary text-text-on-primary'
                    : 'bg-border-light text-text-tertiary',
                )}
              >
                <RefreshCw size={15} aria-hidden />
                {t('match.builder.rebuildConfirm')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {variant === 'page' ? (
              <>
                <button
                  type="button"
                  data-testid="match-routine-add-all"
                  disabled={selected.length === 0}
                  onClick={onAddAll}
                  className={clsx(
                    'flex h-13 w-full items-center justify-center gap-2 rounded-full font-sans text-[15px] font-semibold',
                    selected.length
                      ? 'bg-primary text-text-on-primary'
                      : 'bg-border-light text-text-tertiary',
                  )}
                >
                  {t('match.builder.toBag', { count: selected.length })}
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    data-testid="match-routine-wishlist-all"
                    disabled={selected.length === 0}
                    onClick={onWishlistAll}
                    className="bg-surface-secondary text-text-secondary flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl font-sans text-[14px] font-medium disabled:opacity-50"
                  >
                    {t('match.builder.toWishlist', { count: selected.length })}
                  </button>
                  <button
                    type="button"
                    data-testid="match-routine-rebuild"
                    onClick={() => setOpenRebuild(true)}
                    className="border-border-light text-text-secondary flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border font-sans text-[14px] font-medium"
                  >
                    <RefreshCw size={15} aria-hidden />
                    {t('match.builder.rebuild')}
                  </button>
                </div>
                {onBack && (
                  <button
                    type="button"
                    data-testid="match-routine-new"
                    onClick={onBack}
                    className="text-text-tertiary flex h-9 items-center justify-center gap-1.5 font-sans text-[14px]"
                  >
                    <ArrowLeftRight size={14} aria-hidden />
                    {t('match.builder.backToGoals')}
                  </button>
                )}
              </>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="match-routine-rebuild"
                  onClick={() => setOpenRebuild(true)}
                  className="border-border-light text-text-secondary flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border font-sans text-[14px] font-medium"
                >
                  <RefreshCw size={15} aria-hidden />
                  {t('match.builder.rebuild')}
                </button>
                <button
                  type="button"
                  data-testid="match-routine-wishlist-all"
                  disabled={selected.length === 0}
                  onClick={onWishlistAll}
                  className="bg-surface-secondary text-text-secondary flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl font-sans text-[14px] font-medium disabled:opacity-50"
                >
                  {t('match.builder.toWishlist', { count: selected.length })}
                </button>
              </div>
            )}
            <p className="text-text-tertiary text-center font-sans text-[13px] leading-snug">
              {t('match.builder.selectedCount', {
                count: selected.length,
                total: picked.length,
              })}{' '}
              · {t('match.builder.handoff')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Одна карточка шага: средство, причина, галочка, замена и поиск по шагу. */
function StepCard({
  step,
  language,
  variant,
  inBag,
  onToggleInclusion,
  onSwap,
  onQuery,
  onClearOverride,
  onAddOne,
  t,
}: {
  step: ResolvedStep;
  language: 'ru' | 'en';
  variant: 'page' | 'embedded';
  inBag: boolean;
  onToggleInclusion: (productId: string) => void;
  onSwap: (stepKey: string, productId: string) => void;
  onQuery: (stepKey: string, query: string) => void;
  onClearOverride: (stepKey: string) => void;
  onAddOne: (step: ResolvedStep) => void;
  t: T;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(step.query);
  const p = step.product;
  const type: ProductType = step.pick.productType;
  const display = (inci: string) =>
    language === 'ru' ? (getRuIngredientDisplayName(inci) ?? inci) : inci;
  const actives = step.pick.actives.map((a) => display(a.toLowerCase()));
  const others = step.candidates.filter((c) => c.i !== p?.i);

  return (
    <div
      className="bg-surface border-border-main rounded-3xl border p-3.5"
      data-testid={`routine-step-${step.key}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="text-text-primary text-[16px] font-semibold">
          {getProductTypeLabel(t, type)}
          {!step.pick.required && (
            <span className="text-text-tertiary text-[14px] font-normal">
              {' '}
              {t('match.builder.optionalBadge')}
            </span>
          )}
        </h4>
        {/* Галочка «добавлять или нет»: средство снимают с записи, не удаляя шаг. */}
        {p && (
          <button
            type="button"
            role="checkbox"
            aria-checked={step.included}
            aria-label={p.n}
            data-testid={`routine-toggle-${p.i}`}
            onClick={() => onToggleInclusion(p.i)}
            className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center"
          >
            <CheckMark on={step.included} />
          </button>
        )}
      </div>

      {!p ? (
        /* Пустой шаг обязан назвать причину. Три разных «пусто» звучат по-
           разному: «марки нет на этой полке» (человек сам назвал её в строке
           шага), «на этой полке такого нет» (его слова ничего не собрали) и
           «других кандидатов нет» (мы подобрали единственное). Молчать и
           показывать ту же фразу во всех трёх случаях — значит заставлять
           человека гадать, виноват ли каталог или его запрос. */
        <div className="space-y-1.5">
          <p
            className="text-text-tertiary font-sans text-[14px] leading-snug"
            data-testid={`routine-step-empty-${step.key}`}
          >
            {step.unknownBrand
              ? String(t('match.builder.queryUnknownBrand', { brand: step.unknownBrand })) +
                (step.brandElsewhere
                  ? ` · ${String(
                      t('match.builder.queryBrandElsewhere', {
                        brand: step.unknownBrand,
                        count: step.brandElsewhere,
                      }),
                    )}`
                  : '')
              : step.noneFits
                ? String(t('match.builder.noneFits'))
                : step.query
                  ? String(t('match.builder.queryEmpty'))
                  : String(t('match.builder.swapEmpty'))}
          </p>
          {step.overridden && (
            <button
              type="button"
              data-testid={`routine-query-clear-${step.key}`}
              onClick={() => onClearOverride(step.key)}
              className="text-text-tertiary flex items-center gap-1 font-sans text-[13px]"
            >
              <X size={12} aria-hidden />
              {t('match.builder.queryClear')}
            </button>
          )}
        </div>
      ) : (
        <>
          <StepProduct
            product={p}
            faded={!step.included}
            nameTestId={`routine-pick-name-${step.key}`}
          >
            <p
              className="text-text-secondary mt-1 text-[13px] leading-snug"
              data-testid={`routine-reason-${p.i}`}
            >
              {actives.length
                ? t('match.builder.reasonActives', { names: actives.map(String).join(', ') })
                : t('match.builder.reasons.cleanFormula', { score: p.q ?? '—' })}
            </p>
          </StepProduct>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              data-testid={`routine-swap-${p.i}`}
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="border-border-main text-text-primary flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border px-4 text-[14px] font-medium"
            >
              <ArrowLeftRight size={16} aria-hidden />
              {t('match.builder.swapShort')}
            </button>
            {/* Отдельное «в уход» имеет смысл только на странице подбора: в мастере
                карточки запись делает шаг подтверждения. */}
            {variant === 'page' && !inBag && (
              <button
                type="button"
                data-testid={`routine-add-${p.i}`}
                onClick={() => onAddOne(step)}
                disabled={!step.included}
                className="bg-primary-soft text-primary min-h-11 flex-1 rounded-full px-4 text-[14px] font-semibold disabled:opacity-45"
              >
                {t('match.builder.toBagOne')}
              </button>
            )}
            {inBag && (
              <p className="text-status-good flex-1 text-center text-[14px]">
                {t('match.builder.ownedAlready')}
              </p>
            )}
          </div>

          {open && (
            <div
              className="border-border-light mt-2 border-t pt-2"
              data-testid={`routine-swap-list-${step.key}`}
            >
              <p className="text-text-tertiary mb-1.5 font-sans text-[13px] leading-snug">
                {t('match.builder.swapNote')}
              </p>
              <div className="flex flex-col gap-1.5">
                {others.slice(0, 5).map((alt) => (
                  <div
                    key={alt.i}
                    className="bg-surface-secondary flex items-center gap-2 rounded-2xl p-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-text-tertiary truncate font-sans text-[13px]">{alt.b}</p>
                      <p className="text-text-primary truncate font-sans text-[14px]">{alt.n}</p>
                    </div>
                    <button
                      type="button"
                      data-testid={`routine-swap-pick-${step.key}-${alt.i}`}
                      onClick={() => {
                        onSwap(step.key, alt.i);
                        setOpen(false);
                      }}
                      className="border-primary text-primary shrink-0 rounded-full border px-2.5 py-1 font-sans text-[13px] font-semibold"
                    >
                      {t('match.builder.swap')}
                    </button>
                  </div>
                ))}
              </div>

              {/* Поиск по шагу: тот же разбор строки, что у выдачи «Мэтча». */}
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  onQuery(step.key, draft.trim());
                  setOpen(false);
                }}
              >
                <input
                  type="text"
                  value={draft}
                  data-testid={`routine-query-${step.key}`}
                  placeholder={t('match.builder.queryPlaceholder')}
                  aria-label={t('match.builder.queryLabel')}
                  onChange={(e) => setDraft(e.target.value)}
                  className="border-border-light bg-surface text-text-primary placeholder:text-text-tertiary min-h-11 min-w-0 flex-1 rounded-2xl border px-3 font-sans text-[14px] outline-none"
                />
                <button
                  type="submit"
                  data-testid={`routine-query-go-${step.key}`}
                  className="bg-primary text-text-on-primary flex h-11 shrink-0 items-center gap-1 rounded-2xl px-3 font-sans text-[14px] font-semibold"
                >
                  <Search size={14} aria-hidden />
                  {t('match.builder.queryApply')}
                </button>
              </form>
              {step.overridden && (
                <button
                  type="button"
                  data-testid={`routine-query-clear-${step.key}`}
                  onClick={() => {
                    setDraft('');
                    onClearOverride(step.key);
                  }}
                  className="text-text-tertiary mt-1.5 flex items-center gap-1 font-sans text-[13px]"
                >
                  <X size={12} aria-hidden />
                  {t('match.builder.queryClear')}
                </button>
              )}
              {others.length === 0 && !step.query && (
                <p className="text-text-tertiary mt-1.5 font-sans text-[13px]">
                  {t('match.builder.swapEmpty')}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Средство шага: фото, название, балл и «Подходит мне?». */
function StepProduct({
  product,
  faded,
  nameTestId,
  children,
}: {
  product: MatchProduct;
  faded: boolean;
  nameTestId: string;
  children: ReactNode;
}) {
  const { ref, glance } = useProductGlance<HTMLDivElement>({ catalogId: product.i });
  return (
    <div ref={ref} className={clsx('flex items-start gap-3', faded && 'opacity-55')}>
      <Thumb src={product.img} name={product.n} brand={product.b} category={product.c[0]} />
      <div className="min-w-0 flex-1">
        <p className="text-text-tertiary truncate text-[13px]">{product.b}</p>
        <p
          data-testid={nameTestId}
          className="text-text-primary line-clamp-2 text-[15px] leading-snug font-semibold"
        >
          {product.n}
        </p>
        <span className="mt-1.5 flex min-h-6 items-center">
          <GlancePills glance={glance} />
        </span>
        {children}
      </div>
    </div>
  );
}
