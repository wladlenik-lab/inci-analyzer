import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { clsx } from 'clsx';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronDown,
  Check,
  X,
  ExternalLink,
  Beaker,
  Droplets,
  FlaskConical,
  Shield,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import * as Select from '@radix-ui/react-select';
import { useTranslation, ingredientCategoryLabel, ingredientFunctionLabel } from '../../i18n';
import { useAppStore } from '../../store';
import { findIngredientByName } from '../../services/ingredientDbService';
import { resolvePregnancyUiState } from '../../services/pregnancySafety';
import { EvidenceTierBadge, IngredientInteractions } from './ingredientCardParts';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { relevantDisplayFunctions } from '../../services/productTypeRelevance';
import { pickIngredientDisplay } from '../../utils/inciParser';
import { useDialogA11y } from '../../hooks';

// Per-row derived-value memo: inferRole runs several regexes for every
// ingredient on every render of the results list. Caching by a stable key
// avoids recomputing it while scrolling / re-rendering.
const roleMemo = new Map<string, ReturnType<typeof inferRole>>();
function memoInferRole(ing: Parameters<typeof inferRole>[0]): ReturnType<typeof inferRole> {
  const key = `${ing.position}|${ing.rating}|${ing.concentration}|${(ing.functions || []).join(',')}`;
  const hit = roleMemo.get(key);
  if (hit) return hit;
  const value = inferRole(ing);
  roleMemo.set(key, value);
  return value;
}

/** Infer ingredient role from available data. */
function inferRole(ing: {
  position: number;
  functions: string[];
  rating: string;
  concentration: string;
}): { label: string; color: string; icon: React.ReactNode } {
  const fns = Array.isArray(ing.functions) ? ing.functions : [];
  const hasActiveFunction = fns.some((f) =>
    /anti_aging|brightening|exfoliation|soothing|antioxidant|sun_protection|anti_acne|sebum_control/i.test(
      f,
    ),
  );
  const isPreservative = fns.some((f) => /preservative|antimicrobial/i.test(f));
  const isBase =
    ing.position <= 3 || fns.some((f) => /solvent|emollient|humectant|viscosity/i.test(f));
  const concStr = ing.concentration ? String(ing.concentration) : '';
  const hasConcentration = concStr !== '' && concStr !== '-';

  if (isPreservative)
    return {
      label: 'preservative',
      color: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
      icon: <Shield size={9} />,
    };
  if (hasActiveFunction || (ing.rating === 'good' && hasConcentration && ing.position <= 10))
    return {
      label: 'active',
      color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300',
      icon: <Beaker size={9} />,
    };
  if (isBase)
    return {
      label: 'base',
      color: 'bg-sky-50 text-sky-600 dark:bg-sky-950/30 dark:text-sky-300',
      icon: <Droplets size={9} />,
    };
  return {
    label: 'supporting',
    color: 'bg-violet-50 text-violet-600 dark:bg-violet-950/30 dark:text-violet-300',
    icon: <FlaskConical size={9} />,
  };
}

/** Parse ppm from concentration string. */
function parsePpm(concentration: string | number | undefined): string | null {
  if (!concentration) return null;
  const str = String(concentration);
  const match = str.match(/(\d+(?:\.\d+)?)\s*ppm/i);
  return match ? `${match[1]} ppm` : null;
}

/** Check if concentration looks like a working percentage. */
function parseWorkingPct(concentration: string | number | undefined): number | null {
  if (!concentration) return null;
  const str = String(concentration);
  const match = str.match(/(\d+(?:\.\d+)?)\s*%/);
  return match ? parseFloat(match[1]) : null;
}

const ROLE_LABELS: Record<string, { ru: string; en: string }> = {
  active: { ru: 'Актив', en: 'Active' },
  supporting: { ru: 'Вспом.', en: 'Support' },
  base: { ru: 'Основа', en: 'Base' },
  preservative: { ru: 'Консерв.', en: 'Preserv.' },
};

export function IngredientsList({
  defaultExpanded = false,
  hideHeaderToggle = false,
}: {
  defaultExpanded?: boolean;
  /** Внешний контейнер сам решает, показывать список (ResultScreen) — прячем
   *  собственный переключатель, чтобы не было двух кнопок «Скрыть состав». */
  hideHeaderToggle?: boolean;
}) {
  const { currentAnalysis, profile } = useAppStore();
  const { t, tt } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [showIngredients, setShowIngredients] = useState(defaultExpanded);
  const [filter, setFilter] = useState<'all' | 'good' | 'warning' | 'bad' | 'unknown' | 'neutral'>(
    'all',
  );
  const [selectedIngredientName, setSelectedIngredientName] = useState<string | null>(null);
  const sheetRef = useDialogA11y<HTMLDivElement>(!!selectedIngredientName, () =>
    setSelectedIngredientName(null),
  );
  const [selectedIngredient, setSelectedIngredient] = useState<IngredientDBEntry | null>(null);
  const [, setLoadingDetail] = useState(false);

  useEffect(() => {
    if (!selectedIngredientName) {
      setSelectedIngredient(null);
      return;
    }
    setLoadingDetail(true);
    findIngredientByName(selectedIngredientName)
      .then((entry) => setSelectedIngredient(entry))
      .finally(() => setLoadingDetail(false));
  }, [selectedIngredientName]);

  // Build contributor set from product profile actions for highlighting
  const contributorNames = useMemo(() => {
    const names = new Set<string>();
    const actions = currentAnalysis?.productProfile?.actions ?? [];
    for (const action of actions) {
      for (const c of action.contributors ?? []) {
        names.add(c.toLowerCase());
      }
    }
    return names;
  }, [currentAnalysis?.productProfile?.actions]);

  const lang = profile.language === 'en' ? 'en' : 'ru';

  if (!currentAnalysis) return null;

  const visibleIngredients = profile.showUnknownIngredients
    ? currentAnalysis.ingredients
    : currentAnalysis.ingredients.filter((ing) => ing.rating !== 'unknown');

  const filteredIngredients = visibleIngredients.filter(
    (ing) => filter === 'all' || ing.rating === filter,
  );

  const stats = {
    good: visibleIngredients.filter((i) => i.rating === 'good').length,
    warning: visibleIngredients.filter((i) => i.rating === 'warning').length,
    bad: visibleIngredients.filter((i) => i.rating === 'bad').length,
    unknown: visibleIngredients.filter((i) => i.rating === 'unknown').length,
    neutral: visibleIngredients.filter((i) => i.rating === 'neutral').length,
  };

  return (
    <div className="mx-4 mt-3">
      {!hideHeaderToggle && (
        <button
          onClick={() => setShowIngredients(!showIngredients)}
          className="bg-surface border-border-main flex w-full items-center justify-between rounded-2xl border p-4 transition-transform active:scale-[0.98]"
        >
          <span className="text-text-primary font-sans text-[15px] font-medium">
            {showIngredients
              ? t('result.hideIngredients')
              : t('result.showIngredients').replace(
                  '{{count}}',
                  visibleIngredients.length.toString(),
                )}
          </span>
          <ChevronDown
            size={18}
            className={`text-text-tertiary transition-transform ${showIngredients ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      <AnimatePresence>
        {showIngredients && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3"
          >
            <div className="mb-3 flex flex-wrap gap-2">
              <div className="bg-status-good-light flex items-center rounded-md px-2 py-1 font-sans text-[12px] text-[#2E7D32]">
                <CheckCircle2 size={12} className="mr-1" /> {stats.good} {t('result.good')}
              </div>
              <div className="bg-status-warning-light flex items-center rounded-md px-2 py-1 font-sans text-[12px] text-[#E65100]">
                <AlertTriangle size={12} className="mr-1" /> {stats.warning} {t('result.warning')}
              </div>
              <div className="bg-status-danger-light flex items-center rounded-md px-2 py-1 font-sans text-[12px] text-[#C62828]">
                <XCircle size={12} className="mr-1" /> {stats.bad} {t('result.bad')}
              </div>
              {(stats.unknown > 0 || stats.neutral > 0) && (
                <div className="bg-status-unknown-light flex items-center rounded-md px-2 py-1 font-sans text-[12px] text-[#666666]">
                  <span className="mr-1">?</span> {stats.unknown + stats.neutral}{' '}
                  {t('result.unknown')}
                </div>
              )}
            </div>

            <div className="mb-3">
              <Select.Root
                value={filter}
                onValueChange={(v: 'all' | 'good' | 'warning' | 'bad' | 'unknown' | 'neutral') =>
                  setFilter(v)
                }
              >
                <Select.Trigger className="bg-surface text-primary data-placeholder:text-primary hover:bg-surface-secondary inline-flex h-8.75 items-center justify-between gap-1.25 rounded-lg px-3.75 text-[13px] leading-none shadow-[0_2px_10px] shadow-black/10 outline-none focus:shadow-[0_0_0_2px] focus:shadow-black">
                  <Select.Value placeholder={t('result.filterAll')} />
                  <Select.Icon className="text-primary">
                    <ChevronDown size={14} />
                  </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                  <Select.Content className="bg-surface z-50 overflow-hidden rounded-md shadow-[0px_10px_38px_-10px_rgba(22,23,24,0.35),0px_10px_20px_-15px_rgba(22,23,24,0.2)]">
                    <Select.ScrollUpButton className="bg-surface text-primary flex h-6.25 cursor-default items-center justify-center">
                      <ChevronDown size={14} className="rotate-180" />
                    </Select.ScrollUpButton>
                    <Select.Viewport className="p-1.25">
                      {['all', 'good', 'warning', 'bad', 'unknown', 'neutral'].map((f) => (
                        <Select.Item
                          key={f}
                          value={f}
                          className="text-primary rounded-0.75 data-highlighted:bg-primary data-highlighted:text-text-on-primary relative flex h-6.25 items-center pr-8.75 pl-6.25 text-[13px] leading-none select-none data-disabled:pointer-events-none data-disabled:text-gray-300 data-highlighted:outline-none"
                        >
                          <Select.ItemText>
                            {f === 'all'
                              ? t('result.filterAll')
                              : f === 'good'
                                ? t('result.filterGood')
                                : f === 'warning'
                                  ? t('result.filterWarning')
                                  : f === 'bad'
                                    ? t('result.filterBad')
                                    : f === 'neutral'
                                      ? tt('result.filterNeutral', 'Neutral')
                                      : t('result.filterUnknown')}
                          </Select.ItemText>
                          <Select.ItemIndicator className="absolute left-0 inline-flex w-6.25 items-center justify-center">
                            <Check size={14} />
                          </Select.ItemIndicator>
                        </Select.Item>
                      ))}
                    </Select.Viewport>
                    <Select.ScrollDownButton className="bg-surface text-primary flex h-6.25 cursor-default items-center justify-center">
                      <ChevronDown size={14} />
                    </Select.ScrollDownButton>
                  </Select.Content>
                </Select.Portal>
              </Select.Root>
            </div>

            <div className="space-y-1.5">
              {filteredIngredients.map((ing, idx) => {
                const role = memoInferRole(ing);
                const isContributor = contributorNames.has(ing.name.toLowerCase());
                const ppm = parsePpm(ing.concentration);
                const pct = parseWorkingPct(ing.concentration);
                const concStr = ing.concentration ? String(ing.concentration) : '';
                const hasConc = concStr !== '' && concStr !== '-';

                return (
                  <div
                    key={idx}
                    onClick={() => setSelectedIngredientName(ing.name)}
                    className={clsx(
                      'flex cursor-pointer flex-col rounded-xl border-l-[3px] p-3 transition-all active:opacity-90',
                      isContributor
                        ? 'bg-primary/5 border-l-primary ring-primary/10 ring-1'
                        : ing.prohibited === true
                          ? 'bg-status-danger-light border-status-danger'
                          : ing.rating === 'good'
                            ? 'bg-status-good-light border-status-good'
                            : ing.rating === 'warning'
                              ? 'bg-status-warning-light border-status-warning'
                              : ing.rating === 'bad'
                                ? 'bg-status-danger-light border-status-danger'
                                : 'bg-status-unknown-light border-status-unknown',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex min-w-0 flex-1 items-center">
                        <div
                          className={clsx(
                            'mr-2 h-2 w-2 shrink-0 rounded-full',
                            ing.prohibited === true
                              ? 'bg-status-danger'
                              : ing.rating === 'good'
                                ? 'bg-status-good'
                                : ing.rating === 'warning'
                                  ? 'bg-status-warning'
                                  : ing.rating === 'bad'
                                    ? 'bg-status-danger'
                                    : 'bg-status-unknown',
                          )}
                        />
                        <span className="text-text-primary truncate font-sans text-[14px] font-semibold">
                          {pickIngredientDisplay(ing.russianName ?? ing.name, ing.name)}
                        </span>
                        {/* ENG-05: запрещённое Annex II вещество обязано быть
                            названо прямо в списке, а не только в карточке риска. */}
                        {ing.prohibited === true && (
                          <span className="bg-status-danger ml-1.5 shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white">
                            {tt('result.prohibitedBadge', 'Запрещено в ЕС')}
                          </span>
                        )}
                        {isContributor && (
                          <span className="bg-primary/10 text-primary ml-1.5 shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold">
                            ★
                          </span>
                        )}
                      </div>
                      <div className="ml-2 flex shrink-0 items-center gap-1.5">
                        <span
                          className={clsx(
                            'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-sans text-[10px] font-medium',
                            role.color,
                          )}
                        >
                          {role.icon}
                          {ROLE_LABELS[role.label]?.[lang] || role.label}
                        </span>
                        {/* ENG-12: позиции 1-based — «#0 для Aqua» путал порядок INCI. */}
                        <span className="font-sans text-[11px] text-[#999999]">
                          #{ing.position + 1}
                        </span>
                      </div>
                    </div>
                    {profile.language === 'ru'
                      ? ing.russianName && (
                          <div className="text-text-secondary mt-0.5 ml-4 font-sans text-[12px]">
                            {ing.russianName}
                          </div>
                        )
                      : ing.englishName && (
                          <div className="text-text-secondary mt-0.5 ml-4 font-sans text-[12px]">
                            {ing.englishName}
                          </div>
                        )}

                    {/* Concentration display - prominent when available */}
                    {hasConc && (
                      <div className="mt-1.5 ml-4 flex items-center gap-1.5">
                        <span
                          className={clsx(
                            'rounded-md px-2 py-0.5 font-sans text-[12px] font-bold',
                            pct !== null && pct >= 1
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : pct !== null
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300'
                                : ppm
                                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
                                  : 'bg-surface-secondary text-text-secondary',
                          )}
                        >
                          {ppm || concStr}
                        </span>
                        {pct !== null && ppm && (
                          <span className="font-sans text-[10px] text-blue-600 dark:text-blue-400">
                            ({ppm})
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-2 ml-4 flex flex-wrap gap-1.5">
                      {relevantDisplayFunctions(ing.functions, currentAnalysis.productType).map(
                        (f) => (
                          <span
                            key={f}
                            className="bg-primary/10 text-primary rounded-md px-2 py-0.5 font-sans text-[11px]"
                          >
                            {ingredientFunctionLabel(profile.language, f)}
                          </span>
                        ),
                      )}
                      {ing.isMarketing && (
                        <span className="bg-status-danger-light text-status-danger rounded-md px-2 py-0.5 font-sans text-[11px]">
                          {t('result.marketingDose')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedIngredientName ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-70 flex items-end bg-black/40"
            onClick={() => setSelectedIngredientName(null)}
          >
            <motion.div
              ref={sheetRef}
              role="dialog"
              aria-modal="true"
              aria-label={selectedIngredientName}
              tabIndex={-1}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 240 }}
              className="bg-surface pb-safe max-h-[75vh] w-full overflow-y-auto rounded-t-3xl p-4 outline-none"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-text-primary font-sans text-[18px] font-semibold">
                    {selectedIngredientName}
                  </h3>
                  <p className="text-text-tertiary mt-1 font-sans text-[12px]">
                    {selectedIngredient?.category
                      ? ingredientCategoryLabel(profile.language, selectedIngredient.category)
                      : tt('ingredient.categoryUnknown', 'Ингредиент')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedIngredientName(null)}
                  aria-label={String(t('common.close'))}
                  className="bg-surface-secondary flex h-9 w-9 items-center justify-center rounded-xl"
                >
                  <X size={16} className="text-text-secondary" />
                </button>
              </div>

              {selectedIngredient ? (
                <>
                  <div className="mt-1">
                    <EvidenceTierBadge
                      tier={selectedIngredient.evidenceTier}
                      language={profile.language}
                    />
                  </div>
                  {selectedIngredient.description && (
                    <p className="text-text-secondary mt-3 font-sans text-[14px] leading-relaxed">
                      {selectedIngredient.description}
                    </p>
                  )}

                  {/* Flags row: allergen / endocrine / fungal */}
                  {(selectedIngredient.allergenFlag ||
                    selectedIngredient.endocrineDisruptor ||
                    selectedIngredient.fungalAcneSafe !== undefined) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {selectedIngredient.allergenFlag && (
                        <span className="bg-status-danger-light text-status-danger rounded-md px-2 py-1 font-sans text-[11px] font-medium">
                          ⚠ {t('cosmeticBag.ingredientDetail.allergen')}
                        </span>
                      )}
                      {selectedIngredient.endocrineDisruptor && (
                        <span className="rounded-md bg-orange-50 px-2 py-1 font-sans text-[11px] font-medium text-orange-800 dark:bg-orange-950/60 dark:text-orange-300">
                          ⚠ {t('cosmeticBag.ingredientDetail.endocrine')}
                        </span>
                      )}
                      {selectedIngredient.fungalAcneSafe === true && (
                        <span className="bg-status-good-light text-status-good rounded-md px-2 py-1 font-sans text-[11px] font-medium">
                          ✓ {t('cosmeticBag.ingredientDetail.fungalSafe')}
                        </span>
                      )}
                      {selectedIngredient.fungalAcneSafe === false && (
                        <span className="bg-status-warning-light text-status-warning rounded-md px-2 py-1 font-sans text-[11px] font-medium">
                          ✗ {t('cosmeticBag.ingredientDetail.fungalUnsafe')}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {selectedIngredient.typicalConcentration && (
                      <span className="bg-primary-light text-primary rounded-md px-2 py-1 font-sans text-[12px]">
                        {t('cosmeticBag.ingredientDetail.typical')}:{' '}
                        {selectedIngredient.typicalConcentration}
                      </span>
                    )}
                    <span className="bg-surface-secondary text-text-secondary rounded-md px-2 py-1 font-sans text-[12px]">
                      {t('cosmeticBag.ingredientDetail.comedogenic')}:{' '}
                      {selectedIngredient.comedogenic != null &&
                      selectedIngredient.evidenceTier === 'expert'
                        ? String(t('cosmeticBag.ingredientDetail.comedogenicValue')).replace(
                            '{{value}}',
                            String(selectedIngredient.comedogenic),
                          )
                        : t('cosmeticBag.ingredientDetail.comedogenicUnknown')}
                    </span>
                    {(() => {
                      const st = resolvePregnancyUiState(
                        selectedIngredient.name,
                        selectedIngredient,
                      );
                      const cls =
                        st === 'unsafe'
                          ? 'bg-status-danger-light text-status-danger'
                          : st === 'caution'
                            ? 'bg-status-warning-light text-status-warning'
                            : st === 'safe'
                              ? 'bg-status-good-light text-status-good'
                              : 'bg-surface-secondary text-text-secondary';
                      const label =
                        st === 'unsafe'
                          ? t('cosmeticBag.ingredientDetail.pregnancyUnsafe')
                          : st === 'caution'
                            ? t('cosmeticBag.ingredientDetail.pregnancyCaution')
                            : st === 'safe'
                              ? t('cosmeticBag.ingredientDetail.pregnancySafe')
                              : t('cosmeticBag.ingredientDetail.pregnancyUnknown');
                      return (
                        <span className={`rounded-md px-2 py-1 font-sans text-[12px] ${cls}`}>
                          {t('cosmeticBag.ingredientDetail.pregnancy')}: {label}
                        </span>
                      );
                    })()}
                  </div>

                  {selectedIngredient.functions?.length > 0 && (
                    <div className="mt-3">
                      <p className="text-text-tertiary mb-1 font-sans text-[12px]">
                        {t('cosmeticBag.ingredientDetail.functions')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {relevantDisplayFunctions(
                          selectedIngredient.functions,
                          currentAnalysis.productType,
                        ).map((f) => (
                          <span
                            key={f}
                            className="bg-primary/10 text-primary rounded-md px-2 py-0.5 font-sans text-[11px]"
                          >
                            {ingredientFunctionLabel(profile.language, f)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <IngredientInteractions
                    conflicts={selectedIngredient.interactions?.conflicts ?? []}
                    synergies={selectedIngredient.interactions?.synergies ?? []}
                    language={profile.language}
                  />

                  {selectedIngredient.notes ? (
                    <p className="text-text-secondary mt-3 font-sans text-[13px] leading-relaxed">
                      {selectedIngredient.notes}
                    </p>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIngredientName(null);
                      navigate(`/ingredient/${encodeURIComponent(selectedIngredientName!)}`);
                    }}
                    className="bg-primary text-text-on-primary mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl font-sans text-[13px] font-medium active:opacity-90"
                  >
                    <ExternalLink size={14} />
                    {tt('ingredient.moreDetails', 'Подробнее об ингредиенте')}
                  </button>
                </>
              ) : (
                <p className="text-text-secondary mt-3 font-sans text-[13px]">
                  {t('cosmeticBag.ingredientDetail.notInDb')}
                </p>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
