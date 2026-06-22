import React, { useState } from 'react';
import { Search, BookOpen, CheckSquare, FileText, ShieldCheck, X, ChevronLeft, UserRound, Settings2, Sparkles } from 'lucide-react';
import { useAppStore } from '../store';
import { clsx } from 'clsx';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from '../i18n';
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '../constants/legal';
import { HairType, HairThickness, HairDensity, HairPorosity, ScalpType, HairConcern } from '../types';

// Component to render legal document with proper formatting
function LegalDocument({ content }: { content: string }) {
  const sections = content.split('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━').filter(Boolean);
  
  return (
    <div className="p-5 space-y-6">
      {sections.map((section, index) => {
        const lines = section.trim().split('\n').filter(line => line.trim());
        if (lines.length === 0) return null;
        
        const title = lines[0];
        const isMainTitle = !title.includes('.');
        const bodyLines = lines.slice(1);
        
        return (
          <div key={index} className={isMainTitle ? 'pb-4 border-b border-border-main' : ''}>
            <h3 className={clsx(
              "font-sans font-semibold text-text-primary mb-3",
              isMainTitle ? "text-[18px]" : "text-[15px]"
            )}>
              {title}
            </h3>
            {bodyLines.length > 0 && (
              <div className="space-y-2">
                {bodyLines.map((line, lineIndex) => {
                  const isBullet = line.trim().startsWith('•');
                  const isNumbered = /^\d+\./.test(line.trim());
                  
                  if (isBullet) {
                    return (
                      <div key={lineIndex} className="flex items-start space-x-2 pl-2">
                        <span className="text-primary mt-1.5">•</span>
                        <span className="font-sans text-[14px] text-text-secondary leading-relaxed">
                          {line.trim().substring(1).trim()}
                        </span>
                      </div>
                    );
                  }
                  
                  if (isNumbered) {
                    return (
                      <p key={lineIndex} className="font-sans text-[14px] text-text-secondary leading-relaxed pl-2">
                        <span className="font-medium text-text-primary">{line.trim()}</span>
                      </p>
                    );
                  }
                  
                  return (
                    <p key={lineIndex} className="font-sans text-[14px] text-text-secondary leading-relaxed">
                      {line.trim()}
                    </p>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const GOAL_KEYS = [
  { key: 'antiaging', labelKey: 'onboarding.goalAntiAging', concern: 'anti_aging' },
  { key: 'hydration', labelKey: 'onboarding.goalHydration', concern: 'hydration' },
  { key: 'brightening', labelKey: 'onboarding.goalBrightening', concern: 'brightening' },
  { key: 'acne', labelKey: 'onboarding.goalAcne', concern: 'acne' },
  { key: 'soothing', labelKey: 'onboarding.goalSoothing', concern: 'sensitive' },
  { key: 'barrier', labelKey: 'onboarding.goalBarrier', concern: 'barrier' },
] as const;

const HAIR_CONCERN_KEYS: HairConcern[] = [
  'growth',
  'dandruff',
  'breakage',
  'dryness',
  'oiliness',
  'frizz',
  'volume',
  'split_ends',
];

const SKIN_TYPE_KEYS = ['normal', 'dry', 'oily', 'combination', 'sensitive'] as const;

const HAIR_DENSITY_KEYS = ['sparse', 'normal', 'dense'] as const;

const CURL_TYPE_KEYS = ['2A', '2B', '2C', '3A', '3B', '3C', '4A', '4B', '4C'] as const;

export function OnboardingScreen() {
  const { completeOnboarding, profile, updateProfile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isTermsChecked, setIsTermsChecked] = useState(false);
  const [isMedicalChecked, setIsMedicalChecked] = useState(false);
  const [isDataChecked, setIsDataChecked] = useState(false);
  const [modalContent, setModalContent] = useState<'privacy' | 'terms' | null>(null);
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [allergenInput, setAllergenInput] = useState('');

  // Hair Profile
  const [hairType, setHairType] = useState<HairType>("straight");
  const [hairThickness, setHairThickness] = useState<HairThickness>("medium");
  const [hairDensity, setHairDensity] = useState<HairDensity>("normal");
  const [hairPorosity, setHairPorosity] = useState<HairPorosity>("medium");
  const [scalpType, setScalpType] = useState<ScalpType>("normal");
  const [curlType, setCurlType] = useState<string | undefined>(undefined);
  const [selectedHairConcerns, setSelectedHairConcerns] = useState<HairConcern[]>([]);
  const [isColorTreated, setIsColorTreated] = useState(false);
  const [isMiniOnboarding, setIsMiniOnboarding] = useState(false);
  const isReadyToContinue = isTermsChecked && isMedicalChecked && isDataChecked;

  const SLIDES = [
    { icon: Search, ...t('onboarding.slides')[0] },
    {
      icon: UserRound,
      title: t('onboarding.profileSlideTitle'),
      subtitle: t('onboarding.profileSlideSubtitle'),
    },
    {
      icon: Settings2,
      title: t('onboarding.personalizationSlideTitle'),
      subtitle: t('onboarding.personalizationSlideSubtitle'),
    },
    {
      icon: Sparkles,
      title: t('onboarding.personalizationHairTitle'),
      subtitle: t('onboarding.profileSlideSubtitle'),
    },
    {
      icon: Sparkles,
      title: t('profile.hairConcerns'),
      subtitle: t('onboarding.profileSlideSubtitle'),
    },
    { icon: BookOpen, ...t('onboarding.slides')[1] },
    { icon: CheckSquare, ...t('onboarding.slides')[2] },
    { icon: ShieldCheck, ...t('onboarding.slides')[3] },
  ];

  const PERSONALIZATION_SLIDE = 2;
  const HAIR_SLIDE = 3;
  const HAIR_CONCERNS_SLIDE = 4;

  const savePersonalization = () => {
    const concerns = selectedGoals.map(g => GOAL_KEYS.find(k => k.key === g)?.concern).filter(Boolean) as string[];
    const allergens = allergenInput.trim()
      ? allergenInput.split(',').map(a => a.trim()).filter(Boolean)
      : undefined;
    updateProfile({ 
      concerns, 
      ...(allergens ? { allergies: allergens } : {}),
      hairType,
      hairThickness,
      hairDensity,
      hairPorosity,
      scalpType,
      curlType: curlType as any,
      hairConcerns: selectedHairConcerns,
      colorTreated: isColorTreated
    });
  };

  const handleNext = () => {
    if (currentSlide === PERSONALIZATION_SLIDE || currentSlide === HAIR_SLIDE || currentSlide === HAIR_CONCERNS_SLIDE) {
      savePersonalization();
    }
    if (currentSlide === SLIDES.length - 1) {
      if (isReadyToContinue) {
        completeOnboarding();
      } else {
        addToast(t('onboarding.acceptTermsAlert'), 'warning');
      }
    } else if (currentSlide === HAIR_CONCERNS_SLIDE && isMiniOnboarding) {
      setCurrentSlide(SLIDES.length - 1);
    } else {
      setCurrentSlide(prev => prev + 1);
    }
  };

  const SlideIcon = SLIDES[currentSlide].icon;
  const isFormSlide =
    currentSlide === PERSONALIZATION_SLIDE ||
    currentSlide === HAIR_SLIDE ||
    currentSlide === HAIR_CONCERNS_SLIDE ||
    currentSlide === SLIDES.length - 1;

  return (
    <div className="flex flex-col h-full bg-background relative">
      {/* Top bar: back / skip */}
      <div className="relative shrink-0 h-12 pt-safe">
        {currentSlide > 0 && (
          <button
            onClick={() => setCurrentSlide(prev => prev - 1)}
            className="absolute left-3 top-1/2 -translate-y-1/2 px-2 py-1 text-text-tertiary font-sans text-sm flex items-center space-x-1 active:opacity-60"
          >
            <ChevronLeft size={16} />
            <span>{t('onboarding.back')}</span>
          </button>
        )}
        {currentSlide < SLIDES.length - 1 && (
          <button
            onClick={() => setCurrentSlide(SLIDES.length - 1)}
            className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-1 text-text-tertiary font-sans text-sm active:opacity-60"
          >
            {t('onboarding.skip')}
          </button>
        )}
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-6">
        <div className={clsx('min-h-full flex flex-col', !isFormSlide && 'justify-center')}>
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSlide}
              initial={{ opacity: 0, scale: 0.96, x: 30 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.96, x: -30 }}
              transition={{ duration: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
              className="flex flex-col items-center text-center"
            >
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04, duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
              >
                <SlideIcon
                  size={isFormSlide ? 44 : 76}
                  className={clsx('text-primary', isFormSlide ? 'mt-2 mb-4' : 'mb-8')}
                />
              </motion.div>
              <motion.h1
                className={clsx(
                  'font-serif font-bold text-text-primary leading-tight',
                  isFormSlide ? 'text-[22px] mb-2' : 'text-[26px] mb-4',
                )}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.07, duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
              >
                {SLIDES[currentSlide].title}
              </motion.h1>
              <motion.p
                className={clsx(
                  'font-sans text-text-secondary whitespace-pre-line',
                  isFormSlide ? 'text-[14px] mb-5' : 'text-[15px]',
                )}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
              >
                {SLIDES[currentSlide].subtitle}
              </motion.p>
            </motion.div>
          </AnimatePresence>

          <div className="w-full pb-6">
        {currentSlide === 0 && (
          <button
            type="button"
            onClick={() => {
              setIsMiniOnboarding(true);
              setCurrentSlide(PERSONALIZATION_SLIDE);
            }}
            className="w-full h-11 mb-3 rounded-xl border border-border-main bg-surface text-text-secondary font-sans font-medium text-[14px] active:opacity-80"
          >
            {t('onboarding.guestMode')}
          </button>
        )}

        {currentSlide === PERSONALIZATION_SLIDE && (
          <div className="w-full mb-4 space-y-4">
            {/* Skin type */}
            <div>
              <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                {t('onboarding.personalizationSkinType')}
              </p>
              <div className="flex flex-wrap gap-2">
                {SKIN_TYPE_KEYS.map((st) => {
                  const active = profile.skinType === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateProfile({ skinType: st as any })}
                      className={clsx(
                        'px-3 py-1.5 rounded-full border font-sans text-[13px] transition-colors',
                        active
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-secondary',
                      )}
                    >
                      {(t('profile.skinTypes') as Record<string, string>)[st] ?? st}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Goals */}
            <div>
              <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                {t('onboarding.personalizationGoals')}
              </p>
              <div className="flex flex-wrap gap-2">
                {GOAL_KEYS.map(({ key, labelKey }) => {
                  const active = selectedGoals.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setSelectedGoals(prev =>
                          active ? prev.filter(g => g !== key) : [...prev, key],
                        )
                      }
                      className={clsx(
                        'px-3 py-1.5 rounded-full border font-sans text-[13px] transition-colors',
                        active
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-secondary',
                      )}
                    >
                      {t(labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pregnancy toggle */}
            <div className="flex items-center justify-between bg-primary/5 border border-primary/20 rounded-2xl px-4 py-4 shadow-sm">
              <div className="flex-1 pr-4 text-left">
                <p className="font-sans font-bold text-[14px] text-primary flex items-center gap-2">
                  <motion.span animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 2, repeat: Infinity }}>🤰</motion.span>
                  {t('onboarding.personalizationPregnancy')}
                </p>
                <p className="font-sans text-[11px] text-text-tertiary mt-0.5 leading-tight">
                  {t('onboarding.personalizationPregnancySub')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={!!profile.pregnancy}
                  onChange={e => updateProfile({ pregnancy: e.target.checked })}
                />
                <div className="w-12 h-6.5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary shadow-inner" />
              </label>
            </div>

            {/* Allergen input */}
            <div>
              <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                {t('onboarding.personalizationAllergens')}
              </p>
              <input
                type="text"
                value={allergenInput}
                onChange={e => setAllergenInput(e.target.value)}
                placeholder={t('onboarding.personalizationAllergenPlaceholder')}
                className="w-full h-10 rounded-xl border border-border-main bg-background px-3 font-sans text-[13px] text-text-primary placeholder:text-text-tertiary outline-none focus:border-primary"
              />
            </div>

            <button
              type="button"
              onClick={() => setCurrentSlide(prev => prev + 1)}
              className="w-full text-center font-sans text-[13px] text-text-tertiary underline underline-offset-2 active:opacity-60"
            >
              {t('onboarding.personalizationSkip')}
            </button>
          </div>
        )}

        {currentSlide === HAIR_SLIDE && (
          <div className="w-full mb-4 space-y-4">
            {/* Hair type */}
            <div>
              <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                {t('onboarding.personalizationHairType')}
              </p>
              <div className="flex flex-wrap gap-2">
                {["straight", "wavy", "curly", "coily"].map((ht) => {
                  const active = hairType === ht;
                  return (
                    <button
                      key={ht}
                      type="button"
                      onClick={() => setHairType(ht as HairType)}
                      className={clsx(
                        'px-3 py-1.5 rounded-full border font-sans text-[13px] transition-colors',
                        active
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-secondary',
                      )}
                    >
                      {(t('profile.hairTypes') as Record<string, string>)[ht] ?? ht}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Thickness */}
            <div>
              <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                {t('onboarding.personalizationHairThickness')}
              </p>
              <div className="flex flex-wrap gap-2">
                {["fine", "medium", "thick"].map((th) => {
                  const active = hairThickness === th;
                  return (
                    <button
                      key={th}
                      type="button"
                      onClick={() => setHairThickness(th as HairThickness)}
                      className={clsx(
                        'px-3 py-1.5 rounded-full border font-sans text-[13px] transition-colors',
                        active
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-secondary',
                      )}
                    >
                      {(t('profile.hairThicknessOptions') as Record<string, string>)[th] ?? th}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Density */}
            <div>
              <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                {t('profile.hairDensity')}
              </p>
              <div className="flex flex-wrap gap-2">
                {HAIR_DENSITY_KEYS.map((hd) => {
                  const active = hairDensity === hd;
                  return (
                    <button
                      key={hd}
                      type="button"
                      onClick={() => setHairDensity(hd as any)}
                      className={clsx(
                        'px-3 py-1.5 rounded-full border font-sans text-[13px] transition-colors',
                        active
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-secondary',
                      )}
                    >
                      {(t('profile.hairDensityOptions') as Record<string, string>)[hd] ?? hd}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scalp type */}
            <div>
              <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                {t('onboarding.personalizationScalpType')}
              </p>
              <div className="flex flex-wrap gap-2">
                {["dry", "oily", "normal", "sensitive", "dandruff"].map((st) => {
                  const active = scalpType === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setScalpType(st as ScalpType)}
                      className={clsx(
                        'px-3 py-1.5 rounded-full border font-sans text-[13px] transition-colors',
                        active
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-secondary',
                      )}
                    >
                      {(t('profile.scalpTypeOptions') as Record<string, string>)[st] ?? st}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Porosity */}
            <div>
              <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                {t('onboarding.personalizationHairPorosity')}
              </p>
              <div className="flex flex-wrap gap-2">
                {["low", "medium", "high"].map((p) => {
                  const active = hairPorosity === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setHairPorosity(p as HairPorosity)}
                      className={clsx(
                        'px-3 py-1.5 rounded-full border font-sans text-[13px] transition-colors',
                        active
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-secondary',
                      )}
                    >
                      {(t('profile.hairPorosityOptions') as Record<string, string>)[p] ?? p}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Curl type for wavy/curly/coily */}
            {["wavy", "curly", "coily"].includes(hairType) && (
              <div>
                <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                  {t('profile.curlType')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {CURL_TYPE_KEYS.map((ct) => {
                    const active = curlType === ct;
                    return (
                      <button
                        key={ct}
                        type="button"
                        onClick={() => setCurlType(ct)}
                        className={clsx(
                          'px-2.5 py-1.5 rounded-lg border font-sans text-[12px] transition-colors',
                          active
                            ? 'bg-primary border-primary text-white'
                            : 'bg-surface border-border-main text-text-secondary',
                        )}
                      >
                        {ct}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Color treated toggle */}
            <div className="flex items-center justify-between bg-surface border border-border-main rounded-xl px-4 py-3">
              <div>
                <p className="font-sans font-medium text-[14px] text-text-primary">
                  {t('onboarding.personalizationColorTreated')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={isColorTreated}
                  onChange={e => setIsColorTreated(e.target.checked)}
                />
                <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
              </label>
            </div>

            <button
              type="button"
              onClick={() => setCurrentSlide(prev => prev + 1)}
              className="w-full text-center font-sans text-[13px] text-text-tertiary underline underline-offset-2 active:opacity-60"
            >
              {t('onboarding.personalizationSkip')}
            </button>
          </div>
        )}

        {currentSlide === HAIR_CONCERNS_SLIDE && (
          <div className="w-full mb-4 space-y-4">
            <div>
              <p className="font-sans font-semibold text-[12px] text-text-tertiary uppercase tracking-wide mb-2">
                {t('profile.hairConcerns')}
              </p>
              <div className="flex flex-wrap gap-2">
                {HAIR_CONCERN_KEYS.map((key) => {
                  const active = selectedHairConcerns.includes(key);
                  const hairConcernLabels = t('profile.hairConcernsList') as Record<string, string>;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setSelectedHairConcerns(prev =>
                          active ? prev.filter(g => g !== key) : [...prev, key],
                        )
                      }
                      className={clsx(
                        'px-3 py-1.5 rounded-full border font-sans text-[13px] transition-colors',
                        active
                          ? 'bg-primary border-primary text-white'
                          : 'bg-surface border-border-main text-text-secondary',
                      )}
                    >
                      {hairConcernLabels[key] ?? key}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Strict mode toggle for hair/skin */}
            <div className="flex items-center justify-between bg-surface border border-border-main rounded-xl px-4 py-3">
              <div>
                <p className="font-sans font-medium text-[14px] text-text-primary">
                  {t('profile.strictMode')}
                </p>
                <p className="font-sans text-[12px] text-text-tertiary">
                  {t('profile.strictModeSub')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={!!profile.strictMode}
                  onChange={e => updateProfile({ strictMode: e.target.checked })}
                />
                <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
              </label>
            </div>

            <button
              type="button"
              onClick={() => setCurrentSlide(prev => prev + 1)}
              className="w-full text-center font-sans text-[13px] text-text-tertiary underline underline-offset-2 active:opacity-60"
            >
              {t('onboarding.personalizationSkip')}
            </button>
          </div>
        )}

        {currentSlide === SLIDES.length - 1 && (
          <div className="w-full mb-4 space-y-3">
            {/* Document buttons */}
            <div className="space-y-2 px-2">
              <button 
                onClick={() => setModalContent('terms')}
                className="w-full bg-linear-to-r from-[#E3EDF4] to-[#F4E6D6] rounded-xl p-3 flex items-center shadow-sm active:scale-98 transition-transform text-left"
              >
                <div className="w-9 h-9 bg-white rounded-lg flex items-center justify-center shadow-sm mr-3">
                  <FileText size={18} className="text-primary" />
                </div>
                <div className="flex-1">
                  <span className="font-sans font-medium text-[14px] text-text-primary block">
                    {t('profile.termsOfService')}
                  </span>
                </div>
              </button>

              <button 
                onClick={() => setModalContent('privacy')}
                className="w-full bg-linear-to-r from-[#EAF4FC] to-[#E3EDF4] rounded-xl p-3 flex items-center shadow-sm active:scale-98 transition-transform text-left"
              >
                <div className="w-9 h-9 bg-white rounded-lg flex items-center justify-center shadow-sm mr-3">
                  <ShieldCheck size={18} className="text-[#2A9D8F]" />
                </div>
                <div className="flex-1">
                  <span className="font-sans font-medium text-[14px] text-text-primary block">
                    {t('profile.privacyPolicy')}
                  </span>
                </div>
              </button>
            </div>

            {/* Checkboxes */}
            <div className="space-y-3 px-2">
              <label className="flex items-start space-x-3 cursor-pointer">
                <div className="relative flex items-center justify-center mt-0.5">
                  <input 
                    type="checkbox" 
                    className="peer sr-only"
                    checked={isTermsChecked}
                    onChange={(e) => setIsTermsChecked(e.target.checked)}
                  />
                  <div className="w-6 h-6 border-2 border-border-main rounded-md peer-checked:bg-primary peer-checked:border-primary transition-colors flex items-center justify-center">
                    <svg 
                      className={clsx("w-4 h-4 text-white transition-opacity", isTermsChecked ? "opacity-100" : "opacity-0")}
                      fill="none" 
                      viewBox="0 0 24 24" 
                      stroke="currentColor" 
                      strokeWidth={3}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                </div>
                <span className="font-sans text-[13px] text-text-secondary leading-snug">
                  {t('legal.acceptText')}
                </span>
              </label>

              <label className="flex items-start space-x-3 cursor-pointer">
                <div className="relative flex items-center justify-center mt-0.5">
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={isMedicalChecked}
                    onChange={(e) => setIsMedicalChecked(e.target.checked)}
                  />
                  <div className="w-6 h-6 border-2 border-border-main rounded-md peer-checked:bg-primary peer-checked:border-primary transition-colors flex items-center justify-center">
                    <svg
                      className={clsx("w-4 h-4 text-white transition-opacity", isMedicalChecked ? "opacity-100" : "opacity-0")}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={3}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                </div>
                <span className="font-sans text-[13px] text-text-secondary leading-snug">
                  {t('legal.acceptMedical')}
                </span>
              </label>

              <label className="flex items-start space-x-3 cursor-pointer">
                <div className="relative flex items-center justify-center mt-0.5">
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={isDataChecked}
                    onChange={(e) => setIsDataChecked(e.target.checked)}
                  />
                  <div className="w-6 h-6 border-2 border-border-main rounded-md peer-checked:bg-primary peer-checked:border-primary transition-colors flex items-center justify-center">
                    <svg
                      className={clsx("w-4 h-4 text-white transition-opacity", isDataChecked ? "opacity-100" : "opacity-0")}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={3}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                </div>
                <span className="font-sans text-[13px] text-text-secondary leading-snug">
                  {t('legal.acceptDataTransfer')}
                </span>
              </label>
            </div>
          </div>
        )}

          </div>
        </div>
      </div>

      {/* Sticky footer */}
      <div className="shrink-0 px-5 pt-3 pb-safe pb-6 bg-surface/90 backdrop-blur-sm border-t border-border-main/60 flex flex-col items-center">
        <div className="flex space-x-2 mb-4">
          {SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`${t('onboarding.next')} ${idx + 1}`}
              onClick={() => idx < currentSlide && setCurrentSlide(idx)}
              className={clsx(
                'h-1.5 rounded-full transition-all duration-300',
                idx === currentSlide ? 'w-5 bg-primary' : 'w-1.5 bg-border-main',
                idx < currentSlide && 'cursor-pointer',
              )}
            />
          ))}
        </div>

        <button
          onClick={handleNext}
          className={clsx(
            "w-full h-[52px] rounded-2xl font-sans font-semibold text-[16px] transition-all",
            currentSlide === SLIDES.length - 1 && !isReadyToContinue 
              ? "bg-border-main text-text-tertiary cursor-not-allowed" 
              : "bg-primary text-white active:scale-95"
          )}
        >
          {currentSlide === SLIDES.length - 1 ? t('onboarding.start') : t('onboarding.next')}
        </button>
      </div>

      {/* Legal Modals */}
      {modalContent && (
        <div className="fixed inset-0 z-50 bg-background flex flex-col">
          <div className="pt-safe flex justify-between items-center p-4 border-b border-border-main bg-surface shrink-0">
            <h2 className="font-sans font-semibold text-[16px] text-text-primary">
              {modalContent === 'privacy' ? t('profile.privacyPolicy') : t('profile.termsOfService')}
            </h2>
            <button onClick={() => setModalContent(null)} className="p-2 active:opacity-50">
              <X size={24} className="text-text-primary" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto pb-safe">
            <LegalDocument content={modalContent === 'privacy' ? PRIVACY_POLICY : TERMS_OF_SERVICE} />
          </div>
          <div className="p-4 border-t border-border-main bg-surface shrink-0 safe-area-bottom">
            <button 
              onClick={() => setModalContent(null)}
              className="w-full h-12 rounded-xl bg-primary text-white font-sans font-semibold text-[16px] active:scale-95 transition-transform"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

