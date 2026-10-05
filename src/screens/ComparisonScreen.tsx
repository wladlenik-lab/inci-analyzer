import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Scale,
  Sparkles,
  Check,
  AlertTriangle,
  Zap,
  XCircle,
  Trophy,
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router';
import { getAnalysis } from '../services/analysisDb';
import { ComparisonResult, GoalVerdict, compareTwoProducts } from '../services/comparisonService';
import type { AnalysisResult, CosmeticBagItem, ProductType, UserProfile } from '../types';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import {
  analyzeCatalogProduct,
  weakestCompleteness,
  type CatalogCompleteness,
} from '../services/match/catalogAnalysis';

const PRODUCT_TYPES: readonly ProductType[] = [
  'cleanser',
  'toner',
  'serum',
  'cream',
  'mask',
  'spf',
  'eye_cream',
  'essence',
  'ampoule',
  'shampoo',
  'conditioner',
  'hair_mask',
  'hair_oil',
  'hair_serum',
  'leave_in',
  'scalp_care',
  'hair_spf',
  'styling',
  'scalp_scrub',
  'other',
];

function toBagItem(id: string, analysis: AnalysisResult): CosmeticBagItem {
  const productType = PRODUCT_TYPES.includes(analysis.productType as ProductType)
    ? (analysis.productType as ProductType)
    : 'other';

  return {
    id,
    name: analysis.productTypeRu,
    productType,
    ingredients: analysis.ingredients,
    addedAt: new Date().toISOString(),
    timeOfDay: 'both',
  };
}

interface CatalogPair {
  a: { item: CosmeticBagItem; analysis: AnalysisResult } | null;
  b: { item: CosmeticBagItem; analysis: AnalysisResult } | null;
  /** Самый слабый из двух составов: «partial» или «unknown» — оба надо назвать. */
  completeness: CatalogCompleteness;
}

async function analyseCatalogPair(
  idA: string | null,
  idB: string | null,
  profile: UserProfile,
): Promise<CatalogPair> {
  // Общий построитель с одиночным разбором (/result?src=match): сравнение и
  // «полный анализ» одного средства считаются одними и теми же данными.
  const one = async (id: string | null) => {
    if (!id) return null;
    const built = await analyzeCatalogProduct(id, profile);
    if (!built) return null;
    return {
      item: toBagItem(id, built.analysis),
      analysis: built.analysis,
      completeness: built.completeness,
    };
  };
  const [a, b] = await Promise.all([one(idA), one(idB)]);
  return {
    a: a ? { item: a.item, analysis: a.analysis } : null,
    b: b ? { item: b.item, analysis: b.analysis } : null,
    completeness: weakestCompleteness(a?.completeness ?? 'verified', b?.completeness ?? 'verified'),
  };
}

function GoalVerdictCard({
  verdict,
  nameA,
  nameB,
  lang,
}: {
  verdict: GoalVerdict;
  nameA: string;
  nameB: string;
  lang: 'ru' | 'en';
}) {
  const isRu = lang === 'ru';
  const { t } = useTranslation(lang);
  const winnerName = verdict.winner === 'A' ? nameA : verdict.winner === 'B' ? nameB : null;
  const label = isRu ? verdict.labelRu : verdict.labelEn;
  const verdictText = isRu ? verdict.verdictRu : verdict.verdictEn;

  const winnerColor =
    verdict.winner === 'A'
      ? 'border-l-blue-500'
      : verdict.winner === 'B'
        ? 'border-l-purple-500'
        : 'border-l-gray-400';

  const badgeColor =
    verdict.winner === 'A'
      ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200'
      : verdict.winner === 'B'
        ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200'
        : 'bg-surface-secondary text-text-secondary';

  const bgColor =
    verdict.winner === 'A'
      ? 'bg-blue-50 dark:bg-blue-950/20'
      : verdict.winner === 'B'
        ? 'bg-purple-50 dark:bg-purple-950/20'
        : 'bg-surface';

  const strengthDots = (strength: number, side: 'A' | 'B') => {
    const isActive = verdict.winner === side ? true : false;
    return (
      <div className="flex gap-0.5">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-2 w-2 rounded-full ${
              i <= strength
                ? isActive
                  ? side === 'A'
                    ? 'bg-blue-500'
                    : 'bg-purple-500'
                  : 'bg-gray-400'
                : 'bg-gray-200 dark:bg-gray-700'
            }`}
          />
        ))}
      </div>
    );
  };

  return (
    <div
      className={`${bgColor} border-border-main rounded-xl border border-l-4 p-3 ${winnerColor} transition-all hover:shadow-sm`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <span className="text-text-primary text-[12px] leading-tight font-semibold">{label}</span>
        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${badgeColor}`}>
          {verdict.winner === 'Tie'
            ? t('comparison.tieLabel')
            : `${verdict.winner === 'A' ? nameA : nameB}`}
        </span>
      </div>

      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <span className="text-text-secondary text-[9px] font-medium">A</span>
          {strengthDots(verdict.strengthA, 'A')}
        </div>
        <div className="flex items-center gap-1">
          {strengthDots(verdict.strengthB, 'B')}
          <span className="text-text-secondary text-[9px] font-medium">B</span>
        </div>
      </div>

      <p className="text-text-secondary line-clamp-3 text-[12px] leading-relaxed">{verdictText}</p>

      {verdict.winner !== 'Tie' && winnerName && (
        <div className="mt-2 flex items-center gap-1">
          <Trophy
            size={10}
            className={verdict.winner === 'A' ? 'text-blue-500' : 'text-purple-500'}
          />
          <span className="text-text-secondary text-[10px] font-medium">
            {`${t('comparison.betterPrefix')}: ${winnerName}`}
          </span>
        </div>
      )}
    </div>
  );
}

export function ComparisonScreen() {
  const navigate = useNavigate();
  const location = useLocation();

  const profile = useAppStore((s) => s.profile);
  const storeLanguage = useAppStore(
    (s) => (s as { profile?: { language?: 'ru' | 'en' } } | undefined)?.profile?.language,
  );
  const lang = storeLanguage === 'en' ? ('en' as const) : ('ru' as const);
  const { t } = useTranslation(lang);
  // Локаль даты — как в истории: без явной локали браузер отдаёт en-US.
  const dateLocale = lang === 'ru' ? 'ru-RU' : 'en-US';
  const formatDate = (iso?: string) =>
    iso
      ? new Date(iso).toLocaleDateString(dateLocale, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : '';

  // Get product IDs from query params
  const params = new URLSearchParams(location.search);
  const idA = params.get('a');
  const idB = params.get('b');
  /** src=match — сравниваем два средства из каталога «Мэтча», а не из Истории. */
  const source = params.get('src');

  const [productA, setProductA] = useState<AnalysisResult | null>(null);
  const [productB, setProductB] = useState<AnalysisResult | null>(null);
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [catalogCompleteness, setCatalogCompleteness] = useState<CatalogCompleteness>('verified');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let resultsA: AnalysisResult | null = null;
      let resultsB: AnalysisResult | null = null;
      let itemA: CosmeticBagItem | null = null;
      let itemB: CosmeticBagItem | null = null;
      if (source === 'match') {
        const pair = await analyseCatalogPair(idA, idB, profile);
        itemA = pair.a?.item ?? null;
        itemB = pair.b?.item ?? null;
        resultsA = pair.a?.analysis ?? null;
        resultsB = pair.b?.analysis ?? null;
        setCatalogCompleteness(pair.completeness);
      } else {
        resultsA = idA ? await getAnalysis(idA) : null;
        resultsB = idB ? await getAnalysis(idB) : null;
        itemA = resultsA && idA ? toBagItem(idA, resultsA) : null;
        itemB = resultsB && idB ? toBagItem(idB, resultsB) : null;
      }
      if (cancelled) return;
      setProductA(resultsA);
      setProductB(resultsB);
      if (resultsA && resultsB && itemA && itemB) {
        setComparison(compareTwoProducts(itemA, resultsA, itemB, resultsB));
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
    // profile не в зависимостях: он меняется на каждое сохранение, а пересчитывать
    // сравнение ради этого не нужно — профиль нужен только локальному анализатору.
  }, [idA, idB, source]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="bg-background flex flex-1 flex-col items-center justify-center p-6">
        <div className="text-primary animate-pulse">{t('comparison.loading')}</div>
      </div>
    );
  }

  if (!productA || !productB) {
    return (
      <div className="bg-background flex flex-1 flex-col items-center justify-center p-6">
        <p className="text-text-secondary mb-4">{t('comparison.selectTwo')}</p>
        <button onClick={() => navigate(-1)} className="bg-primary rounded-lg px-4 py-2 text-white">
          {t('comparison.back')}
        </button>
      </div>
    );
  }

  const nameA = productA.productTypeRu;
  const nameB = productB.productTypeRu;

  return (
    <div className="bg-background flex flex-1 flex-col overflow-y-auto pb-24">
      <div className="bg-background/95 border-border-main/50 sticky top-0 z-20 flex h-14 shrink-0 items-center border-b px-2 pt-4 backdrop-blur-sm">
        <button
          onClick={() => navigate(-1)}
          className="absolute left-2 flex h-11 w-11 items-center justify-center active:opacity-50"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="text-text-primary font-sans text-[16px] font-semibold">
            {t('comparison.title')}
          </h1>
        </div>
      </div>

      <div className="space-y-6 p-4">
        {source === 'match' && (
          <p
            className="bg-surface-secondary text-text-secondary rounded-xl px-3 py-2 text-[12px] leading-snug"
            data-testid="comparison-catalog-note"
          >
            {t('comparison.catalogNote')}
            {catalogCompleteness === 'partial' ? ` ${t('comparison.catalogPartialNote')}` : ''}
            {catalogCompleteness === 'unknown' ? ` ${t('comparison.catalogUnknownNote')}` : ''}
          </p>
        )}
        {/* Side-by-Side Header */}
        <div className="flex gap-4">
          <div
            className={`bg-surface flex flex-1 flex-col items-center rounded-2xl border-2 p-4 text-center transition-all ${comparison?.recommendation.winner === 'A' ? 'border-blue-500 shadow-sm shadow-blue-500/10' : 'border-border-main'}`}
          >
            <div
              className={`mb-2 flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-white ${productA.overallScore >= 7 ? 'bg-green-500' : productA.overallScore >= 4 ? 'bg-amber-500' : 'bg-red-500'}`}
            >
              {productA.overallScore}
            </div>
            <p className="text-text-primary line-clamp-2 text-[12px] font-semibold">{nameA}</p>
            <p className="text-text-tertiary mt-1 text-[10px]">{formatDate(productA.date)}</p>
            {comparison?.recommendation.winner === 'A' && (
              <span className="mt-2 rounded-full bg-blue-500/10 px-2 py-0.5 text-[9px] font-bold text-blue-700 dark:text-blue-300">
                <Trophy size={8} className="mr-0.5 inline" />
                {t('comparison.winner')}
              </span>
            )}
          </div>

          <div className="flex items-center justify-center">
            <Scale size={24} className="text-text-tertiary" />
          </div>

          <div
            className={`bg-surface flex flex-1 flex-col items-center rounded-2xl border-2 p-4 text-center transition-all ${comparison?.recommendation.winner === 'B' ? 'border-purple-500 shadow-sm shadow-purple-500/10' : 'border-border-main'}`}
          >
            <div
              className={`mb-2 flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-white ${productB.overallScore >= 7 ? 'bg-green-500' : productB.overallScore >= 4 ? 'bg-amber-500' : 'bg-red-500'}`}
            >
              {productB.overallScore}
            </div>
            <p className="text-text-primary line-clamp-2 text-[12px] font-semibold">{nameB}</p>
            <p className="text-text-tertiary mt-1 text-[10px]">{formatDate(productB.date)}</p>
            {comparison?.recommendation.winner === 'B' && (
              <span className="mt-2 rounded-full bg-purple-500/10 px-2 py-0.5 text-[9px] font-bold text-purple-700 dark:text-purple-300">
                <Trophy size={8} className="mr-0.5 inline" />
                {t('comparison.winner')}
              </span>
            )}
          </div>
        </div>

        {/* Comparison Sections */}
        {comparison && (
          <div className="space-y-4">
            {/* Честный исход сравнения + совпадение составов (не «идентичность формулы») */}
            <div
              data-testid="comparison-outcome"
              className="bg-surface-secondary border-border-main rounded-xl border p-3"
            >
              <p className="text-text-primary text-[12px] font-bold">
                {t(`comparison.outcome.${comparison.outcome}`)}
              </p>
              <p className="text-text-secondary mt-1 text-[11px] leading-relaxed">
                {t('comparison.formulaOverlap', {
                  pct: Math.round(comparison.formulaMatch.overlapRatio * 100),
                })}
              </p>
              {comparison.formulaMatch.likelySameFormula && (
                <p className="text-text-tertiary mt-0.5 text-[11px]">
                  {t('comparison.likelySameFormula')}
                </p>
              )}
            </div>

            {/* Goal Verdicts: "Кому что подойдёт" */}
            {comparison.goalVerdicts.length > 0 &&
              (() => {
                const ties = comparison.goalVerdicts.filter((v) => v.winner === 'Tie');
                const nonTies = comparison.goalVerdicts.filter((v) => v.winner !== 'Tie');
                const hasManyTies = ties.length >= 3;

                return (
                  <section>
                    <div className="mb-3 px-1">
                      <h3 className="text-text-primary text-[14px] font-bold">
                        {t('comparison.goalVerdictsTitle')}
                      </h3>
                      <p className="text-text-tertiary mt-0.5 text-[11px]">
                        {t('comparison.goalVerdictsSubtitle')}
                      </p>
                    </div>

                    {/* Summary strip */}
                    {comparison.summary && (
                      <div className="bg-primary/5 border-primary/10 mb-3 rounded-xl border p-3">
                        <p className="text-text-primary text-[12px] leading-relaxed font-medium">
                          {comparison.summary}
                        </p>
                      </div>
                    )}

                    {/* Non-tie verdicts first (winners) */}
                    {nonTies.length > 0 && (
                      <div className="mb-3 space-y-2">
                        {nonTies.map((verdict) => (
                          <GoalVerdictCard
                            key={verdict.goal}
                            verdict={verdict}
                            nameA={nameA}
                            nameB={nameB}
                            lang={lang}
                          />
                        ))}
                      </div>
                    )}

                    {/* Grouped ties */}
                    {hasManyTies && (
                      <div className="bg-surface-secondary/50 border-border-light mb-3 rounded-xl border p-3">
                        <div className="mb-2 flex items-center gap-2">
                          <Scale size={14} className="text-text-tertiary" />
                          <span className="text-text-secondary text-[12px] font-semibold">
                            {t('comparison.tieSummary', { count: ties.length })}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {ties.map((v) => (
                            <span
                              key={v.goal}
                              className="bg-surface text-text-tertiary rounded-lg px-2 py-1 text-[10px]"
                            >
                              {v.labelRu}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Show individual ties if not many */}
                    {!hasManyTies && ties.length > 0 && (
                      <div className="space-y-2">
                        {ties.map((verdict) => (
                          <GoalVerdictCard
                            key={verdict.goal}
                            verdict={verdict}
                            nameA={nameA}
                            nameB={nameB}
                            lang={lang}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                );
              })()}

            {/* Our Verdict */}
            <section>
              <h3 className="text-text-primary mb-3 px-1 text-[14px] font-bold">
                {t('comparison.verdictTitle')}
              </h3>
              <div className="bg-surface border-border-main rounded-2xl border p-4">
                <div className="mb-3 flex items-center gap-3">
                  {comparison.recommendation.winner === 'Tie' ? (
                    <div className="bg-surface-secondary flex h-10 w-10 items-center justify-center rounded-full">
                      <Scale size={20} className="text-text-secondary" />
                    </div>
                  ) : (
                    <div className="bg-primary/10 flex h-10 w-10 items-center justify-center rounded-full">
                      <Zap size={20} className="text-primary" />
                    </div>
                  )}
                  <div>
                    <p className="text-text-secondary text-[13px] font-medium">
                      {t('comparison.recommendation')}
                    </p>
                    <p className="text-text-primary text-[15px] font-bold">
                      {comparison.recommendation.winner === 'A'
                        ? nameA
                        : comparison.recommendation.winner === 'B'
                          ? nameB
                          : t('comparison.bothGood')}
                    </p>
                  </div>
                </div>

                <p className="text-text-primary mb-4 text-[13px] leading-relaxed font-medium">
                  {comparison.recommendation.reason}
                </p>

                <div className="bg-primary/5 border-primary/10 mb-4 rounded-xl border p-3">
                  <p className="text-text-tertiary mb-2 text-[11px] font-bold tracking-wide uppercase">
                    {t('comparison.activeSupport')}
                  </p>
                  <div className="flex items-center justify-between text-[13px]">
                    <div
                      className={`flex-1 text-center ${comparison.activeEffectiveness.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                    >
                      {comparison.sideBySide.activeSupport.a.label}
                    </div>
                    <div className="text-text-tertiary w-32 text-center text-[11px]">
                      {t('comparison.workingConcentrations')}
                    </div>
                    <div
                      className={`flex-1 text-center ${comparison.activeEffectiveness.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                    >
                      {comparison.sideBySide.activeSupport.b.label}
                    </div>
                  </div>
                  <p className="text-text-secondary mt-2 text-[12px] leading-relaxed">
                    {comparison.activeEffectiveness.reason}
                  </p>
                </div>

                <div className="flex gap-3">
                  <div className="bg-surface border-border-main flex-1 rounded-xl border p-3">
                    <div className="mb-2 flex items-center gap-2">
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/10">
                        <Check size={14} className="text-emerald-600" />
                      </div>
                      <p className="text-text-primary text-[11px] font-bold tracking-wide uppercase">
                        {t('comparison.pros')}{' '}
                        {comparison.recommendation.winner === 'A'
                          ? `(${t('comparison.winner')})`
                          : 'A'}
                      </p>
                    </div>
                    {comparison.recommendation.prosA.length > 0 ? (
                      <ul className="space-y-1">
                        {comparison.recommendation.prosA.map((pro, idx) => (
                          <li
                            key={idx}
                            className="text-text-primary flex items-start gap-1 text-[12px]"
                          >
                            <Check size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                            <span>{pro}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-text-tertiary text-[12px]">{t('comparison.noPros')}</p>
                    )}
                    {comparison.recommendation.consA &&
                      comparison.recommendation.consA.length > 0 && (
                        <div className="border-border-light mt-3 border-t pt-3">
                          <p className="mb-1 text-[10px] font-bold text-rose-600 uppercase">
                            {t('comparison.cons')}
                          </p>
                          <ul className="space-y-1">
                            {comparison.recommendation.consA.map((con, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-1 text-[11px] text-rose-600"
                              >
                                <span className="mt-0.5 shrink-0">-</span>
                                <span>{con}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>

                  <div className="bg-surface border-border-main flex-1 rounded-xl border p-3">
                    <div className="mb-2 flex items-center gap-2">
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/10">
                        <Check size={14} className="text-emerald-600" />
                      </div>
                      <p className="text-text-primary text-[11px] font-bold tracking-wide uppercase">
                        {t('comparison.pros')}{' '}
                        {comparison.recommendation.winner === 'B'
                          ? `(${t('comparison.winner')})`
                          : 'B'}
                      </p>
                    </div>
                    {comparison.recommendation.prosB.length > 0 ? (
                      <ul className="space-y-1">
                        {comparison.recommendation.prosB.map((pro, idx) => (
                          <li
                            key={idx}
                            className="text-text-primary flex items-start gap-1 text-[12px]"
                          >
                            <Check size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                            <span>{pro}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-text-tertiary text-[12px]">{t('comparison.noPros')}</p>
                    )}
                    {comparison.recommendation.consB &&
                      comparison.recommendation.consB.length > 0 && (
                        <div className="border-border-light mt-3 border-t pt-3">
                          <p className="mb-1 text-[10px] font-bold text-rose-600 uppercase">
                            {t('comparison.cons')}
                          </p>
                          <ul className="space-y-1">
                            {comparison.recommendation.consB.map((con, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-1 text-[11px] text-rose-600"
                              >
                                <span className="mt-0.5 shrink-0">-</span>
                                <span>{con}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                </div>
              </div>
            </section>

            {/* Layering Analysis */}
            <section>
              <h3 className="text-text-primary mb-3 px-1 text-[14px] font-bold">
                {t('comparison.layeringTitle')}
              </h3>

              {comparison.duplicateActives.length > 0 && (
                <div className="bg-surface border-border-main mb-3 rounded-2xl border border-l-4 border-l-rose-500 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <XCircle size={18} className="text-rose-600" />
                    <p className="text-text-primary text-[14px] font-semibold">
                      {t('comparison.duplicateActives')}
                    </p>
                  </div>
                  {comparison.duplicateActives.map((dup, idx) => (
                    <p key={idx} className="text-text-secondary mb-1 text-[12px] leading-relaxed">
                      <span className="text-text-primary font-bold">{dup.labelRu}:</span>{' '}
                      {dup.adviceRu}
                    </p>
                  ))}
                </div>
              )}

              {comparison.layeringConflicts.length > 0 && (
                <div className="bg-surface border-border-main mb-3 rounded-2xl border border-l-4 border-l-amber-500 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <AlertTriangle size={18} className="text-amber-600" />
                    <p className="text-text-primary text-[14px] font-semibold">
                      {t('comparison.dangerousCombos')}
                    </p>
                  </div>
                  {comparison.layeringConflicts.map((conf, idx) => (
                    <p key={idx} className="text-text-secondary mb-1 text-[12px] leading-relaxed">
                      <span className="text-text-primary font-bold">{conf.reason}:</span>{' '}
                      {conf.recommendation}
                    </p>
                  ))}
                </div>
              )}

              {comparison.layeringSynergies.length > 0 && (
                <div className="bg-surface border-border-main mb-3 rounded-2xl border border-l-4 border-l-emerald-500 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <Sparkles size={18} className="text-emerald-600" />
                    <p className="text-text-primary text-[14px] font-semibold">
                      {t('comparison.goodSynergy')}
                    </p>
                  </div>
                  {comparison.layeringSynergies.map((syn, idx) => (
                    <p key={idx} className="text-text-secondary mb-1 text-[12px] leading-relaxed">
                      <span className="text-text-primary font-bold">{syn.benefit}:</span>{' '}
                      {syn.mechanism}
                    </p>
                  ))}
                </div>
              )}

              {comparison.duplicateActives.length === 0 &&
                comparison.layeringConflicts.length === 0 && (
                  <div className="bg-surface border-border-main rounded-2xl border p-4">
                    <div className="flex items-center gap-2">
                      <Check size={18} className="text-green-500" />
                      <p className="text-text-primary text-[13px]">{t('comparison.safeToLayer')}</p>
                    </div>
                  </div>
                )}
            </section>

            {/* Direct Comparison */}
            <section>
              <h3 className="text-text-primary mb-3 px-1 text-[14px] font-bold">
                {t('comparison.directTitle')}
              </h3>
              <div className="bg-surface border-border-main divide-border-light divide-y rounded-2xl border">
                {/* Score */}
                <div className="flex items-center justify-between p-4">
                  <div
                    className={`flex-1 text-center text-[15px] font-black ${comparison.sideBySide.overallScore.winner === 'A' ? 'text-primary' : 'text-text-secondary'}`}
                  >
                    {comparison.sideBySide.overallScore.a}/10
                  </div>
                  <div className="flex w-28 flex-col items-center justify-center">
                    <Scale size={16} className="text-text-tertiary mb-1" />
                    <div className="text-text-tertiary text-center text-[10px] leading-tight font-bold tracking-wider uppercase">
                      {t('comparison.overallRating')}
                    </div>
                  </div>
                  <div
                    className={`flex-1 text-center text-[15px] font-black ${comparison.sideBySide.overallScore.winner === 'B' ? 'text-primary' : 'text-text-secondary'}`}
                  >
                    {comparison.sideBySide.overallScore.b}/10
                  </div>
                </div>

                <div className="flex items-center justify-between p-4">
                  <div
                    className={`flex-1 text-center text-[13px] ${comparison.sideBySide.activeSupport.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                  >
                    {comparison.sideBySide.activeSupport.a.label}
                  </div>
                  <div className="text-text-tertiary w-28 text-center text-[10px] leading-tight font-bold tracking-wider uppercase">
                    {t('comparison.actives')}
                  </div>
                  <div
                    className={`flex-1 text-center text-[13px] ${comparison.sideBySide.activeSupport.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                  >
                    {comparison.sideBySide.activeSupport.b.label}
                  </div>
                </div>

                {/* Comedogenic + Skin Type — кожные метрики: для пары средств
                    для волос они неправда (пора не орган волос, тип лица не
                    про длину), поэтому строки показываются только когда обе
                    стороны — уход за кожей. */}
                {comparison.skinOnlyMetricsRelevant && (
                  <>
                    <div className="flex items-center justify-between p-4">
                      <div
                        className={`flex-1 text-center text-[13px] ${comparison.sideBySide.comedogenic.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                      >
                        {comparison.sideBySide.comedogenic.a.label}
                      </div>
                      <div className="text-text-tertiary w-28 text-center text-[10px] leading-tight font-bold tracking-wider uppercase">
                        {t('comparison.poresClean')}
                      </div>
                      <div
                        className={`flex-1 text-center text-[13px] ${comparison.sideBySide.comedogenic.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                      >
                        {comparison.sideBySide.comedogenic.b.label}
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-4">
                      <div
                        className={`flex-1 text-center text-[13px] ${comparison.sideBySide.skinTypeFit.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                      >
                        {comparison.sideBySide.skinTypeFit.a.label}
                      </div>
                      <div className="text-text-tertiary w-28 text-center text-[10px] leading-tight font-bold tracking-wider uppercase">
                        {t('comparison.skinTypeFit')}
                      </div>
                      <div
                        className={`flex-1 text-center text-[13px] ${comparison.sideBySide.skinTypeFit.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                      >
                        {comparison.sideBySide.skinTypeFit.b.label}
                      </div>
                    </div>
                  </>
                )}

                {/* UV Protection (if available) */}
                {comparison.sideBySide.uvProtection && (
                  <div className="flex items-center justify-between p-4">
                    <div
                      className={`flex-1 text-center text-[13px] ${comparison.sideBySide.uvProtection.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                    >
                      {comparison.sideBySide.uvProtection.a.label}
                    </div>
                    <div className="text-text-tertiary w-28 text-center text-[10px] leading-tight font-bold tracking-wider uppercase">
                      {t('comparison.uvProtection')}
                    </div>
                    <div
                      className={`flex-1 text-center text-[13px] ${comparison.sideBySide.uvProtection.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}
                    >
                      {comparison.sideBySide.uvProtection.b.label}
                    </div>
                  </div>
                )}

                {/* Functional Comparison */}
                {comparison.functionalComparison && comparison.functionalComparison.length > 0 && (
                  <div className="border-border-light border-t">
                    <div className="px-4 pt-4 pb-2">
                      <h4 className="text-text-primary text-[13px] font-bold">
                        {t('comparison.functionalAction')}
                      </h4>
                    </div>
                    <div className="space-y-3 px-4 pb-4">
                      {comparison.functionalComparison.map((func, idx) => (
                        <div key={idx} className="flex items-center justify-between">
                          <div className="flex flex-1 flex-col items-center">
                            <div className="mb-1 flex gap-0.5">
                              {[1, 2, 3].map((i) => (
                                <div
                                  key={i}
                                  className={`h-1.5 w-3 rounded-sm ${i <= func.strengthA ? (func.winner === 'A' ? 'bg-primary' : 'bg-primary/50') : 'bg-border-main'}`}
                                />
                              ))}
                            </div>
                            {func.strengthA > 0 && (
                              <span className="text-text-secondary line-clamp-1 text-center text-[10px] leading-tight font-medium">
                                {func.contributorsA[0]}
                              </span>
                            )}
                          </div>

                          <div className="text-text-secondary w-28 text-center text-[12px] leading-tight font-medium">
                            {func.labelRu}
                          </div>

                          <div className="flex flex-1 flex-col items-center">
                            <div className="mb-1 flex gap-0.5">
                              {[1, 2, 3].map((i) => (
                                <div
                                  key={i}
                                  className={`h-1.5 w-3 rounded-sm ${i <= func.strengthB ? (func.winner === 'B' ? 'bg-primary' : 'bg-primary/50') : 'bg-border-main'}`}
                                />
                              ))}
                            </div>
                            {func.strengthB > 0 && (
                              <span className="text-text-secondary line-clamp-1 text-center text-[10px] leading-tight font-medium">
                                {func.contributorsB[0]}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {comparison.goalWinners.length > 0 && (
                  <div className="border-border-light border-t">
                    <div className="px-4 pt-4 pb-2">
                      <h4 className="text-text-primary text-[13px] font-bold">
                        {t('comparison.betterForTask')}
                      </h4>
                    </div>
                    <div className="space-y-2 px-4 pb-4">
                      {comparison.goalWinners.slice(0, 4).map((goal, idx) => (
                        <div
                          key={idx}
                          className="border-border-light bg-surface rounded-xl border p-3"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-text-primary text-[12px] font-medium">
                              {goal.labelRu}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] ${
                                goal.winner === 'A'
                                  ? 'bg-primary/10 text-primary'
                                  : goal.winner === 'B'
                                    ? 'bg-primary/10 text-primary'
                                    : 'bg-surface-secondary text-text-secondary'
                              }`}
                            >
                              {goal.winner === 'A'
                                ? t('comparison.winnerA')
                                : goal.winner === 'B'
                                  ? t('comparison.winnerB')
                                  : t('comparison.tieLabel')}
                            </span>
                          </div>
                          <p className="text-text-secondary mt-2 text-[11px] leading-relaxed">
                            {goal.reason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        <button
          onClick={() => navigate('/')}
          className="bg-surface-secondary text-text-secondary border-border-main mt-4 w-full rounded-2xl border py-4 text-[14px] font-medium"
        >
          {t('comparison.backToHome')}
        </button>
      </div>
    </div>
  );
}
