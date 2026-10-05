import React, { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../store';
import type { CosmeticGoal } from '../../types';
import { buildRoutinePlan, tagForActiveName } from '../../services/routine';
import type { RoutinePlan, ActiveTag } from '../../services/routine';
import {
  validateGoalCombo,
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
import { translateActiveTag, GOAL_LABEL_KEYS } from './planUtils';
import { getProductTypeLabel } from '../../utils/translationUtils';

const GOAL_META: Record<CosmeticGoal, { icon: React.ReactNode; color: string }> = {
  antiaging: { icon: <RefreshCw size={20} />, color: 'bg-rose-50 text-rose-600' },
  hydration: { icon: <Droplets size={20} />, color: 'bg-blue-50 text-blue-600' },
  acne: { icon: <Target size={20} />, color: 'bg-teal-50 text-teal-600' },
  brightening: { icon: <SunDim size={20} />, color: 'bg-amber-50 text-amber-600' },
  pore_minimizing: { icon: <Sparkles size={20} />, color: 'bg-purple-50 text-purple-600' },
  barrier_repair: { icon: <Shield size={20} />, color: 'bg-green-50 text-green-600' },
  even_tone: { icon: <CheckCircle size={20} />, color: 'bg-indigo-50 text-indigo-600' },
  soothing: { icon: <Heart size={20} />, color: 'bg-pink-50 text-pink-600' },
  firming: { icon: <Zap size={20} />, color: 'bg-orange-50 text-orange-600' },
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
 * Шаг 3 — шаблон сборки из своих средств (buildRoutinePlan).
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
    setCardGoals,
    updateScenario,
    markCardAssembled,
  } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      scenarios: s.scenarios,
      cosmeticBag: s.cosmeticBag,
      createScenario: s.createScenario,
      setCardGoals: s.setCardGoals,
      updateScenario: s.updateScenario,
      markCardAssembled: s.markCardAssembled,
    })),
  );
  const { t } = useTranslation(profile.language);

  const mode: 'create' | 'edit' = cardId ? 'edit' : 'create';
  const card = cardId ? (scenarios.find((s) => s.id === cardId) ?? null) : null;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(card?.name ?? '');
  const [goals, setGoals] = useState<CosmeticGoal[]>(card?.goals ?? []);
  /* Явно выбранная готовая схема: мини-экскурс берётся из неё, даже если
     пара целей совпадает с другой схемой (анти-эйдж старт/медиум/про). */
  const [comboId, setComboId] = useState<string | null>(card?.comboId ?? null);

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
  const guideBase = matchedCombo ? matchedCombo.titleKey.slice(0, -'.title'.length) : null;
  /* Fallback-экскурс для произвольных целей: слоты утро/вечер из GOAL_PLANS. */
  const guideSlots = useMemo(
    () => (matchedCombo ? null : getGoalSlots(goals)),
    [matchedCombo, goals],
  );

  const isSensitive = profile.sensitivity === 'high' || profile.skinType === 'sensitive';
  const isPregnant = profile.pregnancy;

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

  /* Предпросмотр: выбранные цели × инвентарь карточки/косметички, без UV (детерминированно). */
  const previewItems = card ? card.items : cosmeticBag;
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
    if (mode === 'create') {
      createScenario(name, goals, comboId ?? undefined);
      const newId = useAppStore.getState().activeScenarioId;
      if (newId) markCardAssembled(newId);
    } else if (card) {
      const trimmed = name.trim();
      if (trimmed && trimmed !== card.name) {
        updateScenario(card.id, { name: trimmed });
      }
      updateScenario(card.id, { comboId: comboId ?? undefined });
      setCardGoals(card.id, goals);
      markCardAssembled(card.id);
    }
    onClose();
  };

  const stepLabel =
    step === 1
      ? t('cosmeticBag.cards.stepGoals')
      : step === 2
        ? t('cosmeticBag.cards.stepGuide')
        : t('cosmeticBag.cards.stepPreview');

  return (
    <div className="fixed inset-0 z-60 flex items-end justify-center bg-black/50 sm:items-center">
      <div
        className="bg-surface flex max-h-[90vh] w-full max-w-lg flex-col overflow-y-auto rounded-t-2xl shadow-xl sm:rounded-2xl"
        data-testid="routine-wizard-dialog"
      >
        {/* Header */}
        <div className="border-border-main bg-surface sticky top-0 z-10 flex items-center justify-between border-b px-5 py-4">
          <div>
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
            className="text-text-tertiary hover:text-text-secondary p-2 transition-colors"
            aria-label={String(t('cosmeticBag.wizardClose'))}
          >
            <X size={20} />
          </button>
        </div>

        {step === 1 ? (
          <>
            <div className="space-y-5 p-5">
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
              {isPregnant && (
                <div className="flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 p-3">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-red-500" />
                  <p className="text-[12px] leading-relaxed text-red-700">
                    {String(t('cosmeticBag.wizardPregnancyWarning'))}
                  </p>
                </div>
              )}
              {isSensitive && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 p-3">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-500" />
                  <p className="text-[12px] leading-relaxed text-amber-700">
                    {String(t('cosmeticBag.wizardSensitiveWarning'))}
                  </p>
                </div>
              )}
              {profile.skinType === 'dry' && (
                <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3">
                  <Droplets size={16} className="mt-0.5 shrink-0 text-blue-500" />
                  <p className="text-[12px] leading-relaxed text-blue-700">
                    {String(t('cosmeticBag.wizardDryTip'))}
                  </p>
                </div>
              )}
              {profile.skinType === 'oily' && (
                <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3">
                  <Droplets size={16} className="mt-0.5 shrink-0 text-blue-500" />
                  <p className="text-[12px] leading-relaxed text-blue-700">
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
                      (c) => (c.group ?? 'base') === group.id,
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
                      const info = GOAL_INFO[goal];
                      return (
                        <div
                          key={goal}
                          className="bg-surface-secondary border-border-light rounded-xl border p-3"
                        >
                          <p className="text-text-primary text-[12px] font-semibold">
                            {String(t(GOAL_LABEL_KEYS[goal]))}
                          </p>
                          <p className="text-text-secondary mt-1 text-[12px] leading-relaxed">
                            {String(t(info.descriptionKey))}
                          </p>
                          <p className="text-text-tertiary mt-1 text-[11px]">
                            {String(t(info.benefitsKey))}
                          </p>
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
                      ? 'border-amber-100 bg-amber-50 text-amber-700'
                      : validation.valid
                        ? 'border-green-100 bg-green-50 text-green-700'
                        : 'border-red-100 bg-red-50 text-red-700'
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
                    <p className="mt-0.5">{String(t(validation.reasonKey))}</p>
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
            <div className="border-border-main bg-surface pb-safe sticky bottom-0 flex gap-3 border-t px-5 py-4">
              <button
                onClick={onClose}
                className="border-border-main text-text-secondary hover:bg-surface-secondary flex-1 rounded-xl border py-3 font-medium transition-colors"
              >
                {t('cosmeticBag.wizardClose')}
              </button>
              <button
                data-testid="routine-wizard-next"
                onClick={() => setStep(2)}
                disabled={!canProceed}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 font-medium transition-colors ${
                  canProceed
                    ? 'bg-primary hover:bg-primary-dark text-white'
                    : 'bg-surface-secondary text-text-tertiary cursor-not-allowed'
                }`}
              >
                {t('cosmeticBag.cards.nextStep')} <ArrowRight size={16} />
              </button>
            </div>
          </>
        ) : step === 2 ? (
          <>
            <div className="space-y-4 p-5" data-testid="routine-wizard-guide">
              {/* О вашем выборе */}
              <div
                className="bg-primary/5 border-primary/20 rounded-2xl border p-4"
                data-testid="routine-wizard-guide-about"
              >
                <p className="text-primary mb-1.5 text-[11px] font-bold tracking-widest uppercase">
                  {t('cosmeticBag.cards.guideAboutTitle')}
                </p>
                {matchedCombo && guideBase ? (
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
                          {String(t(GOAL_INFO[goal].descriptionKey))}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Что искать при покупке */}
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-widest text-emerald-700 uppercase">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-100">
                    <ShoppingBag size={13} className="text-emerald-600" />
                  </span>
                  {t('cosmeticBag.cards.guideBuyTitle')}
                </p>
                {matchedCombo && guideBase ? (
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
                          {goalActiveTags(goal).map((tag) => (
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
              <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-widest text-violet-700 uppercase">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-100">
                    <Layers size={13} className="text-violet-600" />
                  </span>
                  {t('cosmeticBag.cards.guideCombineTitle')}
                </p>
                {matchedCombo && guideBase ? (
                  <p className="text-text-secondary text-[12px] leading-relaxed">
                    {String(t(`${guideBase}.guide.combine`))}
                  </p>
                ) : goals.length === 2 ? (
                  <p className="text-text-secondary text-[12px] leading-relaxed">
                    {String(t(getGoalCompatibility(goals[0], goals[1]).reasonKey))}
                  </p>
                ) : (
                  <p className="text-text-secondary text-[12px] leading-relaxed">
                    {String(t('cosmeticBag.goalCombos.reasonOk'))}
                  </p>
                )}
                <p className="text-text-tertiary mt-2 text-[11px] leading-relaxed">
                  {t('cosmeticBag.cards.guideCombineNote')}
                </p>
              </div>

              {/* Утро и вечер */}
              <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-widest text-amber-700 uppercase">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-100">
                    <SunMoon size={13} className="text-amber-600" />
                  </span>
                  {t('cosmeticBag.cards.guideAmPmTitle')}
                </p>
                {matchedCombo && guideBase ? (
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
                                    .filter((x): x is ActiveTag => Boolean(x)),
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
            <div className="border-border-main bg-surface pb-safe sticky bottom-0 flex gap-3 border-t px-5 py-4">
              <button
                data-testid="routine-wizard-back"
                onClick={() => setStep(1)}
                className="border-border-main text-text-secondary hover:bg-surface-secondary flex flex-1 items-center justify-center gap-2 rounded-xl border py-3 font-medium transition-colors"
              >
                <ArrowLeft size={16} /> {t('cosmeticBag.wizardBack')}
              </button>
              <button
                data-testid="routine-wizard-next"
                onClick={() => setStep(3)}
                className="bg-primary hover:bg-primary-dark flex flex-1 items-center justify-center gap-2 rounded-xl py-3 font-medium text-white transition-colors"
              >
                {t('cosmeticBag.cards.nextStep')} <ArrowRight size={16} />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-4 p-5">
              <div>
                <p className="text-text-primary text-[13px] font-semibold">
                  {t('cosmeticBag.cards.previewTitle')}
                </p>
                <p className="text-text-tertiary mt-0.5 text-[12px]">
                  {String(t('cosmeticBag.mentor.subtitle'))}
                </p>
              </div>

              {previewItems.length === 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3">
                  <Sparkles size={14} className="mt-0.5 shrink-0 text-blue-500" />
                  <p className="text-[12px] leading-relaxed text-blue-700">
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
            <div className="border-border-main bg-surface pb-safe sticky bottom-0 flex gap-3 border-t px-5 py-4">
              <button
                data-testid="routine-wizard-back"
                onClick={() => setStep(2)}
                className="border-border-main text-text-secondary hover:bg-surface-secondary flex flex-1 items-center justify-center gap-2 rounded-xl border py-3 font-medium transition-colors"
              >
                <ArrowLeft size={16} /> {t('cosmeticBag.wizardBack')}
              </button>
              <button
                data-testid="routine-wizard-add"
                onClick={handleConfirm}
                className="bg-primary hover:bg-primary-dark flex-1 rounded-xl py-3 font-medium text-white transition-colors"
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
