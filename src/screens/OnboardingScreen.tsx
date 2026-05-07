import React, { useState } from 'react';
import { Search, BookOpen, CheckSquare, FileText, ShieldCheck, X, ChevronLeft } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { clsx } from 'clsx';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from '../i18n';
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '../constants/legal';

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

export function OnboardingScreen() {
  const { completeOnboarding, profile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isTermsChecked, setIsTermsChecked] = useState(false);
  const [isMedicalChecked, setIsMedicalChecked] = useState(false);
  const [isDataChecked, setIsDataChecked] = useState(false);
  const [modalContent, setModalContent] = useState<'privacy' | 'terms' | null>(null);
  const isReadyToContinue = isTermsChecked && isMedicalChecked && isDataChecked;

  const SLIDES = [
    { icon: Search, ...t('onboarding.slides')[0] },
    { icon: BookOpen, ...t('onboarding.slides')[1] },
    { icon: CheckSquare, ...t('onboarding.slides')[2] },
    { icon: ShieldCheck, ...t('onboarding.slides')[3] },
  ];

  const handleNext = () => {
    if (currentSlide === SLIDES.length - 1) {
      // Last slide - check terms and complete
      if (isReadyToContinue) {
        completeOnboarding();
      } else {
        addToast(t('onboarding.acceptTermsAlert'), 'warning');
      }
    } else {
      setCurrentSlide(prev => prev + 1);
    }
  };

  const SlideIcon = SLIDES[currentSlide].icon;

  return (
    <div className="flex flex-col h-full bg-background relative">
      {currentSlide > 0 && (
        <button 
          onClick={() => setCurrentSlide(prev => prev - 1)}
          className="absolute top-safe pt-4 left-4 text-text-tertiary font-sans text-sm z-10 flex items-center space-x-1"
        >
          <ChevronLeft size={16} />
          <span>Назад</span>
        </button>
      )}
      {currentSlide < SLIDES.length - 1 && (
        <button 
          onClick={() => setCurrentSlide(SLIDES.length - 1)}
          className="absolute top-safe pt-4 right-4 text-text-tertiary font-sans text-sm z-10"
        >
          {t('onboarding.skip')}
        </button>
      )}

      <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide}
            initial={{ opacity: 0, scale: 0.92, x: 40 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.92, x: -40 }}
            transition={{
              duration: 0.35,
              ease: [0.25, 0.1, 0.25, 1]
            }}
            className="flex flex-col items-center"
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
            >
              <SlideIcon size={80} className="text-primary mb-8" />
            </motion.div>
            <motion.h1
              className="font-serif font-bold text-[26px] text-text-primary mb-4 leading-tight"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08, duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
            >
              {SLIDES[currentSlide].title}
            </motion.h1>
            <motion.p
              className="font-sans text-[15px] text-text-secondary whitespace-pre-line"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.11, duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
            >
              {SLIDES[currentSlide].subtitle}
            </motion.p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="pb-safe pb-8 px-4 flex flex-col items-center">
        {currentSlide === SLIDES.length - 1 && (
          <div className="w-full mb-4 space-y-3">
            {/* Document buttons */}
            <div className="space-y-2 px-2">
              <button 
                onClick={() => setModalContent('terms')}
                className="w-full bg-gradient-to-r from-[#E3EDF4] to-[#F4E6D6] rounded-xl p-3 flex items-center shadow-sm active:scale-98 transition-transform text-left"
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
                className="w-full bg-gradient-to-r from-[#EAF4FC] to-[#E3EDF4] rounded-xl p-3 flex items-center shadow-sm active:scale-98 transition-transform text-left"
              >
                <div className="w-9 h-9 bg-white rounded-lg flex items-center justify-center shadow-sm mr-3">
                  <ShieldCheck size={18} className="text-[#4A90E2]" />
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

        <div className="flex space-x-2 mb-6">
          {SLIDES.map((_, idx) => (
            <div
              key={idx}
              className={clsx(
                'h-1.5 rounded-full transition-all duration-300',
                idx === currentSlide ? 'w-5 bg-primary' : 'w-1.5 bg-border-main'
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
          {t('onboarding.next')}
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
