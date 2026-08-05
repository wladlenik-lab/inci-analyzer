import React, { useEffect, useState } from "react";
import { ChevronLeft, Scale, Sparkles, Check, AlertTriangle, Zap, XCircle, Trophy } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { getAnalysis } from "../services/analysisDb";
import { ComparisonResult, GoalVerdict, compareTwoProducts } from '../services/comparisonService';
import type { AnalysisResult, CosmeticBagItem, ProductType } from "../types";
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';

const PRODUCT_TYPES: readonly ProductType[] = [
  "cleanser", "toner", "serum", "cream", "mask", "spf", "eye_cream", "essence", "ampoule",
  "shampoo", "conditioner", "hair_mask", "hair_oil", "hair_serum", "leave_in", "scalp_care",
  "hair_spf", "styling", "scalp_scrub", "other",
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

function GoalVerdictCard({ verdict, nameA, nameB, lang }: {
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

  const winnerColor = verdict.winner === 'A'
    ? 'border-l-blue-500'
    : verdict.winner === 'B'
      ? 'border-l-purple-500'
      : 'border-l-gray-400';

  const badgeColor = verdict.winner === 'A'
    ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
    : verdict.winner === 'B'
      ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300'
      : 'bg-gray-500/10 text-gray-600 dark:text-gray-400';

  const strengthDots = (strength: number, side: 'A' | 'B') => {
    const isActive = verdict.winner === side ? true : false;
    return (
      <div className="flex gap-0.5">
        {[1, 2, 3].map(i => (
          <div
            key={i}
            className={`w-2 h-2 rounded-full ${
              i <= strength
                ? isActive
                  ? side === 'A' ? 'bg-blue-500' : 'bg-purple-500'
                  : 'bg-gray-400'
                : 'bg-gray-200 dark:bg-gray-700'
            }`}
          />
        ))}
      </div>
    );
  };

  return (
    <div className={`bg-surface rounded-xl border border-border-main p-3 border-l-4 ${winnerColor} transition-all hover:shadow-sm`}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <span className="text-[12px] font-semibold text-text-primary leading-tight">{label}</span>
        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${badgeColor}`}>
          {verdict.winner === 'Tie'
            ? t('comparison.tieLabel')
            : `${verdict.winner === 'A' ? nameA : nameB}`}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1">
          <span className="text-[9px] text-text-tertiary font-medium">A</span>
          {strengthDots(verdict.strengthA, 'A')}
        </div>
        <div className="flex items-center gap-1">
          {strengthDots(verdict.strengthB, 'B')}
          <span className="text-[9px] text-text-tertiary font-medium">B</span>
        </div>
      </div>

      <p className="text-[11px] text-text-secondary leading-relaxed line-clamp-3">{verdictText}</p>

      {verdict.winner !== 'Tie' && winnerName && (
        <div className="mt-2 flex items-center gap-1">
          <Trophy size={10} className={verdict.winner === 'A' ? 'text-blue-500' : 'text-purple-500'} />
          <span className="text-[10px] font-medium text-text-tertiary">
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

  const storeLanguage = useAppStore((s) =>
    (s as { profile?: { language?: 'ru' | 'en' } } | undefined)?.profile?.language,
  );
  const lang = storeLanguage === 'en' ? 'en' as const : 'ru' as const;
  const { t } = useTranslation(lang);

  // Get product IDs from query params
  const params = new URLSearchParams(location.search);
  const idA = params.get("a");
  const idB = params.get("b");

  const [productA, setProductA] = useState<AnalysisResult | null>(null);
  const [productB, setProductB] = useState<AnalysisResult | null>(null);
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const results = await Promise.all([
        idA ? getAnalysis(idA) : Promise.resolve(null),
        idB ? getAnalysis(idB) : Promise.resolve(null),
      ]);
      if (!cancelled) {
        setProductA(results[0]);
        setProductB(results[1]);
        
        if (results[0] && results[1]) {
          const mockItemA = toBagItem(idA!, results[0]);
          const mockItemB = toBagItem(idB!, results[1]);
          
          const result = compareTwoProducts(mockItemA, results[0], mockItemB, results[1]);
          setComparison(result);
        }
        setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [idA, idB]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 bg-background">
        <div className="animate-pulse text-primary">{t('comparison.loading')}</div>
      </div>
    );
  }

  if (!productA || !productB) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 bg-background">
        <p className="text-text-secondary mb-4">{t('comparison.selectTwo')}</p>
        <button onClick={() => navigate(-1)} className="px-4 py-2 bg-primary text-white rounded-lg">
          {t('comparison.back')}
        </button>
      </div>
    );
  }

  const nameA = productA.productTypeRu;
  const nameB = productB.productTypeRu;

  return (
    <div className="flex-1 flex flex-col bg-background overflow-y-auto pb-24">
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm pt-4 px-2 flex items-center h-14 border-b border-border-main/50 shrink-0">
        <button
          onClick={() => navigate(-1)}
          className="w-11 h-11 flex items-center justify-center active:opacity-50 absolute left-2"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="font-sans font-semibold text-[16px] text-text-primary">
            {t('comparison.title')}
          </h1>
        </div>
      </div>

      <div className="p-4 space-y-6">
        {/* Side-by-Side Header */}
        <div className="flex gap-4">
          <div className={`flex-1 p-4 rounded-2xl bg-surface border-2 flex flex-col items-center text-center transition-all ${comparison?.recommendation.winner === 'A' ? 'border-blue-500 shadow-sm shadow-blue-500/10' : 'border-border-main'}`}>
            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg mb-2 ${productA.overallScore >= 7 ? 'bg-green-500' : productA.overallScore >= 4 ? 'bg-amber-500' : 'bg-red-500'}`}>
              {productA.overallScore}
            </div>
            <p className="text-[12px] font-semibold text-text-primary line-clamp-2">{nameA}</p>
            <p className="text-[10px] text-text-tertiary mt-1">{new Date(productA.date).toLocaleDateString()}</p>
            {comparison?.recommendation.winner === 'A' && (
              <span className="mt-2 text-[9px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-300 font-bold">
                <Trophy size={8} className="inline mr-0.5" />{t('comparison.winner')}
              </span>
            )}
          </div>

          <div className="flex items-center justify-center">
            <Scale size={24} className="text-text-tertiary" />
          </div>

          <div className={`flex-1 p-4 rounded-2xl bg-surface border-2 flex flex-col items-center text-center transition-all ${comparison?.recommendation.winner === 'B' ? 'border-purple-500 shadow-sm shadow-purple-500/10' : 'border-border-main'}`}>
            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg mb-2 ${productB.overallScore >= 7 ? 'bg-green-500' : productB.overallScore >= 4 ? 'bg-amber-500' : 'bg-red-500'}`}>
              {productB.overallScore}
            </div>
            <p className="text-[12px] font-semibold text-text-primary line-clamp-2">{nameB}</p>
            <p className="text-[10px] text-text-tertiary mt-1">{new Date(productB.date).toLocaleDateString()}</p>
            {comparison?.recommendation.winner === 'B' && (
              <span className="mt-2 text-[9px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-700 dark:text-purple-300 font-bold">
                <Trophy size={8} className="inline mr-0.5" />{t('comparison.winner')}
              </span>
            )}
          </div>
        </div>

        {/* Comparison Sections */}
        {comparison && (
          <div className="space-y-4">

            {/* Goal Verdicts: "Кому что подойдёт" */}
            {comparison.goalVerdicts.length > 0 && (
              <section>
                <div className="mb-3 px-1">
                  <h3 className="text-[14px] font-bold text-text-primary">{t('comparison.goalVerdictsTitle')}</h3>
                  <p className="text-[11px] text-text-tertiary mt-0.5">{t('comparison.goalVerdictsSubtitle')}</p>
                </div>

                {/* Summary strip */}
                {comparison.summary && (
                  <div className="mb-3 p-3 bg-primary/5 rounded-xl border border-primary/10">
                    <p className="text-[12px] text-text-primary leading-relaxed font-medium">
                      {comparison.summary}
                    </p>
                  </div>
                )}

                {/* Goal cards grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {comparison.goalVerdicts.map((verdict) => (
                    <GoalVerdictCard
                      key={verdict.goal}
                      verdict={verdict}
                      nameA={nameA}
                      nameB={nameB}
                      lang={lang}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Our Verdict */}
            <section>
              <h3 className="text-[14px] font-bold text-text-primary mb-3 px-1">{t('comparison.verdictTitle')}</h3>
              <div className="bg-surface rounded-2xl border border-border-main p-4">
                <div className="flex items-center gap-3 mb-3">
                  {comparison.recommendation.winner === 'Tie' ? (
                    <div className="w-10 h-10 rounded-full bg-surface-secondary flex items-center justify-center">
                      <Scale size={20} className="text-text-secondary" />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <Zap size={20} className="text-primary" />
                    </div>
                  )}
                  <div>
                    <p className="text-[13px] text-text-secondary font-medium">{t('comparison.recommendation')}</p>
                    <p className="text-[15px] font-bold text-text-primary">
                      {comparison.recommendation.winner === 'A' ? nameA :
                       comparison.recommendation.winner === 'B' ? nameB :
                       t('comparison.bothGood')}
                    </p>
                  </div>
                </div>
                
                <p className="text-[13px] text-text-primary leading-relaxed font-medium mb-4">
                  {comparison.recommendation.reason}
                </p>

                <div className="mb-4 p-3 bg-primary/5 rounded-xl border border-primary/10">
                  <p className="text-[11px] font-bold text-text-tertiary uppercase tracking-wide mb-2">{t('comparison.activeSupport')}</p>
                  <div className="flex items-center justify-between text-[13px]">
                    <div className={`flex-1 text-center ${comparison.activeEffectiveness.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                      {comparison.sideBySide.activeSupport.a.label}
                    </div>
                    <div className="w-32 text-center text-[11px] text-text-tertiary">{t('comparison.workingConcentrations')}</div>
                    <div className={`flex-1 text-center ${comparison.activeEffectiveness.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                      {comparison.sideBySide.activeSupport.b.label}
                    </div>
                  </div>
                  <p className="text-[12px] text-text-secondary mt-2 leading-relaxed">
                    {comparison.activeEffectiveness.reason}
                  </p>
                </div>

                <div className="flex gap-3">
                  <div className="flex-1 bg-green-50 dark:bg-green-950/20 rounded-xl p-3 border border-green-100 dark:border-green-900/30">
                    <p className="text-[11px] font-bold text-green-800 dark:text-green-300 mb-2 uppercase tracking-wide">
                      {t('comparison.pros')} {comparison.recommendation.winner === 'A' ? `(${t('comparison.winner')})` : 'A'}
                    </p>
                    {comparison.recommendation.prosA.length > 0 ? (
                      <ul className="space-y-1">
                        {comparison.recommendation.prosA.map((pro, idx) => (
                          <li key={idx} className="text-[12px] text-green-700 dark:text-green-400 flex items-start gap-1">
                            <Check size={14} className="shrink-0 mt-0.5" />
                            <span>{pro}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[12px] text-green-700/60 dark:text-green-400/60">{t('comparison.noPros')}</p>
                    )}
                    {comparison.recommendation.consA && comparison.recommendation.consA.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-green-200/50 dark:border-green-800/30">
                        <p className="text-[10px] font-bold text-red-700/80 dark:text-red-400/80 mb-1 uppercase">{t('comparison.cons')}</p>
                        <ul className="space-y-1">
                          {comparison.recommendation.consA.map((con, idx) => (
                            <li key={idx} className="text-[11px] text-red-600/90 dark:text-red-400/90 flex items-start gap-1">
                              <span className="shrink-0 mt-0.5">-</span>
                              <span>{con}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex-1 bg-green-50 dark:bg-green-950/20 rounded-xl p-3 border border-green-100 dark:border-green-900/30">
                    <p className="text-[11px] font-bold text-green-800 dark:text-green-300 mb-2 uppercase tracking-wide">
                      {t('comparison.pros')} {comparison.recommendation.winner === 'B' ? `(${t('comparison.winner')})` : 'B'}
                    </p>
                    {comparison.recommendation.prosB.length > 0 ? (
                      <ul className="space-y-1">
                        {comparison.recommendation.prosB.map((pro, idx) => (
                          <li key={idx} className="text-[12px] text-green-700 dark:text-green-400 flex items-start gap-1">
                            <Check size={14} className="shrink-0 mt-0.5" />
                            <span>{pro}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[12px] text-green-700/60 dark:text-green-400/60">{t('comparison.noPros')}</p>
                    )}
                    {comparison.recommendation.consB && comparison.recommendation.consB.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-green-200/50 dark:border-green-800/30">
                        <p className="text-[10px] font-bold text-red-700/80 dark:text-red-400/80 mb-1 uppercase">{t('comparison.cons')}</p>
                        <ul className="space-y-1">
                          {comparison.recommendation.consB.map((con, idx) => (
                            <li key={idx} className="text-[11px] text-red-600/90 dark:text-red-400/90 flex items-start gap-1">
                              <span className="shrink-0 mt-0.5">-</span>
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
              <h3 className="text-[14px] font-bold text-text-primary mb-3 px-1">{t('comparison.layeringTitle')}</h3>
              
              {comparison.duplicateActives.length > 0 && (
                <div className="mb-3 p-4 bg-red-50 dark:bg-red-950/20 rounded-2xl border border-red-200 dark:border-red-900/30">
                  <div className="flex items-center gap-2 mb-2">
                    <XCircle size={18} className="text-red-600 dark:text-red-400" />
                    <p className="text-[14px] font-semibold text-red-800 dark:text-red-300">{t('comparison.duplicateActives')}</p>
                  </div>
                  {comparison.duplicateActives.map((dup, idx) => (
                    <p key={idx} className="text-[12px] text-red-700 dark:text-red-400 leading-relaxed mb-1">
                      <span className="font-bold">{dup.labelRu}:</span> {dup.adviceRu}
                    </p>
                  ))}
                </div>
              )}

              {comparison.layeringConflicts.length > 0 && (
                <div className="mb-3 p-4 bg-amber-50 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-900/30">
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400" />
                    <p className="text-[14px] font-semibold text-amber-800 dark:text-amber-300">{t('comparison.dangerousCombos')}</p>
                  </div>
                  {comparison.layeringConflicts.map((conf, idx) => (
                    <p key={idx} className="text-[12px] text-amber-700 dark:text-amber-400 leading-relaxed mb-1">
                      <span className="font-bold">{conf.reason}:</span> {conf.recommendation}
                    </p>
                  ))}
                </div>
              )}

              {comparison.layeringSynergies.length > 0 && (
                <div className="mb-3 p-4 bg-emerald-50 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-900/30">
                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles size={18} className="text-emerald-600 dark:text-emerald-400" />
                    <p className="text-[14px] font-semibold text-emerald-800 dark:text-emerald-300">{t('comparison.goodSynergy')}</p>
                  </div>
                  {comparison.layeringSynergies.map((syn, idx) => (
                    <p key={idx} className="text-[12px] text-emerald-700 dark:text-emerald-400 leading-relaxed mb-1">
                      <span className="font-bold">{syn.benefit}:</span> {syn.mechanism}
                    </p>
                  ))}
                </div>
              )}
              
              {comparison.duplicateActives.length === 0 && comparison.layeringConflicts.length === 0 && (
                <div className="p-4 bg-surface rounded-2xl border border-border-main">
                  <div className="flex items-center gap-2">
                    <Check size={18} className="text-green-500" />
                    <p className="text-[13px] text-text-primary">{t('comparison.safeToLayer')}</p>
                  </div>
                </div>
              )}
            </section>

            {/* Direct Comparison */}
            <section>
              <h3 className="text-[14px] font-bold text-text-primary mb-3 px-1">{t('comparison.directTitle')}</h3>
              <div className="bg-surface rounded-2xl border border-border-main divide-y divide-border-light">
                
                {/* Score */}
                <div className="p-4 flex items-center justify-between">
                  <div className={`flex-1 text-center text-[15px] font-black ${comparison.sideBySide.overallScore.winner === 'A' ? 'text-primary' : 'text-text-secondary'}`}>
                    {comparison.sideBySide.overallScore.a}/10
                  </div>
                  <div className="w-28 flex flex-col items-center justify-center">
                    <Scale size={16} className="text-text-tertiary mb-1" />
                    <div className="text-center text-[10px] font-bold text-text-tertiary uppercase tracking-wider leading-tight">{t('comparison.overallRating')}</div>
                  </div>
                  <div className={`flex-1 text-center text-[15px] font-black ${comparison.sideBySide.overallScore.winner === 'B' ? 'text-primary' : 'text-text-secondary'}`}>
                    {comparison.sideBySide.overallScore.b}/10
                  </div>
                </div>

                <div className="p-4 flex items-center justify-between">
                  <div className={`flex-1 text-center text-[13px] ${comparison.sideBySide.activeSupport.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                    {comparison.sideBySide.activeSupport.a.label}
                  </div>
                  <div className="w-28 text-center text-[10px] font-bold text-text-tertiary uppercase tracking-wider leading-tight">{t('comparison.actives')}</div>
                  <div className={`flex-1 text-center text-[13px] ${comparison.sideBySide.activeSupport.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                    {comparison.sideBySide.activeSupport.b.label}
                  </div>
                </div>

                {/* Comedogenic */}
                <div className="p-4 flex items-center justify-between">
                  <div className={`flex-1 text-center text-[13px] ${comparison.sideBySide.comedogenic.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                    {comparison.sideBySide.comedogenic.a.label}
                  </div>
                  <div className="w-28 text-center text-[10px] font-bold text-text-tertiary uppercase tracking-wider leading-tight">{t('comparison.poresClean')}</div>
                  <div className={`flex-1 text-center text-[13px] ${comparison.sideBySide.comedogenic.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                    {comparison.sideBySide.comedogenic.b.label}
                  </div>
                </div>

                {/* Skin Type */}
                <div className="p-4 flex items-center justify-between">
                  <div className={`flex-1 text-center text-[13px] ${comparison.sideBySide.skinTypeFit.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                    {comparison.sideBySide.skinTypeFit.a.label}
                  </div>
                  <div className="w-28 text-center text-[10px] font-bold text-text-tertiary uppercase tracking-wider leading-tight">{t('comparison.skinTypeFit')}</div>
                  <div className={`flex-1 text-center text-[13px] ${comparison.sideBySide.skinTypeFit.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                    {comparison.sideBySide.skinTypeFit.b.label}
                  </div>
                </div>

                {/* UV Protection (if available) */}
                {comparison.sideBySide.uvProtection && (
                  <div className="p-4 flex items-center justify-between">
                    <div className={`flex-1 text-center text-[13px] ${comparison.sideBySide.uvProtection.winner === 'A' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                      {comparison.sideBySide.uvProtection.a.label}
                    </div>
                    <div className="w-28 text-center text-[10px] font-bold text-text-tertiary uppercase tracking-wider leading-tight">{t('comparison.uvProtection')}</div>
                    <div className={`flex-1 text-center text-[13px] ${comparison.sideBySide.uvProtection.winner === 'B' ? 'text-primary font-bold' : 'text-text-secondary'}`}>
                      {comparison.sideBySide.uvProtection.b.label}
                    </div>
                  </div>
                )}
                
                {/* Functional Comparison */}
                {comparison.functionalComparison && comparison.functionalComparison.length > 0 && (
                  <div className="p-4 bg-surface-secondary/30">
                    <p className="text-center text-[11px] font-bold text-text-tertiary uppercase tracking-wider mb-3">{t('comparison.functionalAction')}</p>
                    <div className="space-y-3">
                      {comparison.functionalComparison.map((func, idx) => (
                        <div key={idx} className="flex items-center justify-between">
                          <div className="flex-1 flex flex-col items-center">
                            <div className="flex gap-0.5 mb-1">
                              {[1, 2, 3].map(i => (
                                <div key={i} className={`w-3 h-1.5 rounded-sm ${i <= func.strengthA ? (func.winner === 'A' ? 'bg-primary' : 'bg-primary/50') : 'bg-border-main'}`} />
                              ))}
                            </div>
                            {func.strengthA > 0 && <span className="text-[9px] text-text-tertiary text-center leading-tight line-clamp-1">{func.contributorsA[0]}</span>}
                          </div>
                          
                          <div className="w-28 text-center text-[12px] font-medium text-text-secondary leading-tight">
                            {func.labelRu}
                          </div>
                          
                          <div className="flex-1 flex flex-col items-center">
                            <div className="flex gap-0.5 mb-1">
                              {[1, 2, 3].map(i => (
                                <div key={i} className={`w-3 h-1.5 rounded-sm ${i <= func.strengthB ? (func.winner === 'B' ? 'bg-primary' : 'bg-primary/50') : 'bg-border-main'}`} />
                              ))}
                            </div>
                            {func.strengthB > 0 && <span className="text-[9px] text-text-tertiary text-center leading-tight line-clamp-1">{func.contributorsB[0]}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {comparison.goalWinners.length > 0 && (
                  <div className="p-4 bg-surface-secondary/30 border-t border-border-light">
                    <p className="text-center text-[11px] font-bold text-text-tertiary uppercase tracking-wider mb-3">{t('comparison.betterForTask')}</p>
                    <div className="space-y-2">
                      {comparison.goalWinners.slice(0, 4).map((goal, idx) => (
                        <div key={idx} className="rounded-xl border border-border-light bg-surface p-3">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[12px] font-medium text-text-primary">{goal.labelRu}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full ${
                              goal.winner === 'A'
                                ? 'bg-primary/10 text-primary'
                                : goal.winner === 'B'
                                  ? 'bg-primary/10 text-primary'
                                  : 'bg-surface-secondary text-text-secondary'
                            }`}>
                              {goal.winner === 'A' ? t('comparison.winnerA') : goal.winner === 'B' ? t('comparison.winnerB') : t('comparison.tieLabel')}
                            </span>
                          </div>
                          <p className="text-[11px] text-text-secondary mt-2 leading-relaxed">{goal.reason}</p>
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
          className="w-full py-4 bg-surface-secondary text-text-secondary text-[14px] font-medium rounded-2xl border border-border-main mt-4"
        >
          {t('comparison.backToHome')}
        </button>
      </div>
    </div>
  );
}
