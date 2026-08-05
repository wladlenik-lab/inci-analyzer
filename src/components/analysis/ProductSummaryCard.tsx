import React from 'react';
import { 
  ShieldCheck, 
  ShieldAlert, 
  Baby, 
  Zap, 
  Target,
  CheckCircle2,
  ChevronDown,
  Award,
  Sparkles
} from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { getProAnalysis } from '../../services/proAnalysisService';
import { getDominantAction } from '../../services/productActions';
import { clsx } from 'clsx';

export function ProductSummaryCard() {
  const { currentAnalysis, profile: userProfile } = useAppStore();
  const { t } = useTranslation(userProfile.language);
  const [pregnancyDetailsOpen, setPregnancyDetailsOpen] = React.useState(false);

  if (!currentAnalysis) return null;

  const proAnalysis = getProAnalysis(currentAnalysis);
  const dominantAction = currentAnalysis.productProfile 
    ? getDominantAction(currentAnalysis.productProfile.actions) 
    : null;
  
  const pregnancySafety = currentAnalysis.pregnancySafety ?? "unknown";
  const pregnancyUnknownList = currentAnalysis.pregnancyUnknownIngredients ?? [];
  const pregnancyUnsafeList = currentAnalysis.pregnancyUnsafeIngredients ?? [];
  const pregnancyCheckedCount = Math.max(
    0,
    (currentAnalysis.ingredients?.length ?? 0) - pregnancyUnknownList.length - pregnancyUnsafeList.length,
  );
  // «Нет данных» оставляем только когда данных нет вообще; иначе показываем
  // разбивку «проверено / без данных» (нейтральный amber-статус).
  const hasPregnancyEvidence =
    pregnancyCheckedCount > 0 || pregnancyUnknownList.length > 0 || pregnancyUnsafeList.length > 0;
  // Ф2/Ф3в: единая терминология беременности из i18n (те же ключи, что в SafetyCompatGrid).
  const pregnancyValue =
    pregnancySafety === "unsafe"
      ? t("analysis.pregnancyValueNo")
      : pregnancySafety === "unknown"
        ? hasPregnancyEvidence ? t("analysis.pregnancyValuePartial") : t("analysis.pregnancyValueNoData")
        : t("analysis.pregnancyValueYes");
  const pregnancyTone =
    pregnancySafety === "unsafe" ? "unsafe" : pregnancySafety === "unknown" ? "unknown" : "safe";

  const resolveKey = (key: string): string => {
    if (!key) return key;
    const result = t(key);
    return typeof result === "string" && result !== key ? result : key;
  };

  // One-liners carry the action after a colon (see reportBuilder) — resolve them
  // through the template instead of leaking the raw pseudo-key into the UI.
  const resolveOneLiner = (raw: string): string => {
    if (!raw) return raw;
    if (raw.startsWith("cosmeticBag.reportOneLiner:")) {
      const action = raw.slice("cosmeticBag.reportOneLiner:".length);
      return String(t("cosmeticBag.reportOneLiner")).replace("{{action}}", resolveKey(action));
    }
    return resolveKey(raw);
  };

  // Red-flag recommendations are useful as cautions, but they are not the same
  // semantic layer as "what this product is good for / when to avoid it".
  const findingPros = (currentAnalysis.structuredReport?.findings || [])
    .filter(f => f.icon === '✅' || f.icon === '💡')
    .map(f => f.note);
  
  const findingCons = (currentAnalysis.structuredReport?.findings || [])
    .filter(f => f.icon === '⚠️' || f.icon === '❌')
    .map(f => f.note);

  const profilePros = (currentAnalysis.productProfile?.bestFor || []).filter(
    (item) => item && item !== 'Универсальный уход',
  );
  const profileCons = (currentAnalysis.productProfile?.avoidIf || []).filter(
    (item) => item && item !== 'Нет специфических противопоказаний',
  );

  const semanticPros =
    proAnalysis.suitability.bestFor.length > 0
      ? [...new Set(proAnalysis.suitability.bestFor)]
      : [...new Set(profilePros)];
  const semanticCons =
    proAnalysis.suitability.avoidIf.length > 0
      ? [...new Set(proAnalysis.suitability.avoidIf)]
      : [...new Set(profileCons)];

  const displayPros = (semanticPros.length > 0 ? semanticPros : findingPros).slice(0, 3);
  const displayCons = (semanticCons.length > 0 ? semanticCons : findingCons).slice(0, 3);

  const activeCoverage = proAnalysis.activeCoverage;

  // Strength bucket → filled dots (0..3) + accessible label
  const filledStrength = dominantAction ? Math.min(Math.max(dominantAction.strength, 0), 3) : 0;
  const strengthLabel = dominantAction
    ? dominantAction.strength === 3
      ? t('result.strengthHigh')
      : dominantAction.strength === 2
        ? t('result.strengthMedium')
        : t('result.strengthSoft')
    : '';

  // Quality grade calculation
  const score = currentAnalysis.overallScore;
  const qualityGrade = score >= 8 ? 'A' : score >= 6 ? 'B' : score >= 4 ? 'C' : 'D';
  const gradeConfig: Record<string, { color: string; bg: string; border: string; ru: string; en: string }> = {
    A: { color: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-950/30', border: 'border-emerald-200 dark:border-emerald-800', ru: 'Качественное средство с рабочими концентрациями активов', en: 'Quality product with working active concentrations' },
    B: { color: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50 dark:bg-blue-950/30', border: 'border-blue-200 dark:border-blue-800', ru: 'Хорошее средство с заметными активами', en: 'Good product with notable actives' },
    C: { color: 'text-amber-700 dark:text-amber-300', bg: 'bg-amber-50 dark:bg-amber-950/30', border: 'border-amber-200 dark:border-amber-800', ru: 'Среднее качество, активы в слабых концентрациях', en: 'Average quality, actives in weak concentrations' },
    D: { color: 'text-rose-700 dark:text-rose-300', bg: 'bg-rose-50 dark:bg-rose-950/30', border: 'border-rose-200 dark:border-rose-800', ru: 'Слабый состав, маркетинговые дозы', en: 'Weak formula, marketing doses' },
  };
  const gc = gradeConfig[qualityGrade];
  const lang = userProfile.language === 'en' ? 'en' : 'ru';
  const marketingCount = (currentAnalysis.ingredients ?? []).filter(i => i.isMarketing).length;

  return (
    <div className="mx-4 mt-4 space-y-4">
      {/* 1. Primary Identity & Goals */}
      <div className="bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 space-y-4">
          <div className="space-y-1">
            <h3 className="text-[18px] font-serif font-bold text-text-primary leading-tight">
              {currentAnalysis.productProfile?.archetypeLabelRu || t(`categories.${currentAnalysis.productType}.title`)}
            </h3>
            <p className="text-[13px] text-text-secondary leading-snug">
              {resolveOneLiner(currentAnalysis.productProfile?.oneLiner || '')}
            </p>
          </div>

          {/* Quick Actions/Goals Grid */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-2 p-2 rounded-xl bg-surface-secondary/50 border border-border-light">
              <Target size={14} className="text-primary shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-text-tertiary uppercase font-bold tracking-tight">{t('result.goalLabel')}</div>
                <div className="text-[12px] font-semibold text-text-primary truncate">
                  {dominantAction?.labelRu || t('result.generalCare')}
                </div>
              </div>
            </div>
            <div
              className={clsx(
                "flex items-center gap-2 p-2 rounded-xl border",
                pregnancyTone === "safe"
                  ? "bg-emerald-50 border-emerald-100"
                  : pregnancyTone === "unknown"
                    ? "bg-amber-50/70 border-amber-200/70"
                    : "bg-rose-50 border-rose-100",
              )}
            >
              <Baby
                size={14}
                className={
                  pregnancyTone === "safe"
                    ? "text-emerald-600"
                    : pregnancyTone === "unknown"
                      ? "text-amber-600"
                      : "text-rose-600"
                }
              />
              <div className="min-w-0">
                <div className="text-[10px] text-text-tertiary uppercase font-bold tracking-tight">{t('analysis.pregnancyLabel')}</div>
                <div
                  className={clsx(
                    "text-[12px] font-semibold truncate",
                    pregnancyTone === "safe"
                      ? "text-emerald-700"
                      : pregnancyTone === "unknown"
                        ? "text-amber-700"
                        : "text-rose-700",
                  )}
                >
                  {pregnancyValue}
                </div>
              </div>
            </div>
          </div>

          {/* Pregnancy details: breakdown + expandable ingredient list + disclaimer */}
          {currentAnalysis.pregnancySafety && (
            <div
              className={clsx(
                "rounded-xl border p-3 space-y-2",
                pregnancyTone === "safe" && "bg-emerald-50/60 border-emerald-100",
                pregnancyTone === "unknown" && "bg-amber-50/70 border-amber-200/70",
                pregnancyTone === "unsafe" && "bg-rose-50/70 border-rose-200/70",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Baby
                    size={14}
                    className={clsx(
                      "shrink-0",
                      pregnancyTone === "safe"
                        ? "text-emerald-600"
                        : pregnancyTone === "unknown"
                          ? "text-amber-600"
                          : "text-rose-600",
                    )}
                  />
                  <span
                    className={clsx(
                      "text-[12px] font-semibold leading-tight",
                      pregnancyTone === "safe"
                        ? "text-emerald-800"
                        : pregnancyTone === "unknown"
                          ? "text-amber-800"
                          : "text-rose-800",
                    )}
                  >
                    {pregnancyTone === "safe" && t("result.pregnancyChecked", { count: pregnancyCheckedCount })}
                    {pregnancyTone === "unknown" &&
                      t("result.pregnancyBreakdown", {
                        checked: pregnancyCheckedCount,
                        unknown: pregnancyUnknownList.length,
                      })}
                    {pregnancyTone === "unsafe" &&
                      t("result.pregnancyUnsafeSummary", { count: pregnancyUnsafeList.length })}
                  </span>
                </div>
                {pregnancyTone !== "safe" && (pregnancyUnsafeList.length > 0 || pregnancyUnknownList.length > 0) && (
                  <button
                    type="button"
                    onClick={() => setPregnancyDetailsOpen((open) => !open)}
                    className="flex items-center gap-1 text-[11px] font-semibold text-text-secondary hover:text-text-primary transition-colors shrink-0"
                  >
                    {pregnancyDetailsOpen ? t("result.pregnancyHideDetails") : t("result.pregnancyShowDetails")}
                    <ChevronDown
                      size={12}
                      className={clsx("transition-transform", pregnancyDetailsOpen && "rotate-180")}
                    />
                  </button>
                )}
              </div>

              {pregnancyDetailsOpen && (
                <div className="space-y-2">
                  {pregnancyUnsafeList.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {pregnancyUnsafeList.map((name) => (
                        <span
                          key={name}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/80 border border-rose-200 text-rose-700"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  )}
                  {pregnancyUnknownList.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] uppercase font-bold tracking-tight text-amber-600">
                        {t("result.pregnancyUnknownListTitle")}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {pregnancyUnknownList.map((name) => (
                          <span
                            key={name}
                            className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/80 border border-amber-200 text-amber-700"
                          >
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <p className="text-[10px] text-text-tertiary leading-snug">
                {t("result.pregnancyDisclaimer")}
              </p>
            </div>
          )}
          
          {/* Dominant Action Intensity — dot scale (score lives in the Hero) */}
          {dominantAction && (
            <div className="pt-1 flex items-center justify-between gap-4">
              <span className="text-[12px] text-text-secondary">
                {t('result.effectStrength', { action: dominantAction.labelRu })}
              </span>
              <div
                role="img"
                aria-label={`${dominantAction.labelRu} — ${strengthLabel}`}
                className="flex items-center gap-1.5"
              >
                {[1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={clsx(
                      "w-2.5 h-2.5 rounded-full transition-colors",
                      i <= filledStrength ? "bg-primary" : "bg-gray-200"
                    )}
                  />
                ))}
                <span className="sr-only">{strengthLabel}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. Effectiveness & Concentrations (The "Real vs Marketing" answer) */}
      <div className="bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/30 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap size={15} className="text-primary" />
            <span className="text-[13px] font-bold text-text-primary">{t('result.activeEffectiveness')}</span>
          </div>
          {activeCoverage && (
            <span className={clsx(
              "text-[10px] px-2 py-0.5 rounded-full font-bold border",
              activeCoverage.coverageScore >= 70 ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
              activeCoverage.coverageScore >= 40 ? "bg-amber-50 text-amber-700 border-amber-200" :
              "bg-rose-50 text-rose-700 border-rose-200"
            )}>
              {activeCoverage.coverageScore}/100
            </span>
          )}
        </div>
        <div className="p-4 space-y-3">
          <div className="text-[13px] text-text-secondary leading-relaxed">
            {activeCoverage?.summary || t('result.activeAnalysisFallback')}
          </div>
          
          {/* Active stats */}
          <div className="flex items-center gap-4">
            <div className="flex-1 space-y-1">
              <div className="flex justify-between text-[11px] font-medium">
                <span className="text-text-secondary">{t('result.workingDoses')}</span>
                <span className="text-emerald-600">{activeCoverage?.workingRangeActives || 0}</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-emerald-500" 
                  style={{ width: `${(activeCoverage?.workingRangeActives || 0) / (activeCoverage?.recognizedActives || 1) * 100}%` }}
                />
              </div>
            </div>
            <div className="flex-1 space-y-1">
              <div className="flex justify-between text-[11px] font-medium">
                <span className="text-text-secondary">{t('result.weakTraceActives')}</span>
                <span className="text-amber-600">{activeCoverage?.weakSignals || 0}</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-amber-500" 
                  style={{ width: `${(activeCoverage?.weakSignals || 0) / (activeCoverage?.recognizedActives || 1) * 100}%` }}
                />
              </div>
            </div>
          </div>

          {proAnalysis.activeProfiles.length > 0 && (
            <div className="pt-2">
              <div className="text-[11px] text-text-tertiary uppercase font-bold tracking-wider mb-2">{t('result.keyActives')}</div>
              <div className="space-y-2">
                {proAnalysis.activeProfiles.slice(0, 2).map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2 p-2 rounded-xl bg-surface-secondary/50 border border-border-light">
                    <div className="w-6 h-6 rounded-lg bg-white flex items-center justify-center shrink-0 border border-border-light shadow-xs">
                      <CheckCircle2 size={12} className="text-emerald-500" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold text-text-primary leading-tight">{item.name}</div>
                      <div className="text-[11px] text-text-secondary mt-0.5 leading-tight">{item.effect} • {item.verdict}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Quality Assessment */}
      <div className={clsx("bg-surface border rounded-2xl overflow-hidden shadow-sm p-4", gc.border)}>
        <div className="flex items-center gap-3">
          <div className={clsx("w-12 h-12 rounded-xl flex items-center justify-center shrink-0", gc.bg)}>
            <span className={clsx("text-[24px] font-serif font-black", gc.color)}>{qualityGrade}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-bold text-text-primary">
                {lang === 'en' ? 'Quality Grade' : 'Оценка качества'}
              </span>
              {marketingCount > 0 && (
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 font-bold inline-flex items-center gap-0.5">
                  <Sparkles size={8} />
                  {marketingCount} {lang === 'en' ? 'mktg dose' : 'марк. доза'}
                </span>
              )}
            </div>
            <p className="text-[12px] text-text-secondary mt-0.5 leading-snug">
              {gc[lang]}
            </p>
          </div>
        </div>
      </div>

      {/* 4. Pros & Cons (Clear value proposition) */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck size={16} className="text-emerald-600" />
            <span className="text-[13px] font-bold text-emerald-800 uppercase tracking-tight">{t('result.pros')}</span>
          </div>
          <ul className="space-y-2">
            {displayPros.map((pro, i) => (
              <li key={i} className="text-[12px] text-emerald-900 leading-snug flex items-start gap-1.5">
                <span className="text-emerald-400 mt-0.5">•</span>
                {resolveKey(pro)}
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-rose-50/50 border border-rose-100 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <ShieldAlert size={16} className="text-rose-600" />
            <span className="text-[13px] font-bold text-rose-800 uppercase tracking-tight">{t('result.cons')}</span>
          </div>
          <ul className="space-y-2">
            {displayCons.map((con, i) => (
              <li key={i} className="text-[12px] text-rose-900 leading-snug flex items-start gap-1.5">
                <span className="text-rose-400 mt-0.5">•</span>
                {resolveKey(con)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
