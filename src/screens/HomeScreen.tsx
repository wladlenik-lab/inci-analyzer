import React, { useMemo, useState } from 'react';
import { ArrowRight, Lightbulb } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router-dom';

export function HomeScreen() {
  const { selectCategory, selectSubcategory, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [activeTipIndex, setActiveTipIndex] = useState(0);

  // Shuffle array using Fisher-Yates algorithm with seed
  const shuffleArray = (array: string[], seed: number) => {
    const shuffled = [...array];
    let currentIndex = shuffled.length;
    
    // Simple seeded random function
    const seededRandom = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    
    while (currentIndex > 0) {
      const randomIndex = Math.floor(seededRandom() * currentIndex);
      currentIndex--;
      [shuffled[currentIndex], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[currentIndex]];
    }
    
    return shuffled;
  };

  const visibleTips = useMemo(() => {
    const allTips = t('tips') as string[];
    if (!Array.isArray(allTips) || allTips.length <= 8) return allTips || [];
    
    // Use day of year as seed for consistent daily shuffle
    const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 1000 / 60 / 60 / 24);
    const shuffled = shuffleArray(allTips, dayOfYear);
    
    // Return first 8 tips
    return shuffled.slice(0, 8);
  }, [t]);

  return (
    <div className="flex-1 overflow-y-auto momentum-scroll bg-background pb-24 min-h-0">
      {/* Header */}
      <div className="pt-safe pt-8 px-5 flex justify-between items-center">
        <div>
          <h1 className="font-serif font-bold text-[28px] text-text-primary leading-tight">INCI Analyzer</h1>
          <p className="font-sans text-[15px] text-text-secondary mt-0.5">{t('home.welcome')}</p>
        </div>
      </div>

      {/* Categories */}
      <div className="mt-8 px-5 flex space-x-4">
        <button 
          onClick={() => { selectCategory('face'); navigate('/subcategory'); }}
          className="flex-1 rounded-[20px] p-4 bg-[#F4E6D6] shadow-sm flex flex-col items-start active:scale-95 transition-transform"
        >
          <div className="text-[32px] leading-none mb-3">🌸</div>
          <h2 className="font-sans font-semibold text-[17px] text-text-primary leading-tight text-left" dangerouslySetInnerHTML={{ __html: t('home.faceCare').replace(' ', '<br/>') }} />
          <p className="font-sans text-[13px] text-text-secondary mt-2 leading-[1.3] text-left" dangerouslySetInnerHTML={{ __html: t('home.faceCareSub').replace(', ', ',<br/>') }} />
        </button>

        <button 
          onClick={() => { selectCategory('hair'); navigate('/subcategory'); }}
          className="flex-1 rounded-[20px] p-4 bg-[#E3EDF4] shadow-sm flex flex-col items-start active:scale-95 transition-transform"
        >
          <div className="text-[32px] leading-none mb-3">💆‍♀️</div>
          <h2 className="font-sans font-semibold text-[17px] text-text-primary leading-tight text-left" dangerouslySetInnerHTML={{ __html: t('home.hairCare').replace(' ', '<br/>') }} />
          <p className="font-sans text-[13px] text-text-secondary mt-2 leading-[1.3] text-left" dangerouslySetInnerHTML={{ __html: t('home.hairCareSub').replace(', ', ',<br/>') }} />
        </button>
      </div>

      {/* Quick Start */}
      <div className="mt-10">
        <h3 className="font-sans font-semibold text-[13px] text-text-tertiary tracking-[1px] uppercase px-5 pb-3">{t('home.quickStart')}</h3>
        <div className="px-5">
          <button 
            onClick={() => {
              selectSubcategory({ id: 'universal', title: t('home.universalAnalysis'), description: '', icon: '', type: 'face' });
              navigate('/input');
            }}
            className="w-full h-[56px] bg-surface border border-border-main rounded-2xl px-5 flex items-center justify-between shadow-[0_2px_8px_rgba(0,0,0,0.04)] active:scale-95 transition-transform"
          >
            <span className="font-sans font-medium text-[16px] text-text-primary">{t('home.universalAnalysis')}</span>
            <ArrowRight size={20} className="text-text-tertiary" />
          </button>
        </div>
      </div>

      {/* Tip of the day */}
      <div className="mt-10">
        <h3 className="font-sans font-semibold text-[13px] text-text-tertiary tracking-[1px] uppercase px-5 pb-3">{t('home.tipOfDay')}</h3>
        <div className="relative">
          <div className="overflow-hidden">
            <div 
              className="flex transition-transform duration-300 ease-out"
              style={{ transform: `translateX(-${activeTipIndex * 100}%)` }}
            >
              {visibleTips.map((tip, index) => (
                <div
                  key={`${index}-${tip.slice(0, 24)}`}
                  className="w-full flex-shrink-0 px-5"
                >
                  <article className="bg-[#EAF4FC] rounded-2xl p-5 flex items-start space-x-4 border border-[#D8EAF9]">
                    <Lightbulb size={22} className="text-[#4A90E2] mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <p className="font-sans text-[15px] text-text-primary leading-[1.5]">{tip}</p>
                      <p className="font-sans text-[11px] text-[#6E94B8] mt-3">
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
              (e.currentTarget as any).startX = touch.clientX;
            }}
            onTouchEnd={(e) => {
              const touch = e.changedTouches[0];
              const startX = (e.currentTarget as any).startX;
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
            <div className="w-1/2 h-full" onClick={() => activeTipIndex > 0 && setActiveTipIndex(activeTipIndex - 1)} />
            <div className="w-1/2 h-full" onClick={() => activeTipIndex < visibleTips.length - 1 && setActiveTipIndex(activeTipIndex + 1)} />
          </div>
        </div>
        <div className="px-5 mt-3 flex space-x-1.5 justify-center">
          {visibleTips.map((_, i) => (
            <button
              key={i}
              onClick={() => setActiveTipIndex(i)}
              className={`h-1.5 rounded-full transition-all duration-300 ${i === activeTipIndex ? 'w-5 bg-[#4A90E2]' : 'w-1.5 bg-[#BFD9F0]'}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
