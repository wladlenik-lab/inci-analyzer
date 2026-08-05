import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { clsx } from "clsx";
import { CheckCircle2, AlertTriangle, XCircle, ChevronDown, Check, X, ExternalLink, Beaker, Droplets, FlaskConical, Shield } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import * as Select from '@radix-ui/react-select';
import { useTranslation, ingredientCategoryLabel, ingredientFunctionLabel } from "../../i18n";
import { useAppStore } from "../../store";
import { findIngredientByName } from "../../services/ingredientDbService";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";

/** Infer ingredient role from available data. */
function inferRole(ing: { position: number; functions: string[]; rating: string; concentration: string }): { label: string; color: string; icon: React.ReactNode } {
  const fns = Array.isArray(ing.functions) ? ing.functions : [];
  const hasActiveFunction = fns.some(f =>
    /anti_aging|brightening|exfoliation|soothing|antioxidant|sun_protection|anti_acne|sebum_control/i.test(f)
  );
  const isPreservative = fns.some(f => /preservative|antimicrobial/i.test(f));
  const isBase = ing.position <= 3 || fns.some(f => /solvent|emollient|humectant|viscosity/i.test(f));
  const concStr = ing.concentration ? String(ing.concentration) : '';
  const hasConcentration = concStr !== '' && concStr !== '-';

  if (isPreservative) return { label: 'preservative', color: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400', icon: <Shield size={9} /> };
  if (hasActiveFunction || (ing.rating === 'good' && hasConcentration && ing.position <= 10)) return { label: 'active', color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300', icon: <Beaker size={9} /> };
  if (isBase) return { label: 'base', color: 'bg-sky-50 text-sky-600 dark:bg-sky-950/30 dark:text-sky-300', icon: <Droplets size={9} /> };
  return { label: 'supporting', color: 'bg-violet-50 text-violet-600 dark:bg-violet-950/30 dark:text-violet-300', icon: <FlaskConical size={9} /> };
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

export function IngredientsList({ defaultExpanded = false }: { defaultExpanded?: boolean }) {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [showIngredients, setShowIngredients] = useState(defaultExpanded);
  const [filter, setFilter] = useState<"all" | "good" | "warning" | "bad" | "unknown" | "neutral">("all");
  const [selectedIngredientName, setSelectedIngredientName] = useState<string | null>(null);
  const [selectedIngredient, setSelectedIngredient] = useState<IngredientDBEntry | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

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
    : currentAnalysis.ingredients.filter((ing) => ing.rating !== "unknown");

  const filteredIngredients = visibleIngredients.filter(
    (ing) => filter === "all" || ing.rating === filter
  );

  const stats = {
    good: visibleIngredients.filter((i) => i.rating === "good").length,
    warning: visibleIngredients.filter((i) => i.rating === "warning").length,
    bad: visibleIngredients.filter((i) => i.rating === "bad").length,
    unknown: visibleIngredients.filter((i) => i.rating === "unknown").length,
    neutral: visibleIngredients.filter((i) => i.rating === "neutral").length,
  };

  return (
    <div className="mx-4 mt-3">
      <button
        onClick={() => setShowIngredients(!showIngredients)}
        className="w-full bg-surface border border-border-main rounded-2xl p-4 flex justify-between items-center active:scale-[0.98] transition-transform"
      >
        <span className="font-sans font-medium text-[15px] text-text-primary">
          {showIngredients
            ? t("result.hideIngredients")
            : t("result.showIngredients").replace(
                "{{count}}",
                visibleIngredients.length.toString()
              )}
        </span>
        <ChevronDown size={18} className={`text-text-tertiary transition-transform ${showIngredients ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {showIngredients && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3"
          >
            <div className="flex flex-wrap gap-2 mb-3">
              <div className="bg-status-good-light text-[#2E7D32] px-2 py-1 rounded-md font-sans text-[12px] flex items-center">
                <CheckCircle2 size={12} className="mr-1" /> {stats.good}{" "}
                {t("result.good")}
              </div>
              <div className="bg-status-warning-light text-[#E65100] px-2 py-1 rounded-md font-sans text-[12px] flex items-center">
                <AlertTriangle size={12} className="mr-1" /> {stats.warning}{" "}
                {t("result.warning")}
              </div>
              <div className="bg-status-danger-light text-[#C62828] px-2 py-1 rounded-md font-sans text-[12px] flex items-center">
                <XCircle size={12} className="mr-1" /> {stats.bad}{" "}
                {t("result.bad")}
              </div>
              {(stats.unknown > 0 || stats.neutral > 0) && (
                <div className="bg-status-unknown-light text-[#666666] px-2 py-1 rounded-md font-sans text-[12px] flex items-center">
                  <span className="mr-1">?</span> {stats.unknown + stats.neutral}{" "}
                  {t("result.unknown")}
                </div>
              )}
            </div>

            <div className="mb-3">
              <Select.Root value={filter} onValueChange={(v: "all" | "good" | "warning" | "bad" | "unknown" | "neutral") => setFilter(v)}>
                <Select.Trigger className="inline-flex items-center justify-between rounded-lg px-[15px] text-[13px] leading-none h-[35px] gap-[5px] bg-white text-primary shadow-[0_2px_10px] shadow-black/10 hover:bg-gray-50 focus:shadow-[0_0_0_2px] focus:shadow-black data-[placeholder]:text-primary outline-none">
                  <Select.Value placeholder={t("result.filterAll")} />
                  <Select.Icon className="text-primary">
                    <ChevronDown size={14} />
                  </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                  <Select.Content className="overflow-hidden bg-white rounded-md shadow-[0px_10px_38px_-10px_rgba(22,_23,_24,_0.35),0px_10px_20px_-15px_rgba(22,_23,_24,_0.2)] z-50">
                    <Select.ScrollUpButton className="flex items-center justify-center h-[25px] bg-white text-primary cursor-default">
                      <ChevronDown size={14} className="rotate-180" />
                    </Select.ScrollUpButton>
                    <Select.Viewport className="p-[5px]">
                      {["all", "good", "warning", "bad", "unknown", "neutral"].map((f) => (
                        <Select.Item
                          key={f}
                          value={f}
                          className="text-[13px] leading-none text-primary rounded-[3px] flex items-center h-[25px] pr-[35px] pl-[25px] relative select-none data-[disabled]:text-gray-300 data-[disabled]:pointer-events-none data-[highlighted]:outline-none data-[highlighted]:bg-primary data-[highlighted]:text-white"
                        >
                          <Select.ItemText>
                            {f === "all"
                              ? t("result.filterAll")
                              : f === "good"
                              ? t("result.filterGood")
                              : f === "warning"
                              ? t("result.filterWarning")
                              : f === "bad"
                              ? t("result.filterBad")
                              : f === "neutral"
                              ? t("result.filterNeutral") || "Neutral"
                              : t("result.filterUnknown")}
                          </Select.ItemText>
                          <Select.ItemIndicator className="absolute left-[0] w-[25px] inline-flex items-center justify-center">
                            <Check size={14} />
                          </Select.ItemIndicator>
                        </Select.Item>
                      ))}
                    </Select.Viewport>
                    <Select.ScrollDownButton className="flex items-center justify-center h-[25px] bg-white text-primary cursor-default">
                      <ChevronDown size={14} />
                    </Select.ScrollDownButton>
                  </Select.Content>
                </Select.Portal>
              </Select.Root>
            </div>

            <div className="space-y-1.5">
              {filteredIngredients.map((ing, idx) => {
                const role = inferRole(ing);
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
                    "rounded-xl p-3 border-l-[3px] flex flex-col cursor-pointer active:opacity-90 transition-all",
                    isContributor
                      ? "bg-primary/5 border-l-primary ring-1 ring-primary/10"
                      : ing.rating === "good"
                      ? "bg-status-good-light border-status-good"
                      : ing.rating === "warning"
                      ? "bg-status-warning-light border-status-warning"
                      : ing.rating === "bad"
                      ? "bg-status-danger-light border-status-danger"
                      : "bg-status-unknown-light border-status-unknown"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center flex-1 min-w-0">
                      <div
                        className={clsx(
                          "w-2 h-2 rounded-full mr-2 shrink-0",
                          ing.rating === "good"
                            ? "bg-status-good"
                            : ing.rating === "warning"
                            ? "bg-status-warning"
                            : ing.rating === "bad"
                            ? "bg-status-danger"
                            : "bg-status-unknown"
                        )}
                      />
                      <span className="font-sans font-semibold text-[14px] text-text-primary truncate">
                        {ing.name}
                      </span>
                      {isContributor && (
                        <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold shrink-0">
                          ★
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 ml-2 shrink-0">
                      <span className={clsx(
                        "font-sans text-[10px] px-1.5 py-0.5 rounded-full font-medium inline-flex items-center gap-0.5",
                        role.color
                      )}>
                        {role.icon}
                        {ROLE_LABELS[role.label]?.[lang] || role.label}
                      </span>
                      <span className="font-sans text-[11px] text-[#999999]">
                        #{ing.position}
                      </span>
                    </div>
                  </div>
                  {profile.language === "ru"
                    ? ing.russianName && (
                        <div className="font-sans text-[12px] text-text-secondary mt-0.5 ml-4">
                          {ing.russianName}
                        </div>
                      )
                    : ing.englishName && (
                        <div className="font-sans text-[12px] text-text-secondary mt-0.5 ml-4">
                          {ing.englishName}
                        </div>
                      )}

                  {/* Concentration display - prominent when available */}
                  {hasConc && (
                    <div className="mt-1.5 ml-4 flex items-center gap-1.5">
                      <span className={clsx(
                        "font-sans text-[12px] font-bold px-2 py-0.5 rounded-md",
                        pct !== null && pct >= 1
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                          : pct !== null
                            ? "bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300"
                            : ppm
                              ? "bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300"
                              : "bg-surface-secondary text-text-secondary"
                      )}>
                        {ppm || concStr}
                      </span>
                      {pct !== null && ppm && (
                        <span className="font-sans text-[10px] text-blue-600 dark:text-blue-400">
                          ({ppm})
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 mt-2 ml-4">
                    {(Array.isArray(ing.functions) ? ing.functions : []).map((f) => (
                      <span
                        key={f}
                        className="bg-primary/10 text-primary font-sans text-[11px] px-2 py-0.5 rounded-md"
                      >
                        {ingredientFunctionLabel(profile.language, f)}
                      </span>
                    ))}
                    {ing.isMarketing && (
                      <span className="bg-status-danger-light text-status-danger font-sans text-[11px] px-2 py-0.5 rounded-md">
                        {t("result.marketingDose")}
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
            className="fixed inset-0 z-70 bg-black/40 flex items-end"
            onClick={() => setSelectedIngredientName(null)}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 240 }}
              className="w-full bg-surface rounded-t-3xl p-4 pb-safe max-h-[75vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-sans font-semibold text-[18px] text-text-primary">
                    {selectedIngredientName}
                  </h3>
                  <p className="font-sans text-[12px] text-text-tertiary mt-1">
                    {selectedIngredient?.category
                      ? ingredientCategoryLabel(profile.language, selectedIngredient.category)
                      : t("ingredient.categoryUnknown") || "Ингредиент"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedIngredientName(null)}
                  className="w-9 h-9 rounded-xl bg-surface-secondary flex items-center justify-center"
                >
                  <X size={16} className="text-text-secondary" />
                </button>
              </div>

              {selectedIngredient ? (
                <>
                  <p className="mt-3 font-sans text-[14px] text-text-secondary leading-relaxed">
                    {selectedIngredient.description}
                  </p>

                  {/* Flags row: allergen / endocrine / fungal */}
                  {(selectedIngredient.allergenFlag || selectedIngredient.endocrineDisruptor || selectedIngredient.fungalAcneSafe !== undefined) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {selectedIngredient.allergenFlag && (
                        <span className="px-2 py-1 rounded-md bg-red-50 text-red-700 text-[11px] font-medium font-sans">
                          ⚠ {t("cosmeticBag.ingredientDetail.allergen")}
                        </span>
                      )}
                      {selectedIngredient.endocrineDisruptor && (
                        <span className="px-2 py-1 rounded-md bg-orange-50 text-orange-700 text-[11px] font-medium font-sans">
                          ⚠ {t("cosmeticBag.ingredientDetail.endocrine")}
                        </span>
                      )}
                      {selectedIngredient.fungalAcneSafe === true && (
                        <span className="px-2 py-1 rounded-md bg-green-50 text-green-700 text-[11px] font-medium font-sans">
                          ✓ {t("cosmeticBag.ingredientDetail.fungalSafe")}
                        </span>
                      )}
                      {selectedIngredient.fungalAcneSafe === false && (
                        <span className="px-2 py-1 rounded-md bg-amber-50 text-amber-700 text-[11px] font-medium font-sans">
                          ✗ {t("cosmeticBag.ingredientDetail.fungalUnsafe")}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {selectedIngredient.typicalConcentration && (
                      <span className="px-2 py-1 rounded-md bg-primary-light text-primary text-[12px] font-sans">
                        {t("cosmeticBag.ingredientDetail.typical")}: {selectedIngredient.typicalConcentration}
                      </span>
                    )}
                    <span className="px-2 py-1 rounded-md bg-surface-secondary text-text-secondary text-[12px] font-sans">
                      {t("cosmeticBag.ingredientDetail.comedogenic")}:{" "}
                      {selectedIngredient.comedogenic != null
                        ? String(t("cosmeticBag.ingredientDetail.comedogenicValue")).replace("{{value}}", String(selectedIngredient.comedogenic))
                        : t("cosmeticBag.ingredientDetail.comedogenicUnknown")}
                    </span>
                    <span
                      className={`px-2 py-1 rounded-md text-[12px] font-sans ${
                        selectedIngredient.pregnancySafe === true
                          ? "bg-green-50 text-green-700"
                          : selectedIngredient.pregnancySafe === false
                            ? "bg-amber-50 text-amber-700"
                            : "bg-surface-secondary text-text-secondary"
                      }`}
                    >
                      {t("cosmeticBag.ingredientDetail.pregnancy")}:{" "}
                      {selectedIngredient.pregnancySafe === true
                        ? t("cosmeticBag.ingredientDetail.pregnancySafe")
                        : selectedIngredient.pregnancySafe === false
                          ? t("cosmeticBag.ingredientDetail.pregnancyCaution")
                          : t("cosmeticBag.ingredientDetail.pregnancyUnknown")}
                    </span>
                  </div>

                  {selectedIngredient.functions?.length > 0 && (
                    <div className="mt-3">
                      <p className="font-sans text-[12px] text-text-tertiary mb-1">{t("cosmeticBag.ingredientDetail.functions")}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedIngredient.functions.map((f) => (
                          <span key={f} className="bg-primary/10 text-primary font-sans text-[11px] px-2 py-0.5 rounded-md">
                            {ingredientFunctionLabel(profile.language, f)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedIngredient.notes ? (
                    <p className="mt-3 font-sans text-[13px] text-text-secondary leading-relaxed">
                      {selectedIngredient.notes}
                    </p>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIngredientName(null);
                      navigate(`/ingredient/${encodeURIComponent(selectedIngredientName!)}`);
                    }}
                    className="mt-4 w-full h-10 rounded-xl bg-primary text-white font-sans font-medium text-[13px] flex items-center justify-center gap-2 active:opacity-90"
                  >
                    <ExternalLink size={14} />
                    {t("ingredient.moreDetails") || "Подробнее об ингредиенте"}
                  </button>
                </>
              ) : (
                <p className="mt-3 font-sans text-[13px] text-text-secondary">
                  {t("cosmeticBag.ingredientDetail.notInDb")}
                </p>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
