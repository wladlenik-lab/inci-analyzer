import React, { useEffect, useState } from 'react';
import {
  Search,
  FileText,
  ShieldCheck,
  X,
  ChevronLeft,
  UserRound,
  Settings2,
  Droplets,
  FlaskConical,
} from 'lucide-react';
import { useAppStore } from '../store';
import { clsx } from 'clsx';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from '../i18n';
import { getLegalDocument } from '../constants/legal';
import { useDialogA11y } from '../hooks';
import {
  HairType,
  HairThickness,
  HairDensity,
  ScalpType,
  HairConcern,
  UserProfile,
} from '../types';

// Component to render legal document with proper formatting
function LegalDocument({ content }: { content: string }) {
  const sections = content.split('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━').filter(Boolean);

  return (
    <div className="space-y-6 p-5">
      {sections.map((section, index) => {
        const lines = section
          .trim()
          .split('\n')
          .filter((line) => line.trim());
        if (lines.length === 0) return null;

        const title = lines[0];
        const isMainTitle = !title.includes('.');
        const bodyLines = lines.slice(1);

        return (
          <div key={index} className={isMainTitle ? 'border-border-main border-b pb-4' : ''}>
            <h3
              className={clsx(
                'text-text-primary mb-3 font-sans font-semibold',
                isMainTitle ? 'text-[18px]' : 'text-[15px]',
              )}
            >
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
                        <span className="text-text-secondary font-sans text-[14px] leading-relaxed">
                          {line.trim().substring(1).trim()}
                        </span>
                      </div>
                    );
                  }

                  if (isNumbered) {
                    return (
                      <p
                        key={lineIndex}
                        className="text-text-secondary pl-2 font-sans text-[14px] leading-relaxed"
                      >
                        <span className="text-text-primary font-medium">{line.trim()}</span>
                      </p>
                    );
                  }

                  return (
                    <p
                      key={lineIndex}
                      className="text-text-secondary font-sans text-[14px] leading-relaxed"
                    >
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

// UI-02: ключи в нижнем регистре — канонический CurlType профиля ('2a'..'4c').
// Раньше онбординг писал '2A'..'4C', и профиль/разбор не узнавали свой тип.
const CURL_TYPE_KEYS = ['2a', '2b', '2c', '3a', '3b', '3c', '4a', '4b', '4c'] as const;

export function OnboardingScreen() {
  const { completeOnboarding, profile, updateProfile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [modalContent, setModalContent] = useState<'privacy' | 'terms' | null>(null);
  const legalDialogRef = useDialogA11y<HTMLDivElement>(!!modalContent, () => setModalContent(null));
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [allergenInput, setAllergenInput] = useState('');

  // Hair Profile
  const [hairType, setHairType] = useState<HairType>('straight');
  const [hairThickness, setHairThickness] = useState<HairThickness>('medium');
  const [hairDensity, setHairDensity] = useState<HairDensity>('normal');
  const [scalpType, setScalpType] = useState<ScalpType>('normal');
  const [curlType, setCurlType] = useState<string | undefined>(undefined);
  const [selectedHairConcerns, setSelectedHairConcerns] = useState<HairConcern[]>([]);
  const [isColorTreated, setIsColorTreated] = useState(false);
  const [isMiniOnboarding, setIsMiniOnboarding] = useState(false);

  // Явные согласия на финальном экране (вернули блокирующие чекбоксы:
  // неявное согласие пользователи просто не замечали).
  const [consentDocs, setConsentDocs] = useState(false);
  const [consentMedical, setConsentMedical] = useState(false);
  const [consentData, setConsentData] = useState(false);

  const slides = t('onboarding.slides') as unknown as { title: string; subtitle: string }[];
  const SLIDES = [
    { icon: Search, ...slides[0] },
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
      icon: Droplets,
      title: t('onboarding.personalizationHairTitle'),
      subtitle: t('onboarding.hairSlideSubtitle'),
    },
    {
      icon: Droplets,
      title: t('profile.hairConcerns'),
      subtitle: t('onboarding.hairConcernsSubtitle'),
    },
    { icon: FlaskConical, ...slides[1] },
    { icon: ShieldCheck, ...slides[3] },
  ];

  const PERSONALIZATION_SLIDE = 2;
  const HAIR_SLIDE = 3;
  const HAIR_CONCERNS_SLIDE = 4;

  // UI-02: «Пропустить» на ранних слайдах не должен записывать хардкодные
  // дефолты волос ('straight'/'medium'/'normal') в профиль — человек их не
  // выбирал. Поля волос сохраняем только если слайд волос был показан.
  const [hairVisited, setHairVisited] = useState(false);
  useEffect(() => {
    if (currentSlide >= HAIR_SLIDE) setHairVisited(true);
  }, [currentSlide]);

  const savePersonalization = () => {
    const concerns = selectedGoals
      .map((g) => GOAL_KEYS.find((k) => k.key === g)?.concern)
      .filter(Boolean) as string[];
    const allergens = allergenInput.trim()
      ? allergenInput
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean)
      : undefined;
    updateProfile({
      concerns,
      ...(allergens ? { allergies: allergens } : {}),
      ...(hairVisited
        ? {
            hairType,
            hairThickness,
            hairDensity,
            scalpType,
            curlType: curlType as UserProfile['curlType'],
            hairConcerns: selectedHairConcerns,
            colorTreated: isColorTreated,
          }
        : {}),
    });
  };

  const handleNext = () => {
    // Сохраняем выбор при любом выходе с формы-слайдов — иначе данные,
    // заполненные на слайде, терялись при переходе дальше.
    if (
      currentSlide === PERSONALIZATION_SLIDE ||
      currentSlide === HAIR_SLIDE ||
      currentSlide === HAIR_CONCERNS_SLIDE
    ) {
      savePersonalization();
    }
    if (currentSlide === SLIDES.length - 1) {
      // Явное согласие: без всех трёх галочек не завершаем.
      if (!consentDocs || !consentMedical || !consentData) {
        addToast(t('legal.acceptTermsAlert'), 'warning');
        return;
      }
      completeOnboarding();
    } else if (currentSlide === HAIR_CONCERNS_SLIDE && isMiniOnboarding) {
      setCurrentSlide(SLIDES.length - 1);
    } else {
      setCurrentSlide((prev) => prev + 1);
    }
  };

  const SlideIcon = SLIDES[currentSlide].icon;
  const isFormSlide =
    currentSlide === PERSONALIZATION_SLIDE ||
    currentSlide === HAIR_SLIDE ||
    currentSlide === HAIR_CONCERNS_SLIDE ||
    currentSlide === SLIDES.length - 1;

  return (
    <div className="bg-background relative flex h-full flex-col">
      {/* Top bar: back / skip */}
      <div className="pt-safe relative h-12 shrink-0">
        {currentSlide > 0 && (
          <button
            type="button"
            onClick={() => setCurrentSlide((prev) => prev - 1)}
            className="text-text-tertiary absolute top-1/2 left-2 flex min-h-11 -translate-y-1/2 items-center space-x-1 px-3 py-2 font-sans text-sm active:opacity-60"
          >
            <ChevronLeft size={16} />
            <span>{t('onboarding.back')}</span>
          </button>
        )}
        {currentSlide < SLIDES.length - 1 && (
          <button
            type="button"
            onClick={() => {
              // То, что уже выбрано на пройденных слайдах, не должно теряться.
              savePersonalization();
              setCurrentSlide(SLIDES.length - 1);
            }}
            className="text-text-tertiary absolute top-1/2 right-2 flex min-h-11 -translate-y-1/2 items-center px-3 py-2 font-sans text-sm active:opacity-60"
          >
            {t('onboarding.skip')}
          </button>
        )}
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-6">
        <div
          className={clsx(
            'mx-auto flex min-h-full w-full max-w-5xl flex-col',
            isFormSlide
              ? 'lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-4'
              : 'justify-center lg:mx-auto lg:my-auto lg:max-w-xl',
          )}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSlide}
              initial={{ opacity: 0, scale: 0.96, x: 30 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.96, x: -30 }}
              transition={{ duration: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
              className={clsx(
                'flex flex-col items-center text-center',
                isFormSlide
                  ? 'lg:col-span-5 lg:items-start lg:text-left'
                  : 'lg:bg-surface lg:border-border-light lg:rounded-3xl lg:border lg:p-10 lg:shadow-sm',
              )}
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
                  'text-text-primary font-serif leading-tight font-bold',
                  isFormSlide ? 'mb-2 text-[22px] lg:text-[28px]' : 'mb-4 text-[26px]',
                )}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.07, duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
              >
                {SLIDES[currentSlide].title}
              </motion.h1>
              <motion.p
                className={clsx(
                  'text-text-secondary font-sans whitespace-pre-line',
                  isFormSlide ? 'mb-5 text-[14px] lg:mb-0 lg:text-[15px]' : 'text-[15px]',
                )}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
              >
                {SLIDES[currentSlide].subtitle}
              </motion.p>
            </motion.div>
          </AnimatePresence>

          <div
            className={clsx(
              'w-full pb-6',
              isFormSlide
                ? 'lg:bg-surface lg:border-border-light lg:col-span-7 lg:max-h-[calc(100dvh-13rem)] lg:overflow-y-auto lg:rounded-3xl lg:border lg:p-6 lg:shadow-sm'
                : 'lg:mt-4 lg:pb-0',
            )}
          >
            {currentSlide === 0 && (
              <button
                type="button"
                onClick={() => {
                  setIsMiniOnboarding(true);
                  setCurrentSlide(PERSONALIZATION_SLIDE);
                }}
                className="border-border-main bg-surface text-text-secondary mb-3 h-11 w-full rounded-xl border font-sans text-[14px] font-medium active:opacity-80"
              >
                {t('onboarding.guestMode')}
              </button>
            )}

            {currentSlide === PERSONALIZATION_SLIDE && (
              <div className="mb-4 w-full space-y-4">
                {/* Skin type */}
                <div>
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('onboarding.personalizationSkinType')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SKIN_TYPE_KEYS.map((st) => {
                      const active = profile.skinType === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updateProfile({ skinType: st as UserProfile['skinType'] })}
                          className={clsx(
                            'rounded-full border px-3 py-1.5 font-sans text-[13px] transition-colors',
                            active
                              ? 'bg-primary border-primary text-text-on-primary'
                              : 'bg-surface border-border-main text-text-secondary',
                          )}
                          aria-pressed={active}
                        >
                          {(t('profile.skinTypes') as unknown as Record<string, string>)[st] ?? st}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sensitivity */}
                <div>
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('profile.sensitivity')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(['low', 'medium', 'high'] as const).map((sv) => {
                      const active = profile.sensitivity === sv;
                      return (
                        <button
                          key={sv}
                          type="button"
                          onClick={() => updateProfile({ sensitivity: sv })}
                          className={clsx(
                            'rounded-full border px-3 py-1.5 font-sans text-[13px] transition-colors',
                            active
                              ? 'bg-primary border-primary text-text-on-primary'
                              : 'bg-surface border-border-main text-text-secondary',
                          )}
                          aria-pressed={active}
                        >
                          {(t('profile.sensitivities') as unknown as Record<string, string>)[sv] ??
                            sv}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Goals */}
                <div>
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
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
                            setSelectedGoals((prev) =>
                              active ? prev.filter((g) => g !== key) : [...prev, key],
                            )
                          }
                          className={clsx(
                            'rounded-full border px-3 py-1.5 font-sans text-[13px] transition-colors',
                            active
                              ? 'bg-primary border-primary text-text-on-primary'
                              : 'bg-surface border-border-main text-text-secondary',
                          )}
                          aria-pressed={active}
                        >
                          {t(labelKey)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Pregnancy toggle */}
                <div className="bg-primary/5 border-primary/20 flex items-center justify-between rounded-2xl border px-4 py-4 shadow-sm">
                  <div className="flex-1 pr-4 text-left">
                    <p className="text-primary flex items-center gap-2 font-sans text-[14px] font-bold">
                      <motion.span
                        animate={{ scale: [1, 1.2, 1] }}
                        transition={{ duration: 2, repeat: Infinity }}
                      >
                        🤰
                      </motion.span>
                      {t('onboarding.personalizationPregnancy')}
                    </p>
                    <p className="text-text-tertiary mt-0.5 font-sans text-[11px] leading-tight">
                      {t('onboarding.personalizationPregnancySub')}
                    </p>
                  </div>
                  <label className="relative inline-flex shrink-0 cursor-pointer items-center">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={!!profile.pregnancy}
                      onChange={(e) => updateProfile({ pregnancy: e.target.checked })}
                    />
                    <div className="peer peer-checked:bg-primary h-6.5 w-12 rounded-full bg-gray-200 shadow-inner after:absolute after:top-0.75 after:left-0.75 after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white" />
                  </label>
                </div>

                {/* Allergen input */}
                <div>
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('onboarding.personalizationAllergens')}
                  </p>
                  <input
                    type="text"
                    value={allergenInput}
                    onChange={(e) => setAllergenInput(e.target.value)}
                    placeholder={t('onboarding.personalizationAllergenPlaceholder')}
                    className="border-border-main bg-background text-text-primary placeholder:text-text-tertiary focus:border-primary h-10 w-full rounded-xl border px-3 font-sans text-[13px] outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    // «Пропустить шаг» тоже обязан сохранить уже выбранное на слайде.
                    savePersonalization();
                    setCurrentSlide((prev) => prev + 1);
                  }}
                  className="text-text-tertiary w-full text-center font-sans text-[13px] underline underline-offset-2 active:opacity-60"
                >
                  {t('onboarding.personalizationSkip')}
                </button>
              </div>
            )}

            {currentSlide === HAIR_SLIDE && (
              <div className="mb-4 w-full space-y-4">
                {/* Hair type */}
                <div>
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('onboarding.personalizationHairType')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {['straight', 'wavy', 'curly', 'coily'].map((ht) => {
                      const active = hairType === ht;
                      return (
                        <button
                          key={ht}
                          type="button"
                          onClick={() => setHairType(ht as HairType)}
                          className={clsx(
                            'rounded-full border px-3 py-1.5 font-sans text-[13px] transition-colors',
                            active
                              ? 'bg-primary border-primary text-text-on-primary'
                              : 'bg-surface border-border-main text-text-secondary',
                          )}
                          aria-pressed={active}
                        >
                          {(t('profile.hairTypes') as unknown as Record<string, string>)[ht] ?? ht}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Thickness */}
                <div>
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('onboarding.personalizationHairThickness')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {['fine', 'medium', 'thick'].map((th) => {
                      const active = hairThickness === th;
                      return (
                        <button
                          key={th}
                          type="button"
                          onClick={() => setHairThickness(th as HairThickness)}
                          className={clsx(
                            'rounded-full border px-3 py-1.5 font-sans text-[13px] transition-colors',
                            active
                              ? 'bg-primary border-primary text-text-on-primary'
                              : 'bg-surface border-border-main text-text-secondary',
                          )}
                          aria-pressed={active}
                        >
                          {(t('profile.hairThicknessOptions') as unknown as Record<string, string>)[
                            th
                          ] ?? th}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Density */}
                <div>
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('profile.hairDensity')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {HAIR_DENSITY_KEYS.map((hd) => {
                      const active = hairDensity === hd;
                      return (
                        <button
                          key={hd}
                          type="button"
                          onClick={() => setHairDensity(hd as HairDensity)}
                          className={clsx(
                            'rounded-full border px-3 py-1.5 font-sans text-[13px] transition-colors',
                            active
                              ? 'bg-primary border-primary text-text-on-primary'
                              : 'bg-surface border-border-main text-text-secondary',
                          )}
                          aria-pressed={active}
                        >
                          {(t('profile.hairDensityOptions') as unknown as Record<string, string>)[
                            hd
                          ] ?? hd}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Scalp type */}
                <div>
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('onboarding.personalizationScalpType')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {['dry', 'oily', 'normal', 'sensitive', 'dandruff'].map((st) => {
                      const active = scalpType === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setScalpType(st as ScalpType)}
                          className={clsx(
                            'rounded-full border px-3 py-1.5 font-sans text-[13px] transition-colors',
                            active
                              ? 'bg-primary border-primary text-text-on-primary'
                              : 'bg-surface border-border-main text-text-secondary',
                          )}
                          aria-pressed={active}
                        >
                          {(t('profile.scalpTypeOptions') as unknown as Record<string, string>)[
                            st
                          ] ?? st}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Пористость волос со страницы онбординга убрана: этот параметр
                    больше нигде не участвует ни в разборе, ни в подборе. */}

                {/* Curl type for wavy/curly/coily */}
                {['wavy', 'curly', 'coily'].includes(hairType) && (
                  <div>
                    <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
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
                              'rounded-lg border px-2.5 py-1.5 font-sans text-[12px] transition-colors',
                              active
                                ? 'bg-primary border-primary text-text-on-primary'
                                : 'bg-surface border-border-main text-text-secondary',
                            )}
                          >
                            {ct.toUpperCase()}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Color treated toggle */}
                <div className="bg-surface border-border-main flex items-center justify-between rounded-xl border px-4 py-3">
                  <div>
                    <p className="text-text-primary font-sans text-[14px] font-medium">
                      {t('onboarding.personalizationColorTreated')}
                    </p>
                  </div>
                  <label className="relative ml-3 inline-flex shrink-0 cursor-pointer items-center">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={isColorTreated}
                      onChange={(e) => setIsColorTreated(e.target.checked)}
                    />
                    <div className="peer peer-checked:bg-primary bg-border-main h-6 w-11 rounded-full after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white" />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    // «Пропустить шаг» тоже обязан сохранить уже выбранное на слайде.
                    savePersonalization();
                    setCurrentSlide((prev) => prev + 1);
                  }}
                  className="text-text-tertiary w-full text-center font-sans text-[13px] underline underline-offset-2 active:opacity-60"
                >
                  {t('onboarding.personalizationSkip')}
                </button>
              </div>
            )}

            {currentSlide === HAIR_CONCERNS_SLIDE && (
              <div className="mb-4 w-full space-y-4">
                <div>
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-semibold tracking-wide uppercase">
                    {t('profile.hairConcerns')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {HAIR_CONCERN_KEYS.map((key) => {
                      const active = selectedHairConcerns.includes(key);
                      const hairConcernLabels = t('profile.hairConcernsList') as unknown as Record<
                        string,
                        string
                      >;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setSelectedHairConcerns((prev) =>
                              active ? prev.filter((g) => g !== key) : [...prev, key],
                            )
                          }
                          className={clsx(
                            'rounded-full border px-3 py-1.5 font-sans text-[13px] transition-colors',
                            active
                              ? 'bg-primary border-primary text-text-on-primary'
                              : 'bg-surface border-border-main text-text-secondary',
                          )}
                          aria-pressed={active}
                        >
                          {hairConcernLabels[key] ?? key}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Strict mode toggle for hair/skin */}
                <div className="bg-surface border-border-main flex items-center justify-between rounded-xl border px-4 py-3">
                  <div>
                    <p className="text-text-primary font-sans text-[14px] font-medium">
                      {t('profile.strictMode')}
                    </p>
                    <p className="text-text-tertiary font-sans text-[12px]">
                      {t('onboarding.strictModeHairSub')}
                    </p>
                  </div>
                  <label className="relative ml-3 inline-flex shrink-0 cursor-pointer items-center">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={!!profile.strictMode}
                      onChange={(e) => updateProfile({ strictMode: e.target.checked })}
                    />
                    <div className="peer peer-checked:bg-primary bg-border-main h-6 w-11 rounded-full after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white" />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    // «Пропустить шаг» тоже обязан сохранить уже выбранное на слайде.
                    savePersonalization();
                    setCurrentSlide((prev) => prev + 1);
                  }}
                  className="text-text-tertiary w-full text-center font-sans text-[13px] underline underline-offset-2 active:opacity-60"
                >
                  {t('onboarding.personalizationSkip')}
                </button>
              </div>
            )}

            {currentSlide === SLIDES.length - 1 && (
              <div className="mb-10 w-full space-y-3">
                {/* Document buttons */}
                <div className="space-y-2 px-2">
                  <button
                    type="button"
                    onClick={() => setModalContent('terms')}
                    className="bg-surface-peach border-border-main flex w-full items-center rounded-xl border p-3 text-left shadow-sm transition-transform active:scale-98"
                  >
                    <div className="bg-surface mr-3 flex h-9 w-9 items-center justify-center rounded-lg shadow-sm">
                      <FileText size={18} className="text-primary" />
                    </div>
                    <div className="flex-1">
                      <span className="text-text-primary block font-sans text-[14px] font-medium">
                        {t('profile.termsOfService')}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalContent('privacy')}
                    className="bg-surface-blue border-border-main flex w-full items-center rounded-xl border p-3 text-left shadow-sm transition-transform active:scale-98"
                  >
                    <div className="bg-surface mr-3 flex h-9 w-9 items-center justify-center rounded-lg shadow-sm">
                      <ShieldCheck size={18} className="text-primary" />
                    </div>
                    <div className="flex-1">
                      <span className="text-text-primary block font-sans text-[14px] font-medium">
                        {t('profile.privacyPolicy')}
                      </span>
                    </div>
                  </button>
                </div>

                {/* Явные согласия (вернули блокирующие чекбоксы — неявное
                согласие пользователи не замечали). */}
                <div className="space-y-2 px-2">
                  {(
                    [
                      { key: 'acceptText', value: consentDocs, set: setConsentDocs },
                      { key: 'acceptMedical', value: consentMedical, set: setConsentMedical },
                      { key: 'acceptDataTransfer', value: consentData, set: setConsentData },
                    ] as const
                  ).map(({ key, value, set }) => (
                    <label
                      key={key}
                      className="bg-surface border-border-main flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3"
                    >
                      <input
                        type="checkbox"
                        checked={value}
                        onChange={(e) => set(e.target.checked)}
                        className="accent-primary mt-0.5 h-4 w-4 shrink-0"
                      />
                      <span className="text-text-secondary font-sans text-[12px] leading-relaxed">
                        {t(`legal.${key}`)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticky footer */}
      <div className="pb-safe bg-surface/90 border-border-main/60 flex shrink-0 flex-col items-center border-t px-5 pt-3 pb-6 backdrop-blur-sm">
        <div className="mb-3 flex items-center gap-1">
          {SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={t('onboarding.stepAria', { current: idx + 1, total: SLIDES.length })}
              onClick={() => idx < currentSlide && setCurrentSlide(idx)}
              className={clsx(
                'flex min-h-6 min-w-6 items-center justify-center',
                idx < currentSlide && 'cursor-pointer',
              )}
            >
              <span
                className={clsx(
                  'h-1.5 rounded-full transition-all duration-300',
                  idx === currentSlide ? 'bg-primary w-5' : 'bg-border-main w-1.5',
                )}
              />
            </button>
          ))}
        </div>

        <button
          onClick={handleNext}
          className="bg-primary text-text-on-primary h-13 w-full max-w-md rounded-2xl font-sans text-[16px] font-semibold transition-all active:scale-95"
        >
          {currentSlide === SLIDES.length - 1 ? t('onboarding.start') : t('onboarding.next')}
        </button>
      </div>

      {/* Legal Modals */}
      {modalContent && (
        <div
          ref={legalDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={
            modalContent === 'privacy' ? t('profile.privacyPolicy') : t('profile.termsOfService')
          }
          tabIndex={-1}
          className="bg-background fixed inset-0 z-[70] flex flex-col outline-none"
        >
          <div className="pt-safe border-border-main bg-surface flex shrink-0 items-center justify-between border-b p-4">
            <h2 className="text-text-primary font-sans text-[16px] font-semibold">
              {modalContent === 'privacy'
                ? t('profile.privacyPolicy')
                : t('profile.termsOfService')}
            </h2>
            <button
              type="button"
              onClick={() => setModalContent(null)}
              aria-label={t('common.close')}
              className="p-2 active:opacity-50"
            >
              <X size={24} className="text-text-primary" />
            </button>
          </div>
          <div className="pb-safe flex-1 overflow-y-auto">
            <LegalDocument content={getLegalDocument(modalContent, profile.language)} />
          </div>
          <div className="border-border-main bg-surface safe-area-bottom shrink-0 border-t p-4">
            <button
              onClick={() => setModalContent(null)}
              className="bg-primary text-text-on-primary h-12 w-full rounded-xl font-sans text-[16px] font-semibold transition-transform active:scale-95"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
