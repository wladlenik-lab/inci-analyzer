import React, { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../store';
import type { CosmeticGoal } from '../../types';
import { buildRoutinePlan, tagForActiveName, unwantedTags } from '../../services/routine';
import type { RoutinePlan, ActiveTag } from '../../services/routine';
import { loadProductDb, type MatchDb } from '../../services/match/productDb';
import { phaseToTimeOfDay, toBagItem } from '../../services/match/routineBuilder';
import { recordEngagement } from '../../services/productEngagementService';
import { RoutineShelves } from '../match/RoutineShelves';
import {
  validateGoalCombo,
  COMBO_GUIDE_SECTIONS,
  RECOMMENDED_COMBOS,
  GOAL_INFO,
  ALL_GOALS,
  MAX_GOALS_PER_CARD,
  getGoalSlots,
  getGoalCompatibility,
} from '../../data/goalSynergy';
import { useTranslation } from '../../i18n';
import {
  X,
  Sparkles,
  CheckCircle,
  AlertTriangle,
  Droplets,
  Shield,
  Zap,
  RefreshCw,
  Heart,
  Target,
  SunDim,
  ArrowLeft,
  ArrowRight,
  ShoppingBag,
  Layers,
  SunMoon,
} from 'lucide-react';
import { PlanMessages, PlanSlotList } from './RoutineBoard';
import {
  translateActiveTag,
  resolveCardDisplayName,
  GOAL_LABEL_KEYS,
  namesAnyActive,
} from './planUtils';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useRoutineShelves } from '../../hooks/useRoutineShelves';

const GOAL_META: Record<CosmeticGoal, { icon: React.ReactNode; color: string }> = {
  antiaging: {
    icon: <RefreshCw size={20} />,
    color: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300',
  },
  hydration: {
    icon: <Droplets size={20} />,
    color: 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300',
  },
  acne: {
    icon: <Target size={20} />,
    color: 'bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-300',
  },
  brightening: {
    icon: <SunDim size={20} />,
    color: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300',
  },
  pore_minimizing: {
    icon: <Sparkles size={20} />,
    color: 'bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-300',
  },
  barrier_repair: {
    icon: <Shield size={20} />,
    color: 'bg-green-50 text-green-600 dark:bg-green-950/40 dark:text-green-300',
  },
  even_tone: {
    icon: <CheckCircle size={20} />,
    color: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300',
  },
  soothing: {
    icon: <Heart size={20} />,
    color: 'bg-pink-50 text-pink-600 dark:bg-pink-950/40 dark:text-pink-300',
  },
  firming: {
    icon: <Zap size={20} />,
    color: 'bg-orange-50 text-orange-600 dark:bg-orange-950/40 dark:text-orange-300',
  },
};

/* Секции списка готовых схем: база → анти-эйдж градация → профи-схемы. */
const COMBO_GROUPS: { id: 'base' | 'antiage' | 'pro'; labelKey: string }[] = [
  { id: 'base', labelKey: 'cosmeticBag.cards.groupBase' },
  { id: 'antiage', labelKey: 'cosmeticBag.cards.groupAntiage' },
  { id: 'pro', labelKey: 'cosmeticBag.cards.groupPro' },
];

interface RoutineWizardProps {
  onClose: () => void;
  /** cardId задан → редактирование существующей карточки, иначе создание новой. */
  cardId?: string;
}

/** Теги активов цели для fallback-экскурса (словарь GOAL_PLANS → теги движка). */
function goalActiveTags(goal: CosmeticGoal): ActiveTag[] {
  const tags: ActiveTag[] = [];
  for (const active of GOAL_INFO[goal].actives) {
    const tag = tagForActiveName(active);
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  return tags;
}

/**
 * Мастер создания/редактирования карточки рутины.
 * Шаг 1 — имя + цели (1–2) с гейтингом совместимости.
 * Шаг 2 — мини-экскурс: что искать при покупке, как сочетать, утро/вечер.
 * Шаг 3 — ленты средств по шагам (тот же `RoutineShelves`, что и «Уход целиком» в
 *          «Подборе»): выбирает человек, и можно не выбрать ничего.
 * Шаг 4 — шаблон сборки из своих средств + выбранных каталожных пиков.
 *
 * Диалог — один владелец прокрутки: `overflow-hidden` на оболочке и внутренний
 * скроллер контента. Пока скроллился сам диалог, обе sticky-панели (заголовок и
 * ряд кнопок) накрывали названия разделов при прокрутке, а footer вырастал до
 * 89 px из-за переноса подписей кнопок в две строки.
 *
 * Старая заглушечная логика мастером больше не вызывается, но
 * store.replaceWizardPlaceholders сохранён и идемпотентен (используется E2E).
 */
export function RoutineWizard({ onClose, cardId }: RoutineWizardProps) {
  const {
    profile,
    scenarios,
    cosmeticBag,
    createScenario,
    addItemToCard,
    setCardGoals,
    updateScenario,
    markCardAssembled,
    markBagAnalyzed,
    addToast,
  } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      scenarios: s.scenarios,
      cosmeticBag: s.cosmeticBag,
      createScenario: s.createScenario,
      addItemToCard: s.addItemToCard,
      setCardGoals: s.setCardGoals,
      updateScenario: s.updateScenario,
      markCardAssembled: s.markCardAssembled,
      markBagAnalyzed: s.markBagAnalyzed,
      addToast: s.addToast,
    })),
  );
  const { t } = useTranslation(profile.language);

  const mode: 'create' | 'edit' = cardId ? 'edit' : 'create';
  const card = cardId ? (scenarios.find((s) => s.id === cardId) ?? null) : null;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [name, setName] = useState(card?.name ?? '');
  const [goals, setGoals] = useState<CosmeticGoal[]>(card?.goals ?? []);
  /* Явно выбранная готовая схема: мини-экскурс берётся из неё, даже если
     пара целей совпадает с другой схемой (анти-эйдж старт/медиум/про). */
  const [comboId, setComboId] = useState<string | null>(card?.comboId ?? null);

  // ── Шаг подбора средств (каталог) ─────────────────────────────────────────
  const [db, setDb] = useState<MatchDb | null>(null);
  const [dbFailed, setDbFailed] = useState(false);

  const validation = validateGoalCombo(goals);
  const canProceed = validation.valid;

  /* Выбранные цели точно совпадают с рекомендательной карточкой → экскурс из неё. */
  const matchedCombo = useMemo(() => {
    if (comboId) return RECOMMENDED_COMBOS.find((c) => c.id === comboId) ?? null;
    return (
      RECOMMENDED_COMBOS.find(
        (c) => c.goals.length === goals.length && c.goals.every((g) => goals.includes(g)),
      ) ?? null
    );
  }, [comboId, goals]);
  /* Что этому человеку искать нельзя, экскурс не называет. Готовый текст схемы («ретинол
     два раза в неделю») о профиле не знает, поэтому тогда показываем список активов. */
  const unwanted = useMemo(
    () => unwantedTags(profile.pregnancy, profile.allergies),
    [profile.pregnancy, profile.allergies],
  );
  /* Готовые тексты перечисляют и то, чего нет в активах цели: своего аллергена человек
     не должен увидеть в списке «ищите». */
  const allergens = useMemo(() => unwantedTags(false, profile.allergies), [profile.allergies]);
  const isSafeText = (...keys: string[]) => keys.every((key) => !namesAnyActive(t(key), allergens));
  const fits = (goal: CosmeticGoal) =>
    !goalActiveTags(goal).some((tag) => unwanted.has(tag)) &&
    isSafeText(GOAL_INFO[goal].descriptionKey, GOAL_INFO[goal].benefitsKey);
  const comboFits = goals.every(fits);
  /** Тексты целей называют активы поимённо: с запретным для человека их не показываем. */
  const aboutGoal = (goal: CosmeticGoal) =>
    t(fits(goal) ? GOAL_INFO[goal].descriptionKey : 'cosmeticBag.cards.goalAdjusted');
  const comboBase = matchedCombo && matchedCombo.titleKey.slice(0, -'.title'.length);
  const guideBase =
    comboBase &&
    comboFits &&
    isSafeText(...COMBO_GUIDE_SECTIONS.map((part) => `${comboBase}.guide.${part}`))
      ? comboBase
      : null;
  /* Fallback-экскурс для произвольных целей: слоты утро/вечер из GOAL_PLANS. */
  const guideSlots = useMemo(() => (guideBase ? null : getGoalSlots(goals)), [guideBase, goals]);

  const allowedTags = (goal: CosmeticGoal) =>
    goalActiveTags(goal).filter((tag) => !unwanted.has(tag));

  const isSensitive = profile.sensitivity === 'high' || profile.skinType === 'sensitive';
  const pregnancyWarning = profile.pregnancy && (
    <div className="border-status-danger-border bg-status-danger-light flex items-start gap-2 rounded-xl border p-3">
      <AlertTriangle size={16} className="text-status-danger mt-0.5 shrink-0" />
      <p className="text-status-danger text-[12px] leading-relaxed">
        {String(t('cosmeticBag.wizardPregnancyWarning'))}
      </p>
    </div>
  );

  const toggleGoal = (goal: CosmeticGoal) => {
    setComboId(null); // ручная правка целей уводит от готовой схемы
    setGoals((prev) => {
      if (prev.includes(goal)) return prev.filter((g) => g !== goal);
      if (prev.length >= MAX_GOALS_PER_CARD) return prev;
      return [...prev, goal];
    });
  };

  const applyCombo = (combo: (typeof RECOMMENDED_COMBOS)[number]) => {
    setGoals([...combo.goals]);
    setComboId(combo.id);
  };

  /* Каталог подбора грузится один раз и только когда до шага дошли: JSON с
     1400 карточек — самый тяжёлый модуль раздела, и тянуть его ради мастера,
     где человек может остаться на шаге целей, нельзя. */
  useEffect(() => {
    if (step < 3 || db || dbFailed) return;
    let alive = true;
    loadProductDb()
      .then((loaded) => {
        if (alive) setDb(loaded);
      })
      .catch(() => {
        if (alive) setDbFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [step, db, dbFailed]);

  /* Предпросмотр: свои средства набора + то, что человек выбрал в лентах. */
  const ownItems = card ? card.items : cosmeticBag;
  // Своё не предлагаем, где бы оно ни лежало.
  const owned = useMemo(
    () => [...cosmeticBag, ...scenarios.flatMap(({ items }) => items)],
    [cosmeticBag, scenarios],
  );
  const routine = useRoutineShelves(step === 3 ? db : null, goals, owned);
  const { picked } = routine;
  const previewItems = useMemo(
    () => [
      ...ownItems,
      ...picked.map(({ product, type, phases }) =>
        toBagItem(product, type, phaseToTimeOfDay(phases)),
      ),
    ],
    [ownItems, picked.map(({ product }) => product.i).join()], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const previewPlan: RoutinePlan = useMemo(
    () =>
      buildRoutinePlan({
        goals,
        bag: previewItems,
        profile: {
          pregnancy: profile.pregnancy,
          sensitivity: profile.sensitivity,
          skinType: profile.skinType,
          allergies: profile.allergies,
        },
        uv: null,
        overrides: card?.manualOverrides ?? {},
      }),
    [goals, previewItems, profile, card],
  );

  const handleConfirm = () => {
    if (!canProceed) return;
    let targetId: string | null = null;
    if (mode === 'create') {
      createScenario(name, goals, comboId ?? undefined);
      // `createScenario` возвращает id новой карточки именно для того, чтобы
      // сюда не прийти «ту, что была активна до». Активный сценарий — запасной
      // путь на случай, если стор вернул пусто.
      const newId = useAppStore.getState().activeScenarioId;
      targetId = cardId ?? null;
      if (newId) {
        markCardAssembled(newId);
        targetId = newId;
      }
    } else if (card) {
      targetId = card.id;
      const trimmed = name.trim();
      if (trimmed && trimmed !== card.name) {
        updateScenario(card.id, { name: trimmed });
      }
      updateScenario(card.id, { comboId: comboId ?? undefined });
      setCardGoals(card.id, goals);
      markCardAssembled(card.id);
    }
    // Выбранное в лентах едет в набор сразу: иначе «Собрать уход» снова означало бы
    // «посмотреть и самому добавить».
    if (targetId && picked.length > 0) {
      for (const { product, type, phases } of picked) {
        addItemToCard(targetId, toBagItem(product, type, phaseToTimeOfDay(phases)));
        recordEngagement(product.i, 'routine_pick', product.b);
      }
      const saved = useAppStore.getState().scenarios.find(({ id }) => id === targetId)?.name;
      const cardName = saved || name.trim() || String(t('cosmeticBag.scenarios.untitledCard'));
      addToast(
        t('match.builder.addedToBag', { card: resolveCardDisplayName(t, cardName) }),
        'success',
      );
      routine.clearChosen();
    }
    if (targetId) markBagAnalyzed();
    onClose();
  };

  const stepLabel =
    step === 1
      ? t('cosmeticBag.cards.stepGoals')
      : step === 2
        ? t('cosmeticBag.cards.stepGuide')
        : step === 3
          ? t('cosmeticBag.cards.stepPicks')
          : t('cosmeticBag.cards.stepPreview');

  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={String(
          mode === 'create'
            ? t('cosmeticBag.cards.newCardTitle')
            : t('cosmeticBag.cards.editCardTitle'),
        )}
        tabIndex={-1}
        className="bg-surface flex max-h-[90dvh] w-full max-w-lg flex-col overflow-x-hidden overflow-y-hidden rounded-t-2xl shadow-xl outline-none sm:rounded-2xl"
        data-testid="routine-wizard-dialog"
      >
        {/* Header */}
        <div className="border-border-main bg-surface flex shrink-0 items-center justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-text-primary font-serif text-[20px] font-bold">
              {mode === 'create'
                ? t('cosmeticBag.cards.newCardTitle')
                : t('cosmeticBag.cards.editCardTitle')}
            </h2>
            <p className="text-text-tertiary mt-0.5 text-xs">{stepLabel}</p>
          </div>
          <button
            data-testid="routine-wizard-close"
            onClick={onClose}
            className="text-text-tertiary hover:text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
            aria-label={String(t('cosmeticBag.wizardClose'))}
          >
            <X size={20} />
          </button>
        </div>

        {step === 1 ? (
          <>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
              {/* Card name */}
              <label className="block">
                <span className="text-text-secondary mb-1 block text-[12px] font-semibold">
                  {t('cosmeticBag.cards.nameLabel')}
                </span>
                <input
                  data-testid="routine-wizard-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={String(t('cosmeticBag.cards.namePlaceholder'))}
                  className="border-border-main bg-surface text-text-primary focus:border-primary/50 w-full rounded-xl border px-3 py-2.5 text-[14px] outline-none"
                />
              </label>

              {/* Profile-aware banners */}
              {pregnancyWarning}
              {isSensitive && (
                <div className="border-status-warning-border bg-status-warning-light flex items-start gap-2 rounded-xl border p-3">
                  <AlertTriangle size={16} className="text-status-warning mt-0.5 shrink-0" />
                  <p className="text-status-warning text-[12px] leading-relaxed">
                    {String(t('cosmeticBag.wizardSensitiveWarning'))}
                  </p>
                </div>
              )}
              {profile.skinType === 'dry' && (
                <div className="border-status-info/30 bg-status-info-light flex items-start gap-2 rounded-xl border p-3">
                  <Droplets size={16} className="text-status-info mt-0.5 shrink-0" />
                  <p className="text-status-info text-[12px] leading-relaxed">
                    {String(t('cosmeticBag.wizardDryTip'))}
                  </p>
                </div>
              )}
              {profile.skinType === 'oily' && (
                <div className="border-status-info/30 bg-status-info-light flex items-start gap-2 rounded-xl border p-3">
                  <Droplets size={16} className="text-status-info mt-0.5 shrink-0" />
                  <p className="text-status-info text-[12px] leading-relaxed">
                    {String(t('cosmeticBag.wizardOilyTip'))}
                  </p>
                </div>
              )}

              {/* Recommended combos, grouped: base → anti-age stages → pro */}
              <div>
                <p className="text-text-tertiary mb-2 text-[11px] font-bold tracking-widest uppercase">
                  {t('cosmeticBag.cards.recommendedTitle')}
                </p>
                <div className="space-y-4">
                  {COMBO_GROUPS.map((group) => {
                    const groupCombos = RECOMMENDED_COMBOS.filter(
                      (c) =>
                        (c.group ?? 'base') === group.id &&
                        c.goals.every(fits) &&
                        isSafeText(c.titleKey, c.descriptionKey),
                    );
                    if (groupCombos.length === 0) return null;
                    return (
                      <div key={group.id}>
                        <p className="text-text-secondary mb-2 text-[11px] font-bold tracking-wide uppercase">
                          {String(t(group.labelKey))}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {groupCombos.map((combo) => (
                            <button
                              key={combo.id}
                              type="button"
                              data-testid={`routine-wizard-combo-${combo.id}`}
                              onClick={() => applyCombo(combo)}
                              className={`rounded-xl border p-3 text-left transition-all hover:shadow-sm ${
                                comboId === combo.id
                                  ? 'border-primary bg-primary/5 ring-primary/30 ring-1'
                                  : 'border-border-main bg-surface hover:border-primary/50'
                              }`}
                            >
                              <p className="text-text-primary text-[13px] font-semibold">
                                {String(t(combo.titleKey))}
                              </p>
                              <p className="text-text-secondary mt-1 text-[11px] leading-relaxed">
                                {String(t(combo.descriptionKey))}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Goals multi-select */}
              <div>
                <p className="text-text-primary mb-1 text-[13px] font-semibold">
                  {t('cosmeticBag.goalCombos.title')}
                </p>
                <p className="text-text-tertiary mb-3 text-[12px]">
                  {t('cosmeticBag.goalCombos.selectHint')}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {ALL_GOALS.map((goal) => {
                    const meta = GOAL_META[goal];
                    const selected = goals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        data-testid={`routine-wizard-goal-${goal}`}
                        onClick={() => toggleGoal(goal)}
                        aria-pressed={selected}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-left transition-all ${
                          selected
                            ? 'border-primary bg-primary/5 ring-primary/30 shadow-sm ring-1'
                            : 'border-border-main bg-surface hover:border-primary/40'
                        }`}
                      >
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-full ${meta.color}`}
                        >
                          {meta.icon}
                        </div>
                        <span className="text-text-primary text-center text-[11px] leading-tight font-medium">
                          {String(t(GOAL_LABEL_KEYS[goal]))}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected goals: beginner-friendly descriptions */}
                {goals.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {goals.map((goal) => {
                      return (
                        <div
                          key={goal}
                          className="bg-surface-secondary border-border-light rounded-xl border p-3"
                        >
                          <p className="text-text-primary text-[12px] font-semibold">
                            {String(t(GOAL_LABEL_KEYS[goal]))}
                          </p>
                          <p className="text-text-secondary mt-1 text-[12px] leading-relaxed">
                            {aboutGoal(goal)}
                          </p>
                          {fits(goal) && (
                            <p className="text-text-tertiary mt-1 text-[11px]">
                              {String(t(GOAL_INFO[goal].benefitsKey))}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Combo validation */}
              {goals.length > 0 && (
                <div
                  data-testid="routine-wizard-combo-status"
                  className={`flex items-start gap-2 rounded-xl border p-3 text-[12px] leading-relaxed ${
                    validation.level === 'caution'
                      ? 'border-amber-100 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                      : validation.valid
                        ? 'border-green-100 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200'
                        : 'border-red-100 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
                  }`}
                >
                  {validation.level === 'caution' ? (
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  ) : validation.valid ? (
                    <CheckCircle size={14} className="mt-0.5 shrink-0" />
                  ) : (
                    <X size={14} className="mt-0.5 shrink-0" />
                  )}
                  <div>
                    <p className="font-medium">
                      {String(t(`cosmeticBag.goalCombos.levels.${validation.level}`))}
                    </p>
                    <p className="mt-0.5">
                      {t(
                        validation.valid && !comboFits
                          ? 'cosmeticBag.cards.goalAdjusted'
                          : validation.reasonKey,
                      )}
                    </p>
                    {validation.level === 'caution' && validation.valid && (
                      <p className="mt-0.5">{String(t('cosmeticBag.cards.cautionAllowed'))}</p>
                    )}
                  </div>
                </div>
              )}
              {goals.length >= MAX_GOALS_PER_CARD && (
                <p className="text-text-tertiary text-[11px]">
                  {String(t('cosmeticBag.goalCombos.maxGoals')).replace(
                    '{{count}}',
                    String(MAX_GOALS_PER_CARD),
                  )}
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="border-border-main bg-surface pb-safe-3 flex shrink-0 gap-3 border-t px-4 pt-3">
              <button
                onClick={onClose}
                className="border-border-main text-text-secondary hover:bg-surface-secondary flex-1 rounded-xl border py-3 text-[14px] font-medium whitespace-nowrap transition-colors"
              >
                {t('cosmeticBag.wizardClose')}
              </button>
              <button
                data-testid="routine-wizard-next"
                onClick={() => setStep(2)}
                disabled={!canProceed}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-[14px] font-medium whitespace-nowrap transition-colors ${
                  canProceed
                    ? 'bg-primary hover:bg-primary-dark text-text-on-primary'
                    : 'bg-surface-secondary text-text-tertiary cursor-not-allowed'
                }`}
              >
                {t('cosmeticBag.cards.nextStep')} <ArrowRight size={16} />
              </button>
            </div>
          </>
        ) : step === 2 ? (
          <>
            <div
              className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5"
              data-testid="routine-wizard-guide"
            >
              {pregnancyWarning}
              {/* О вашем выборе */}
              <div
                className="bg-primary/5 border-primary/20 rounded-2xl border p-4"
                data-testid="routine-wizard-guide-about"
              >
                <p className="text-primary mb-1.5 text-[11px] font-bold tracking-widest uppercase">
                  {t('cosmeticBag.cards.guideAboutTitle')}
                </p>
                {guideBase ? (
                  <p className="text-text-primary text-[13px] leading-relaxed">
                    {String(t(`${guideBase}.guide.about`))}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {goals.map((goal) => (
                      <div key={goal}>
                        <p className="text-text-primary text-[12px] font-semibold">
                          {String(t(GOAL_LABEL_KEYS[goal]))}
                        </p>
                        <p className="text-text-secondary mt-0.5 text-[12px] leading-relaxed">
                          {aboutGoal(goal)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Что искать при покупке */}
              <div className="border-status-good-border bg-status-good-light rounded-2xl border p-4">
                <p className="text-status-good mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-widest uppercase">
                  <span className="bg-surface/70 flex h-6 w-6 items-center justify-center rounded-lg">
                    <ShoppingBag size={13} className="text-status-good" />
                  </span>
                  {t('cosmeticBag.cards.guideBuyTitle')}
                </p>
                {guideBase ? (
                  <p className="text-text-secondary text-[12px] leading-relaxed">
                    {String(t(`${guideBase}.guide.buy`))}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {goals.map((goal) => (
                      <div key={goal}>
                        <p className="text-text-primary mb-1 text-[11px] font-semibold">
                          {String(t(GOAL_LABEL_KEYS[goal]))}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {allowedTags(goal).map((tag) => (
                            <span
                              key={tag}
                              className="bg-primary/10 text-primary rounded px-1.5 py-0.5 text-[10px]"
                            >
                              {translateActiveTag(t, tag)}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Как сочетать */}
              <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 dark:border-violet-800/50 dark:bg-violet-950/40">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-widest text-violet-700 uppercase dark:text-violet-300">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-100 dark:bg-violet-900/60">
                    <Layers size={13} className="text-violet-700 dark:text-violet-300" />
                  </span>
                  {t('cosmeticBag.cards.guideCombineTitle')}
                </p>
                {guideBase ? (
                  <p className="text-text-secondary text-[12px] leading-relaxed">
                    {String(t(`${guideBase}.guide.combine`))}
                  </p>
                ) : goals.length === 2 && comboFits ? (
                  <p className="text-text-secondary text-[12px] leading-relaxed">
                    {String(t(getGoalCompatibility(goals[0], goals[1]).reasonKey))}
                  </p>
                ) : (
                  <p className="text-text-secondary text-[12px] leading-relaxed">
                    {String(t('cosmeticBag.goalCombos.reasonOk'))}
                  </p>
                )}
                {comboFits && (
                  <p className="text-text-tertiary mt-2 text-[11px] leading-relaxed">
                    {t('cosmeticBag.cards.guideCombineNote')}
                  </p>
                )}
              </div>

              {/* Утро и вечер */}
              <div className="border-status-warning-border bg-status-warning-light rounded-2xl border p-4">
                <p className="text-status-warning mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-widest uppercase">
                  <span className="bg-surface/70 flex h-6 w-6 items-center justify-center rounded-lg">
                    <SunMoon size={13} className="text-status-warning" />
                  </span>
                  {t('cosmeticBag.cards.guideAmPmTitle')}
                </p>
                {guideBase ? (
                  <p className="text-text-secondary text-[12px] leading-relaxed">
                    {String(t(`${guideBase}.guide.amPm`))}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {(['am', 'pm'] as const).map((phase) => {
                      const phaseSlots = [
                        ...(guideSlots?.required ?? []),
                        ...(guideSlots?.optional ?? []),
                      ].filter((s) => s.timeOfDay === phase);
                      return (
                        <div key={phase}>
                          <p className="text-text-primary mb-1 text-[11px] font-semibold">
                            {t(
                              phase === 'am'
                                ? 'cosmeticBag.wizardAmRoutine'
                                : 'cosmeticBag.wizardPmRoutine',
                            )}
                          </p>
                          <div className="space-y-1">
                            {phaseSlots.map((slot) => {
                              const activeLabels = Array.from(
                                new Set(
                                  slot.actives
                                    .map((a) => tagForActiveName(a))
                                    .filter((x): x is ActiveTag => Boolean(x) && !unwanted.has(x!)),
                                ),
                              ).map((tag) => translateActiveTag(t, tag));
                              return (
                                <p
                                  key={`${slot.timeOfDay}:${slot.productType}`}
                                  className="text-text-secondary text-[11px] leading-relaxed"
                                >
                                  {getProductTypeLabel(t, slot.productType)}
                                  {activeLabels.length > 0 && (
                                    <span className="text-text-tertiary">
                                      {' · '}
                                      {activeLabels.join(', ')}
                                    </span>
                                  )}
                                </p>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="border-border-main bg-surface pb-safe-3 flex shrink-0 gap-3 border-t px-4 pt-3">
              <button
                data-testid="routine-wizard-back"
                onClick={() => setStep(1)}
                className="border-border-main text-text-secondary hover:bg-surface-secondary flex flex-1 items-center justify-center gap-2 rounded-xl border py-3 text-[14px] font-medium whitespace-nowrap transition-colors"
              >
                <ArrowLeft size={16} /> {t('cosmeticBag.wizardBack')}
              </button>
              <button
                data-testid="routine-wizard-next"
                onClick={() => setStep(3)}
                className="bg-primary hover:bg-primary-dark text-text-on-primary flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-[14px] font-medium whitespace-nowrap transition-colors"
              >
                {t('cosmeticBag.cards.nextStep')} <ArrowRight size={16} />
              </button>
            </div>
          </>
        ) : step === 3 ? (
          <>
            {/* key: иначе ленты открылись бы на прокрутке прошлого шага. */}
            <div key="shelves" className="min-h-0 flex-1 overflow-y-auto p-5">
              {dbFailed ? (
                <>
                  <p className="text-text-secondary text-[15px] leading-snug">
                    {t('match.error')} {t('match.builder.failedNote')}
                  </p>
                  <button
                    type="button"
                    data-testid="routine-check-retry"
                    onClick={() => setDbFailed(false)}
                    className="bg-primary-soft text-primary mt-3 min-h-11 rounded-full px-5 text-[14px] font-semibold"
                  >
                    {t('fit.retry')}
                  </button>
                </>
              ) : (
                <>
                  <p className="text-text-secondary mb-5 text-[15px] leading-snug">
                    {t('match.shelves.hint')}
                  </p>
                  {/* Карточка средства увела бы из мастера и стёрла ответы: здесь нажатие выбирает. */}
                  <RoutineShelves routine={routine} tapChooses />
                </>
              )}
            </div>
            {/* Действия шага: назад к экскурсу и вперёд — к сборке. */}
            <div className="border-border-main bg-surface pb-safe-3 flex shrink-0 gap-3 border-t px-4 pt-3">
              <button
                data-testid="routine-wizard-back"
                onClick={() => setStep(2)}
                className="border-border-main text-text-secondary hover:bg-surface-secondary flex flex-1 items-center justify-center gap-2 rounded-xl border py-3 text-[14px] font-medium whitespace-nowrap transition-colors"
              >
                <ArrowLeft size={16} /> {t('cosmeticBag.wizardBack')}
              </button>
              <button
                data-testid="routine-wizard-next"
                onClick={() => setStep(4)}
                className="bg-primary hover:bg-primary-dark text-text-on-primary flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-[14px] font-medium whitespace-nowrap transition-colors disabled:opacity-50"
              >
                {t('cosmeticBag.cards.nextStep')} <ArrowRight size={16} />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <div>
                <p
                  className="text-text-primary text-[13px] font-semibold"
                  data-testid="routine-preview-title"
                >
                  {t('cosmeticBag.cards.previewTitle')}
                </p>
                <p className="text-text-tertiary mt-0.5 text-[12px]">
                  {String(t('cosmeticBag.mentor.subtitle'))}
                </p>
              </div>

              {previewItems.length === 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950/40">
                  <Sparkles
                    size={14}
                    className="mt-0.5 shrink-0 text-blue-500 dark:text-blue-300"
                  />
                  <p className="text-[12px] leading-relaxed text-blue-700 dark:text-blue-200">
                    {t('cosmeticBag.cards.previewEmptyBag')}
                  </p>
                </div>
              )}

              <PlanMessages
                messages={previewPlan.warnings}
                lang={profile.language}
                titleKey="cosmeticBag.cards.warningsTitle"
              />

              <div>
                <p className="text-text-tertiary mb-2 text-[11px] font-bold tracking-widest uppercase">
                  {t('cosmeticBag.wizardAmRoutine')}
                </p>
                <PlanSlotList slots={previewPlan.am} lang={profile.language} />
              </div>
              <div>
                <p className="text-text-tertiary mb-2 text-[11px] font-bold tracking-widest uppercase">
                  {t('cosmeticBag.wizardPmRoutine')}
                </p>
                <PlanSlotList slots={previewPlan.pm} lang={profile.language} />
              </div>

              {previewPlan.tips.length > 0 && (
                <div>
                  <p className="text-text-tertiary mb-2 text-[11px] font-bold tracking-widest uppercase">
                    {t('cosmeticBag.cards.tipsTitle')}
                  </p>
                  <PlanMessages messages={previewPlan.tips} lang={profile.language} />
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="border-border-main bg-surface pb-safe-3 flex shrink-0 gap-3 border-t px-4 pt-3">
              <button
                data-testid="routine-wizard-back"
                onClick={() => setStep(3)}
                className="border-border-main text-text-secondary hover:bg-surface-secondary flex flex-1 items-center justify-center gap-2 rounded-xl border py-3 text-[14px] font-medium whitespace-nowrap transition-colors"
              >
                <ArrowLeft size={16} /> {t('cosmeticBag.wizardBack')}
              </button>
              <button
                data-testid="routine-wizard-add"
                onClick={handleConfirm}
                className="bg-primary hover:bg-primary-dark text-text-on-primary flex-1 rounded-xl py-3 text-[14px] font-medium whitespace-nowrap transition-colors"
              >
                {mode === 'create'
                  ? t('cosmeticBag.cards.confirmCreate')
                  : t('cosmeticBag.cards.confirmSave')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* Короткие суффиксы существующих i18n-ключей cosmeticBag.goal* —
 * теперь переиспользуем GOAL_LABEL_KEYS из planUtils. */
