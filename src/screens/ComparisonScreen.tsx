import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, ChevronLeft, Scale, Sparkles, XCircle } from 'lucide-react';
import { clsx } from 'clsx';
import { useNavigate, useLocation } from 'react-router';
import { getAnalysis } from '../services/analysisDb';
import { compareTwoProducts, type ComparisonResult } from '../services/comparisonService';
import type { AnalysisResult, CosmeticBagItem, ProductType, UserProfile } from '../types';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { getProductTypeLabel } from '../utils/translationUtils';
import {
  analyzeCatalogProduct,
  weakestCompleteness,
  type CatalogCompleteness,
} from '../services/match/catalogAnalysis';
import { evaluateAllergySafety } from '../services/allergenSafety';
import { getScoreStatus, SCORE_STATUS_TEXT_CLASS } from '../services/narrative/bands';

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

type Winner = 'A' | 'B' | 'Tie';
type Translate = (key: string, params?: Record<string, unknown>) => string;

function toBagItem(id: string, analysis: AnalysisResult): CosmeticBagItem {
  const productType = PRODUCT_TYPES.includes(analysis.productType as ProductType)
    ? (analysis.productType as ProductType)
    : 'other';

  return {
    id,
    name: analysis.productName?.trim() || analysis.productTypeRu,
    productType,
    ingredients: analysis.ingredients,
    addedAt: new Date().toISOString(),
    timeOfDay: 'both',
  };
}

interface CatalogSide {
  item: CosmeticBagItem;
  analysis: AnalysisResult;
  completeness: CatalogCompleteness;
}

interface CatalogPair {
  a: CatalogSide | null;
  b: CatalogSide | null;
  completeness: CatalogCompleteness;
}

async function analyseCatalogPair(
  idA: string | null,
  idB: string | null,
  profile: UserProfile,
): Promise<CatalogPair> {
  const one = async (id: string | null): Promise<CatalogSide | null> => {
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
    a,
    b,
    completeness: weakestCompleteness(a?.completeness ?? 'verified', b?.completeness ?? 'verified'),
  };
}

function scoreWinner(a: number | null | undefined, b: number | null | undefined): Winner {
  if (a === null || b === null || a === undefined || b === undefined) return 'Tie';
  return a > b ? 'A' : b > a ? 'B' : 'Tie';
}

function metricLabel(label: string, t: Translate): string {
  return label === 'Нет данных' || label === 'No data' ? t('comparison.noData') : label;
}

function MetricRow({
  label,
  valueA,
  valueB,
  winner = 'Tie',
}: {
  label: string;
  valueA: string;
  valueB: string;
  winner?: Winner;
}) {
  return (
    <div className="p-4" data-testid="comparison-metric">
      <p className="text-text-tertiary mb-3 text-center text-[10px] font-bold tracking-wide uppercase">
        {label}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {(['A', 'B'] as const).map((side) => (
          <div
            key={side}
            className={clsx(
              'min-w-0 rounded-xl px-3 py-2 text-center text-[12px] leading-relaxed break-words',
              winner === side
                ? 'bg-primary/10 text-primary font-semibold'
                : 'bg-surface-secondary/60 text-text-secondary',
            )}
            data-testid={`comparison-metric-${side.toLowerCase()}`}
          >
            <span className="text-text-tertiary mr-1 text-[9px] font-bold">{side}</span>
            {side === 'A' ? valueA : valueB}
          </div>
        ))}
      </div>
    </div>
  );
}

function IngredientList({ analysis, testId }: { analysis: AnalysisResult; testId: string }) {
  return (
    <ul className="space-y-1.5" data-testid={testId}>
      {analysis.ingredients.map((ingredient, index) => (
        <li
          key={`${ingredient.name}-${ingredient.position}-${index}`}
          className="text-text-secondary text-[12px] leading-relaxed"
        >
          {ingredient.name}
        </li>
      ))}
      {analysis.ingredients.length === 0 && <li className="text-text-tertiary text-[12px]">—</li>}
    </ul>
  );
}

export function ComparisonScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const profile = useAppStore((s) => s.profile);
  const lang = profile.language === 'en' ? ('en' as const) : ('ru' as const);
  const { t } = useTranslation(lang);

  const params = new URLSearchParams(location.search);
  const idA = params.get('a');
  const idB = params.get('b');
  const source = params.get('src');

  const [productA, setProductA] = useState<AnalysisResult | null>(null);
  const [productB, setProductB] = useState<AnalysisResult | null>(null);
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [catalogCompleteness, setCatalogCompleteness] = useState<CatalogCompleteness>('verified');
  const [sideCompleteness, setSideCompleteness] = useState<{
    a: CatalogCompleteness;
    b: CatalogCompleteness;
  }>({ a: 'verified', b: 'verified' });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let resultsA: AnalysisResult | null = null;
      let resultsB: AnalysisResult | null = null;
      let itemA: CosmeticBagItem | null = null;
      let itemB: CosmeticBagItem | null = null;
      try {
        const navState = location.state as {
          analysisA?: AnalysisResult;
          analysisB?: AnalysisResult;
        } | null;
        if (navState?.analysisA && navState?.analysisB) {
          resultsA = navState.analysisA;
          resultsB = navState.analysisB;
          itemA = toBagItem(resultsA.id || 'a', resultsA);
          itemB = toBagItem(resultsB.id || 'b', resultsB);
        } else if (source === 'match') {
          const pair = await analyseCatalogPair(idA, idB, profile);
          itemA = pair.a?.item ?? null;
          itemB = pair.b?.item ?? null;
          resultsA = pair.a?.analysis ?? null;
          resultsB = pair.b?.analysis ?? null;
          if (!cancelled) {
            setCatalogCompleteness(pair.completeness);
            setSideCompleteness({
              a: pair.a?.completeness ?? 'unknown',
              b: pair.b?.completeness ?? 'unknown',
            });
          }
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
          setComparison(
            compareTwoProducts(itemA, resultsA, itemB, resultsB, profile.skinType, lang),
          );
        } else {
          setComparison(null);
        }
      } catch {
        if (cancelled) return;
        setProductA(null);
        setProductB(null);
        setComparison(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
    // Catalog analysis is intentionally re-run for a new pair, skin type, or language switch.
  }, [idA, idB, source, profile.skinType, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="bg-background flex flex-1 flex-col items-center justify-center p-6">
        <div className="text-primary animate-pulse">{t('comparison.loading')}</div>
      </div>
    );
  }

  if (!productA || !productB || !comparison) {
    return (
      <div className="bg-background flex flex-1 flex-col items-center justify-center p-6">
        <p className="text-text-secondary mb-4">{t('comparison.selectTwo')}</p>
        <button
          onClick={() => navigate(-1)}
          className="bg-primary text-text-on-primary rounded-lg px-4 py-2"
        >
          {t('comparison.back')}
        </button>
      </div>
    );
  }

  const nameA =
    productA.productName?.trim() ||
    (lang === 'en' ? getProductTypeLabel(t, productA.productType) : productA.productTypeRu);
  const nameB =
    productB.productName?.trim() ||
    (lang === 'en' ? getProductTypeLabel(t, productB.productType) : productB.productTypeRu);
  const tradeoffs = comparison.goalVerdicts.filter((item) => item.winner !== 'Tie').slice(0, 2);
  const hasPersonalRestrictions = profile.pregnancy || (profile.allergies?.length ?? 0) > 0;

  const decisionTitle =
    comparison.outcome === 'insufficient_evidence'
      ? t('comparison.decisionInsufficient')
      : comparison.outcome === 'different_purposes'
        ? t('comparison.decisionDifferent')
        : comparison.outcome === 'practically_equivalent'
          ? t('comparison.decisionEquivalent')
          : comparison.recommendation.winner === 'A'
            ? t('comparison.decisionWinner', { name: nameA })
            : comparison.recommendation.winner === 'B'
              ? t('comparison.decisionWinner', { name: nameB })
              : t('comparison.decisionTie');

  const completeness = source === 'match' ? sideCompleteness : { a: 'verified', b: 'verified' };
  const confidenceScores = [productA.analysisConfidence?.score, productB.analysisConfidence?.score];
  const hasIncompleteData =
    completeness.a !== 'verified' ||
    completeness.b !== 'verified' ||
    confidenceScores.some((score) => score !== undefined && score < 60);
  const hasMissingMetrics =
    comparison.sideBySide.activeSupport.a.score === null ||
    comparison.sideBySide.activeSupport.b.score === null ||
    confidenceScores.some((score) => score === undefined || score < 85);
  const confidenceLevel =
    comparison.outcome === 'insufficient_evidence' || hasIncompleteData
      ? 'low'
      : hasMissingMetrics
        ? 'medium'
        : 'high';

  const dataValue = (analysis: AnalysisResult, side: 'a' | 'b') => {
    if (completeness[side] === 'partial') return t('comparison.dataPartial');
    if (completeness[side] === 'unknown') return t('comparison.dataUnknown');
    const score = analysis.analysisConfidence?.score;
    return score === undefined ? t('comparison.noData') : `${Math.round(score)}%`;
  };

  const dataScore = (analysis: AnalysisResult, side: 'a' | 'b') =>
    completeness[side] === 'verified' ? (analysis.analysisConfidence?.score ?? null) : null;

  const restrictionValue = (analysis: AnalysisResult, side: 'a' | 'b') => {
    const parts: string[] = [];
    if ((profile.allergies?.length ?? 0) > 0) {
      const safety = evaluateAllergySafety(
        analysis.ingredients.map((ingredient) => ingredient.name),
        profile.allergies,
        completeness[side] === 'verified',
      );
      if (safety.status === 'match') {
        parts.push(t('comparison.allergyFound', { ingredient: safety.match.ingredient }));
      } else if (safety.status === 'unknown') {
        parts.push(t('comparison.allergyUnknown'));
      } else {
        parts.push(t('comparison.allergyNoneFound'));
      }
    }
    if (profile.pregnancy) {
      if (analysis.pregnancySafety === 'unsafe') {
        parts.push(t('comparison.pregnancyAvoid'));
      } else if (analysis.pregnancySafety === 'safe') {
        parts.push(t('comparison.pregnancyNoKnownIssues'));
      } else {
        parts.push(t('comparison.pregnancyUnknown'));
      }
    }
    return parts.join(' · ');
  };

  return (
    <div className="bg-background pb-safe-24 flex flex-1 flex-col overflow-y-auto">
      <div className="bg-background/95 border-border-main/50 pt-safe-2 sticky top-0 z-20 flex min-h-14 shrink-0 items-center border-b px-2 pb-2 backdrop-blur-sm">
        <button
          onClick={() => navigate(-1)}
          className="absolute left-2 flex h-11 w-11 items-center justify-center active:opacity-50"
          aria-label={t('comparison.back')}
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <h1 className="text-text-primary flex-1 text-center font-sans text-[16px] font-semibold">
          {t('comparison.title')}
        </h1>
      </div>

      <div className="space-y-4 p-4">
        <section
          className="bg-primary/5 border-primary/15 rounded-3xl border p-5"
          data-testid="comparison-decision"
        >
          <div className="flex items-start gap-3">
            <div className="bg-primary/10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
              <Scale size={20} className="text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-text-tertiary text-[10px] font-bold tracking-wide uppercase">
                {t(`comparison.outcome.${comparison.outcome}`)}
              </p>
              <h2
                className="text-text-primary mt-1 font-serif text-[22px] leading-tight font-bold"
                data-testid="comparison-decision-title"
              >
                {decisionTitle}
              </h2>
            </div>
          </div>
          <p className="text-text-primary mt-4 text-[13px] leading-relaxed">
            {comparison.recommendation.reason}
          </p>

          {tradeoffs.length > 0 && (
            <div className="mt-4 space-y-2">
              {tradeoffs.map((verdict) => (
                <div
                  key={verdict.goal}
                  className="bg-surface/70 rounded-xl px-3 py-2"
                  data-testid="comparison-tradeoff"
                >
                  <p className="text-text-primary text-[12px] font-semibold">
                    {lang === 'ru' ? verdict.labelRu : verdict.labelEn}:{' '}
                    {verdict.winner === 'A' ? nameA : nameB}
                  </p>
                  <p className="text-text-secondary mt-0.5 text-[11px] leading-relaxed">
                    {lang === 'ru' ? verdict.verdictRu : verdict.verdictEn}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="border-primary/10 mt-4 border-t pt-3">
            <p className="text-text-primary text-[12px] font-semibold">
              {t('comparison.confidence', {
                level: t(`comparison.confidenceLevel.${confidenceLevel}`),
              })}
            </p>
            <p className="text-text-secondary mt-1 text-[11px] leading-relaxed">
              {t(`comparison.confidenceReason.${confidenceLevel}`)}
            </p>
          </div>
        </section>

        <div className="grid grid-cols-2 gap-3">
          {(
            [
              {
                side: 'A',
                name: nameA,
                analysis: productA,
                winner: comparison.recommendation.winner === 'A',
              },
              {
                side: 'B',
                name: nameB,
                analysis: productB,
                winner: comparison.recommendation.winner === 'B',
              },
            ] as const
          ).map(({ side, name, analysis, winner }) => (
            <div
              key={side}
              className={clsx(
                'bg-surface rounded-2xl border p-4 text-center',
                winner ? 'border-primary' : 'border-border-main',
              )}
            >
              <p className="text-text-tertiary text-[10px] font-bold">{side}</p>
              <p className="text-text-primary mt-1 line-clamp-2 min-h-8 text-[12px] font-semibold">
                {name}
              </p>
              <p
                className={clsx(
                  'mt-2 font-serif text-[22px] font-bold',
                  analysis.scoreWithheld
                    ? 'text-text-tertiary'
                    : SCORE_STATUS_TEXT_CLASS[getScoreStatus(analysis.overallScore)],
                )}
              >
                {analysis.scoreWithheld ? '—' : analysis.overallScore}
                {!analysis.scoreWithheld && (
                  <span className="text-text-tertiary font-sans text-[11px] font-normal">/10</span>
                )}
              </p>
            </div>
          ))}
        </div>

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

        <section>
          <h2 className="text-text-primary mb-3 px-1 text-[15px] font-bold">
            {t('comparison.keyCriteria')}
          </h2>
          <div className="bg-surface border-border-main divide-border-light divide-y rounded-2xl border">
            <MetricRow
              label={t('comparison.overallRating')}
              valueA={
                comparison.sideBySide.overallScore.a === null
                  ? '—'
                  : `${comparison.sideBySide.overallScore.a}/10`
              }
              valueB={
                comparison.sideBySide.overallScore.b === null
                  ? '—'
                  : `${comparison.sideBySide.overallScore.b}/10`
              }
              winner={comparison.sideBySide.overallScore.winner}
            />
            {comparison.skinOnlyMetricsRelevant && (
              <MetricRow
                label={t('comparison.skinTypeFit')}
                valueA={metricLabel(comparison.sideBySide.skinTypeFit.a.label, t)}
                valueB={metricLabel(comparison.sideBySide.skinTypeFit.b.label, t)}
                winner={comparison.sideBySide.skinTypeFit.winner}
              />
            )}
            {hasPersonalRestrictions && (
              <MetricRow
                label={t('comparison.personalRestrictions')}
                valueA={restrictionValue(productA, 'a')}
                valueB={restrictionValue(productB, 'b')}
              />
            )}
            {comparison.skinOnlyMetricsRelevant && (
              <MetricRow
                label={t('comparison.comedogenic')}
                valueA={metricLabel(comparison.sideBySide.comedogenic.a.label, t)}
                valueB={metricLabel(comparison.sideBySide.comedogenic.b.label, t)}
                winner={comparison.sideBySide.comedogenic.winner}
              />
            )}
            {!comparison.skinOnlyMetricsRelevant && (
              <MetricRow
                label={t('comparison.formulaSafety')}
                valueA={
                  comparison.sideBySide.safety.a.score === null
                    ? t('comparison.noData')
                    : `${comparison.sideBySide.safety.a.score}/100`
                }
                valueB={
                  comparison.sideBySide.safety.b.score === null
                    ? t('comparison.noData')
                    : `${comparison.sideBySide.safety.b.score}/100`
                }
                winner={comparison.sideBySide.safety.winner}
              />
            )}
            <MetricRow
              label={t('comparison.activeSupport')}
              valueA={metricLabel(comparison.sideBySide.activeSupport.a.label, t)}
              valueB={metricLabel(comparison.sideBySide.activeSupport.b.label, t)}
              winner={comparison.sideBySide.activeSupport.winner}
            />
            <MetricRow
              label={t('comparison.dataQuality')}
              valueA={dataValue(productA, 'a')}
              valueB={dataValue(productB, 'b')}
              winner={scoreWinner(dataScore(productA, 'a'), dataScore(productB, 'b'))}
            />
          </div>
        </section>

        {comparison.goalVerdicts.length > 0 && (
          <details
            className="bg-surface border-border-main rounded-2xl border"
            data-testid="comparison-goals-details"
          >
            <summary className="text-text-primary cursor-pointer p-4 text-[13px] font-semibold">
              {t('comparison.detailsGoals')}
            </summary>
            <div className="border-border-light divide-border-light divide-y border-t">
              {comparison.goalVerdicts.map((verdict) => (
                <div key={verdict.goal} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-text-primary text-[12px] font-semibold">
                      {lang === 'ru' ? verdict.labelRu : verdict.labelEn}
                    </p>
                    <span className="text-text-secondary shrink-0 text-[11px] font-medium">
                      {verdict.winner === 'Tie'
                        ? t('comparison.tieLabel')
                        : `${verdict.winner} · ${verdict.winner === 'A' ? nameA : nameB}`}
                    </span>
                  </div>
                  <p className="text-text-secondary mt-1 text-[11px] leading-relaxed">
                    {lang === 'ru' ? verdict.verdictRu : verdict.verdictEn}
                  </p>
                </div>
              ))}
            </div>
          </details>
        )}

        <details
          className="bg-surface border-border-main rounded-2xl border"
          data-testid="comparison-formula-details"
        >
          <summary className="text-text-primary cursor-pointer p-4 text-[13px] font-semibold">
            {t('comparison.detailsFormula')}
          </summary>
          <div className="border-border-light space-y-4 border-t p-4">
            <div>
              <p className="text-text-primary text-[12px] font-semibold">
                {t('comparison.formulaOverlap', {
                  pct: Math.round(comparison.formulaMatch.overlapRatio * 100),
                })}
              </p>
              {comparison.formulaMatch.likelySameFormula && (
                <p className="text-text-secondary mt-1 text-[11px] leading-relaxed">
                  {t('comparison.likelySameFormula')}
                </p>
              )}
            </div>

            <div className="bg-surface-secondary/60 rounded-xl p-3">
              <p className="text-text-primary text-[12px] font-semibold">
                {t('comparison.activeSupport')}
              </p>
              <p className="text-text-secondary mt-1 text-[11px] leading-relaxed">
                {comparison.activeEffectiveness.reason}
              </p>
            </div>

            {comparison.duplicateActives.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <XCircle size={16} className="text-rose-600" />
                  <p className="text-text-primary text-[12px] font-semibold">
                    {t('comparison.duplicateActives')}
                  </p>
                </div>
                {comparison.duplicateActives.map((item, index) => (
                  <p key={index} className="text-text-secondary mb-1 text-[11px] leading-relaxed">
                    <span className="text-text-primary font-medium">{item.labelRu}:</span>{' '}
                    {item.adviceRu}
                  </p>
                ))}
              </div>
            )}

            {comparison.layeringConflicts.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <AlertTriangle size={16} className="text-amber-600" />
                  <p className="text-text-primary text-[12px] font-semibold">
                    {t('comparison.dangerousCombos')}
                  </p>
                </div>
                {comparison.layeringConflicts.map((item, index) => (
                  <p key={index} className="text-text-secondary mb-1 text-[11px] leading-relaxed">
                    <span className="text-text-primary font-medium">{item.reason}:</span>{' '}
                    {item.recommendation}
                  </p>
                ))}
              </div>
            )}

            {comparison.layeringSynergies.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <Sparkles size={16} className="text-emerald-600" />
                  <p className="text-text-primary text-[12px] font-semibold">
                    {t('comparison.goodSynergy')}
                  </p>
                </div>
                {comparison.layeringSynergies.map((item, index) => (
                  <p key={index} className="text-text-secondary mb-1 text-[11px] leading-relaxed">
                    <span className="text-text-primary font-medium">{item.benefit}:</span>{' '}
                    {item.mechanism}
                  </p>
                ))}
              </div>
            )}

            {comparison.duplicateActives.length === 0 &&
              comparison.layeringConflicts.length === 0 && (
                <div className="flex items-start gap-2">
                  <Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />
                  <p className="text-text-secondary text-[11px] leading-relaxed">
                    {t('comparison.noKnownLayeringIssues')}
                  </p>
                </div>
              )}
          </div>
        </details>

        <details
          className="bg-surface border-border-main rounded-2xl border"
          data-testid="comparison-inci-details"
        >
          <summary className="text-text-primary cursor-pointer p-4 text-[13px] font-semibold">
            {t('comparison.detailsInci')}
          </summary>
          <div className="border-border-light grid gap-4 border-t p-4 sm:grid-cols-2">
            <div>
              <p className="text-text-primary mb-2 text-[12px] font-semibold">A · {nameA}</p>
              <IngredientList analysis={productA} testId="comparison-inci-a" />
            </div>
            <div>
              <p className="text-text-primary mb-2 text-[12px] font-semibold">B · {nameB}</p>
              <IngredientList analysis={productB} testId="comparison-inci-b" />
            </div>
          </div>
        </details>

        <button
          onClick={() => navigate(-1)}
          className="bg-surface-secondary text-text-secondary border-border-main w-full rounded-2xl border py-3.5 text-[13px] font-medium"
        >
          {t('comparison.back')}
        </button>
      </div>
    </div>
  );
}
