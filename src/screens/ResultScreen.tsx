import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Share2, Scale, Zap, ChevronDown, Plus } from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { normalizeBagProductType } from '../utils/translationUtils';
import { useNavigate, useParams } from 'react-router';
import { saveSharedAnalysis } from '../services';
import { buildNarrative } from '../services/narrative';
import type { CosmeticBagItem } from '../types';
import { useSubscriptionFeatures } from '../hooks';
import { ErrorBoundary } from '../components/ErrorBoundary';

import {
  IngredientsList,
  // Narrative redesign v3 — story sections
  ResultTitleHeader,
  NarrativeHeroCard,
  ClaimRealityCard,
  SkinPromisesSection,
  ActivesDosesSection,
  AttentionSection,
  RoutinePlacementSection,
  // Deep-dive Pro cards (expert mode)
  HairPorosityMatchCard,
  ProteinMoistureCard,
  CurlCompatibilityCard,
  DewPointCard,
  HiddenPitfallsCard,
  ScoreBreakdownSection,
  SmartMetricsPanel,
  ProFeature,
  ProConcentrationAnalysis,
  ProFormulaQuality,
  ProSynergiesConflicts,
} from '../components/analysis';

export function ResultScreen() {
  const {
    currentAnalysis,
    saveAnalysis,
    loadAnalysis,
    profile,
    addToast,
    addToCosmeticBag,
    cosmeticBag,
  } = useAppStore();
  const { t } = useTranslation(profile.language);
  const { hasActiveProSubscription } = useSubscriptionFeatures();
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const [isLoading, setIsLoading] = useState(false);
  const [showFullInci, setShowFullInci] = useState(false);
  const [expertMode, setExpertMode] = useState(false);

  // Load analysis from IndexedDB when navigating via /result/:id
  useEffect(() => {
    if (routeId && (!currentAnalysis || currentAnalysis.id !== routeId)) {
      setIsLoading(true);
      loadAnalysis(routeId).finally(() => setIsLoading(false));
    }
  }, [routeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save analysis so user never loses it when navigating back
  useEffect(() => {
    if (currentAnalysis) {
      saveAnalysis(currentAnalysis);
    }
  }, [currentAnalysis, saveAnalysis]);

  // Narrative model: human-readable story over the computed analysis.
  const narrative = useMemo(() => {
    if (!currentAnalysis) return null;
    try {
      return buildNarrative(currentAnalysis, profile, cosmeticBag);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Failed to build narrative:', error);
      }
      return null;
    }
  }, [currentAnalysis, profile, cosmeticBag]);

  if (isLoading) {
    return (
      <div className="bg-background flex flex-1 items-center justify-center">
        <div className="text-primary animate-pulse">Загрузка…</div>
      </div>
    );
  }

  if (!currentAnalysis) {
    // Белый экран — не вариант: запись могла быть удалена/pruned из IndexedDB.
    return (
      <div className="bg-background flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-text-secondary text-[14px] leading-relaxed">
          {t('result.notFoundAnalysis')}
        </p>
        <button
          onClick={() => navigate('/history')}
          className="bg-primary rounded-xl px-4 py-2 text-[13px] font-bold text-white active:scale-95"
        >
          {t('tabs.history')}
        </button>
      </div>
    );
  }

  const handleCompare = () => {
    if (currentAnalysis) {
      navigate('/history?mode=compare&source=' + currentAnalysis.id);
    }
  };

  const handleAddToBag = (timeOfDay: 'am' | 'pm') => {
    const bagItem: CosmeticBagItem = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : Math.random().toString(36).substring(2, 11),
      name:
        currentAnalysis.productName ??
        (t(`categories.${currentAnalysis.productType}.title`) as string),
      productType: normalizeBagProductType(currentAnalysis.productType),
      ingredients: currentAnalysis.ingredients,
      rawComposition: currentAnalysis.rawComposition,
      addedAt: new Date().toISOString(),
      timeOfDay,
    };

    addToCosmeticBag(bagItem);
    addToast(timeOfDay === 'am' ? t('result.addedToAM') : t('result.addedToPM'), 'success');
  };

  const handleShare = async () => {
    // Build a lightweight preview payload so recipients without local history
    // can still see basic analysis info (score, title, date).
    const previewPayload = {
      id: currentAnalysis.id,
      title: t(`categories.${currentAnalysis.productType}.title`) as string,
      score: currentAnalysis.overallScore,
      date: currentAnalysis.date,
    };

    const previewParam = btoa(unescape(encodeURIComponent(JSON.stringify(previewPayload))));
    const sharedSaved = await saveSharedAnalysis(currentAnalysis.id, currentAnalysis);
    const shareUrl = sharedSaved
      ? `${window.location.origin}/analysis/${currentAnalysis.id}`
      : `${window.location.origin}/analysis/${currentAnalysis.id}?p=${previewParam}`;
    const shareText = `INCI Analyzer: ${previewPayload.title} — ${previewPayload.score}/10`;

    const setMetaContent = (selector: string, content: string) => {
      const tag = document.head.querySelector(selector);
      if (tag) {
        tag.setAttribute('content', content);
      }
    };

    setMetaContent('meta[property="og:title"]', `INCI Analyzer: ${previewPayload.title}`);
    setMetaContent(
      'meta[property="og:description"]',
      t('result.shareOgDescription').replace('{{score}}', String(previewPayload.score)),
    );
    setMetaContent('meta[property="og:url"]', shareUrl);
    setMetaContent('meta[name="twitter:title"]', `INCI Analyzer: ${previewPayload.title}`);
    setMetaContent(
      'meta[name="twitter:description"]',
      t('result.shareOgDescription').replace('{{score}}', String(previewPayload.score)),
    );

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'INCI Analyzer',
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled share or browser blocked, fallback below
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      addToast(sharedSaved ? t('result.linkCopied') : t('result.linkCopiedPreview'), 'success');
    } catch {
      addToast(t('result.shareError'), 'error');
    }
  };

  return (
    <div className="bg-background relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-24">
      {/* Sticky header: back / title+date / compare+share+save */}
      <div className="bg-background/95 border-border-main/50 sticky top-0 z-20 flex h-14 shrink-0 items-center gap-1 border-b px-2 pt-4 backdrop-blur-sm">
        <button
          onClick={() => navigate('/')}
          className="flex h-11 w-11 shrink-0 items-center justify-center active:opacity-50"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-text-primary truncate font-sans text-[16px] font-semibold">
            {t('result.analysis')}
          </h1>
          <p className="text-text-secondary font-sans text-[13px]">
            {(() => {
              const d = new Date(currentAnalysis.date);
              return isNaN(d.getTime())
                ? currentAnalysis.date
                : d.toLocaleDateString(profile.language === 'ru' ? 'ru-RU' : 'en-US', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  });
            })()}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={handleCompare}
            className="bg-surface-secondary text-text-secondary flex h-9 w-9 items-center justify-center rounded-lg active:opacity-70"
            aria-label={t('result.compare')}
          >
            <Scale size={16} />
          </button>
          <button
            onClick={handleShare}
            className="bg-surface-secondary text-text-secondary flex h-9 w-9 items-center justify-center rounded-lg active:opacity-70"
            aria-label={t('result.shareAriaLabel')}
          >
            <Share2 size={16} />
          </button>
          <button
            onClick={() => saveAnalysis(currentAnalysis)}
            className="text-primary font-sans text-[14px] font-medium active:opacity-50"
          >
            {t('result.save')}
          </button>
        </div>
      </div>

      {/* ===== Section 0–1: header chip row + serif title ===== */}
      {narrative && <ResultTitleHeader narrative={narrative} />}

      {/* ===== Section 2–3: hero verdict + personal strip + rationale ===== */}
      {narrative && <NarrativeHeroCard narrative={narrative} />}

      {/* ===== Section 3.5: claimed purpose vs what the formula actually does ===== */}
      {narrative && <ClaimRealityCard narrative={narrative} />}

      {/* ===== Section 4: what it will do for skin/hair ===== */}
      {narrative && <SkinPromisesSection narrative={narrative} />}

      {/* ===== Section 5: actives and their doses ===== */}
      {narrative && <ActivesDosesSection narrative={narrative} />}

      {/* ===== Section 6: what to watch for ===== */}
      {narrative && <AttentionSection narrative={narrative} />}

      {/* ===== Section 7: routine placement ===== */}
      {narrative && <RoutinePlacementSection narrative={narrative} />}

      {/* ===== Expert Details Toggle (Pro) ===== */}
      <div className="px-4 pt-4">
        <button
          onClick={() => {
            if (hasActiveProSubscription) {
              setExpertMode(!expertMode);
            } else {
              // Show subscription prompt
              addToast(t('result.proRequired') || 'Эта функция доступна в подписке Pro', 'info');
              // Navigate to profile to show subscription plans
              navigate('/profile');
            }
          }}
          className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 transition-all ${expertMode ? 'bg-primary/10 border-primary/20 text-primary shadow-sm' : 'bg-surface border-border-main text-text-secondary'}`}
        >
          <div className="flex items-center gap-2">
            <Zap size={18} className={expertMode ? 'text-primary' : 'text-text-tertiary'} />
            <span className="text-[13px] font-semibold">
              {expertMode
                ? t('result.expertModeOn') || 'Свернуть подробности'
                : t('result.expertModeButton') || 'Экспертный разбор (Pro)'}
            </span>
            {!hasActiveProSubscription && (
              <span className="bg-primary/10 text-primary ml-2 rounded-full px-2 py-0.5 text-[10px]">
                Pro
              </span>
            )}
          </div>
          <ChevronDown
            size={18}
            className={`transition-transform duration-300 ${expertMode ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Expert mode content with REALLY UNIQUE Pro features */}
      <ErrorBoundary>
        <ProFeature featureType="analysis">
          {expertMode && hasActiveProSubscription && (
            <div className="animate-in fade-in slide-in-from-top-2 space-y-0 duration-300">
              {/* Deep dive metrics moved here to reduce noise from the main screen */}
              <SmartMetricsPanel />

              {/* Unique Pro: Concentration Analysis */}
              <ProConcentrationAnalysis />

              {/* Unique Pro: Formula Quality */}
              <ProFormulaQuality />

              {/* Unique Pro: Synergies & Conflicts */}
              <ProSynergiesConflicts />

              {/* Additional deep dives for Pro */}
              <div className="px-4 pt-4">
                <ScoreBreakdownSection />
              </div>

              {/* Hair analysis cards */}
              <HairPorosityMatchCard
                porosityMatch={currentAnalysis.hairPorosityMatch}
                productType={currentAnalysis.productType}
              />
              <ProteinMoistureCard
                analysis={currentAnalysis.proteinMoistureAnalysis}
                productType={currentAnalysis.productType}
              />
              <CurlCompatibilityCard
                curlCompatibility={currentAnalysis.curlCompatibility}
                productType={currentAnalysis.productType}
              />
              <DewPointCard
                weatherContext={currentAnalysis.weatherContext}
                productType={currentAnalysis.productType}
              />

              <HiddenPitfallsCard />
            </div>
          )}
        </ProFeature>
      </ErrorBoundary>

      {/* ===== Section 8: Full INCI ===== */}
      <div className="mt-4 px-4">
        <button
          onClick={() => setShowFullInci(!showFullInci)}
          className="bg-surface border-border-main text-text-primary flex w-full items-center justify-center gap-2 rounded-2xl border py-4 text-[14px] font-semibold"
        >
          {showFullInci
            ? t('result.hideIngredients')
            : t('narrative.fullInci', { count: currentAnalysis.ingredients.length })}
        </button>

        {showFullInci && (
          <div className="animate-in fade-in slide-in-from-top-2 mt-4 duration-300">
            <IngredientsList defaultExpanded />
          </div>
        )}
      </div>

      {/* ===== Section 9: actions ===== */}
      <div className="mt-6 mb-8 grid grid-cols-2 gap-3 px-4">
        <button
          onClick={() => handleAddToBag('am')}
          className="flex flex-col items-center justify-center rounded-2xl border border-amber-100 bg-amber-50 p-4 transition-transform active:scale-95 dark:border-amber-900/40 dark:bg-amber-950/30"
        >
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm dark:bg-black/30">
            <Plus size={20} className="text-amber-600 dark:text-amber-400" />
          </div>
          <span className="text-[12px] font-bold text-amber-900 dark:text-amber-200">
            {t('result.addToAM')}
          </span>
        </button>
        <button
          onClick={() => handleAddToBag('pm')}
          className="flex flex-col items-center justify-center rounded-2xl border border-indigo-100 bg-indigo-50 p-4 transition-transform active:scale-95 dark:border-indigo-900/40 dark:bg-indigo-950/30"
        >
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm dark:bg-black/30">
            <Plus size={20} className="text-indigo-600 dark:text-indigo-400" />
          </div>
          <span className="text-[12px] font-bold text-indigo-900 dark:text-indigo-200">
            {t('result.addToPM')}
          </span>
        </button>
      </div>
    </div>
  );
}
