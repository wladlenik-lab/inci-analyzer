import React, { useMemo, useState } from 'react';
import { ArrowRight, Lightbulb, Search, Sprout, Wheat } from 'lucide-react';
import { useAppStore } from '../store';
import { concernsToGoals } from '../store/appStore';
import { concernLabel, useTranslation } from '../i18n';
import { buildDailyTips, getDaySeed } from '../utils/tipsRotation';
import { useNavigate } from 'react-router';

export function HomeScreen() {
  const { selectCategory, selectSubcategory, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [activeTipIndex, setActiveTipIndex] = useState(0);

  const visibleTips = useMemo(() => {
    const allTips = t('tips') as unknown as string[];
    if (!Array.isArray(allTips) || allTips.length === 0) return [];

    // Contextual pools from the profile: care goals + skin type.
    const contextPools: string[][] = [];
    for (const goal of concernsToGoals(profile.concerns)) {
      const pool = t(`tipsContext.byGoal.${goal}`);
      if (Array.isArray(pool) && pool.length > 0) contextPools.push(pool as string[]);
    }
    if (profile.skinType) {
      const pool = t(`tipsContext.bySkinType.${profile.skinType}`);
      if (Array.isArray(pool) && pool.length > 0) contextPools.push(pool as string[]);
    }

    return buildDailyTips(allTips, contextPools, getDaySeed());
  }, [t, profile.concerns, profile.skinType]);

  const personalizedNotes = useMemo(() => {
    const notes: { type: 'good' | 'warning'; text: string }[] = [];

    if (profile.skinType && profile.skinType !== 'normal') {
      const text = t(`home.notes.${profile.skinType}`);
      if (text && text !== `home.notes.${profile.skinType}`) {
        notes.push({ type: 'good', text });
      }
    }

    if ((profile.concerns?.length ?? 0) > 0) {
      notes.push({
        type: 'good',
        text: (t('home.notes.concerns') as string).replace(
          '{{concerns}}',
          profile.concerns
            .slice(0, 3)
            .map((c) => concernLabel(t, c))
            .join(', '),
        ),
      });
    }

    if (profile.pregnancy) {
      notes.push({
        type: 'warning',
        text: t('home.notes.pregnancy') as string,
      });
    }

    if (profile.sensitivity === 'high') {
      notes.push({
        type: 'warning',
        text: t('home.notes.sensitivity') as string,
      });
    }

    return notes.slice(0, 3);
  }, [profile.concerns, profile.pregnancy, profile.sensitivity, profile.skinType, t]);

  return (
    <div className="momentum-scroll bg-background min-h-0 flex-1 overflow-y-auto pb-28">
      {/* Header */}
      <div className="pt-safe flex items-center justify-between px-5 pt-8">
        <div>
          <h1 className="text-text-primary font-serif text-[28px] leading-tight font-bold">
            INCI Analyzer
          </h1>
          <p className="text-text-secondary mt-0.5 font-sans text-[15px]">{t('home.welcome')}</p>
        </div>
        <button
          onClick={() => navigate('/search')}
          className="bg-surface-secondary border-border-main text-text-secondary flex h-10 w-10 items-center justify-center rounded-xl border active:opacity-70"
          aria-label={(t('common.search') as string) || 'Поиск'}
        >
          <Search size={20} />
        </button>
      </div>

      {/* Categories — Two big cards */}
      <div className="mt-8 flex space-x-4 px-5">
        {/* Mint card — Face care */}
        <button
          onClick={() => {
            selectCategory('face');
            navigate('/subcategory');
          }}
          className="bg-primary-light flex flex-1 flex-col items-start rounded-[20px] border border-[#D8E9E0] p-4 shadow-sm transition-transform active:scale-95"
        >
          <div className="mb-3">
            <Sprout size={32} className="text-primary" strokeWidth={1.5} />
          </div>
          <h2 className="text-text-primary text-left font-sans text-[17px] leading-tight font-semibold">
            {t('home.faceCare')}
          </h2>
          <p className="text-text-secondary mt-2 text-left font-sans text-[13px] leading-[1.3]">
            {t('home.faceCareSub')}
          </p>
        </button>

        {/* Peach card — Hair care */}
        <button
          onClick={() => {
            selectCategory('hair');
            navigate('/subcategory');
          }}
          className="bg-surface-peach flex flex-1 flex-col items-start rounded-[20px] border border-[#F7E8C7] p-4 shadow-sm transition-transform active:scale-95"
        >
          <div className="mb-3">
            <Wheat size={32} className="text-[#E6A723]" strokeWidth={1.5} />
          </div>
          <h2 className="text-text-primary text-left font-sans text-[17px] leading-tight font-semibold">
            {t('home.hairCare')}
          </h2>
          <p className="text-text-secondary mt-2 text-left font-sans text-[13px] leading-[1.3]">
            {t('home.hairCareSub')}
          </p>
        </button>
      </div>

      {/* Quick Start */}
      <div className="mt-10">
        <h3 className="text-text-tertiary px-5 pb-3 font-sans text-[13px] font-semibold tracking-[1px] uppercase">
          {t('home.quickStart')}
        </h3>
        <div className="px-5">
          <button
            onClick={() => {
              selectSubcategory({
                id: 'universal',
                title: t('home.universalAnalysis') as string,
                description: '',
                icon: '',
                type: 'face',
              });
              navigate('/input');
            }}
            className="bg-primary flex h-14 w-full items-center justify-between rounded-2xl px-5 text-white shadow-sm transition-transform active:scale-95"
          >
            <span className="font-sans text-[16px] font-medium">{t('home.universalAnalysis')}</span>
            <ArrowRight size={20} className="text-white" />
          </button>
        </div>
      </div>

      {personalizedNotes.length > 0 && (
        <div className="mt-8 px-5">
          <h3 className="text-text-tertiary pb-3 font-sans text-[13px] font-semibold tracking-[1px] uppercase">
            {t('home.personalizedTips')}
          </h3>
          <div className="space-y-2.5">
            {personalizedNotes.map((note, index) => (
              <article
                key={`${note.type}-${index}`}
                className={`rounded-2xl border p-4 ${
                  note.type === 'warning'
                    ? 'bg-status-warning-light border-status-warning-border'
                    : 'bg-status-good-light border-status-good/40'
                }`}
              >
                <p className="text-text-primary font-sans text-[13px] leading-relaxed">
                  {note.text}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Tip of the day */}
      <div className="mt-10">
        <h3 className="text-text-tertiary px-5 pb-3 font-sans text-[13px] font-semibold tracking-[1px] uppercase">
          {t('home.tipOfDay')}
        </h3>
        <div className="relative">
          <div className="overflow-hidden">
            <div
              className="flex transition-transform duration-300 ease-out"
              style={{ transform: `translateX(-${activeTipIndex * 100}%)` }}
            >
              {visibleTips.map((tip, index) => (
                <div key={`${index}-${tip.slice(0, 24)}`} className="w-full shrink-0 px-5">
                  <article className="border-border-main bg-surface text-text-primary flex items-start space-x-4 rounded-2xl border p-5 shadow-sm">
                    <Lightbulb size={22} className="text-primary mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <p className="text-text-primary font-sans text-[15px] leading-normal">
                        {tip}
                      </p>
                      <p className="mt-3 font-sans text-[11px] text-[#6E94B8]">
                        {index === 0 ? t('home.tipToday') : t('home.tipSwipe')}
                      </p>
                    </div>
                  </article>
                </div>
              ))}
            </div>
          </div>
          {/* Touch areas for swipe */}
          <div
            className="absolute inset-0 flex"
            onTouchStart={(e) => {
              const touch = e.touches[0];
              (e.currentTarget as HTMLElement & { startX?: number }).startX = touch.clientX;
            }}
            onTouchEnd={(e) => {
              const touch = e.changedTouches[0];
              const el = e.currentTarget as HTMLElement & { startX?: number };
              const startX = el.startX ?? 0;
              const diff = startX - touch.clientX;
              if (Math.abs(diff) > 50) {
                if (diff > 0 && activeTipIndex < visibleTips.length - 1) {
                  setActiveTipIndex(activeTipIndex + 1);
                } else if (diff < 0 && activeTipIndex > 0) {
                  setActiveTipIndex(activeTipIndex - 1);
                }
              }
            }}
          >
            <div
              className="h-full w-1/2"
              onClick={() => activeTipIndex > 0 && setActiveTipIndex(activeTipIndex - 1)}
            />
            <div
              className="h-full w-1/2"
              onClick={() =>
                activeTipIndex < visibleTips.length - 1 && setActiveTipIndex(activeTipIndex + 1)
              }
            />
          </div>
        </div>
        <div className="mt-3 flex justify-center space-x-1.5 px-5">
          {visibleTips.map((_, i) => (
            <button
              key={i}
              onClick={() => setActiveTipIndex(i)}
              className={`h-1.5 rounded-full transition-all duration-300 ${i === activeTipIndex ? 'bg-primary w-5' : 'w-1.5 bg-[#BFD9F0]'}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
