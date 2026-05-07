import React, { useState } from 'react';
import { X, FileText, ShieldCheck } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { CURRENT_PRIVACY_VERSION, PRIVACY_POLICY, TERMS_OF_SERVICE } from '../constants/legal';
import { clsx } from 'clsx';
import { useTranslation } from '../i18n';

// Component to render legal document with proper formatting
function LegalDocument({ content }: { content: string }) {
  // Parse sections based on the separator pattern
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

export function LegalAcceptanceScreen() {
  const { acceptPrivacyPolicy, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [isTermsChecked, setIsTermsChecked] = useState(false);
  const [isMedicalChecked, setIsMedicalChecked] = useState(false);
  const [isDataChecked, setIsDataChecked] = useState(false);
  const [modalContent, setModalContent] = useState<'privacy' | 'terms' | null>(null);
  const isReadyToContinue = isTermsChecked && isMedicalChecked && isDataChecked;

  const handleAccept = () => {
    if (isReadyToContinue) {
      acceptPrivacyPolicy(CURRENT_PRIVACY_VERSION);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-background relative min-h-screen-safe">
      <div className="flex-1 flex flex-col justify-center px-6 pb-10">
        <div className="w-16 h-16 bg-primary-light rounded-2xl flex items-center justify-center mb-6">
          <ShieldCheck size={32} className="text-primary" />
        </div>
        
        <h1 className="font-serif font-bold text-[28px] text-text-primary leading-tight mb-3">
          {t('legal.title')}
        </h1>
        <p className="font-sans text-[15px] text-text-secondary mb-8 leading-relaxed">
          {t('legal.subtitle')}
        </p>

        <div className="space-y-3 mb-8">
          <button 
            onClick={() => setModalContent('terms')}
            className="w-full bg-gradient-to-r from-[#E3EDF4] to-[#F4E6D6] rounded-2xl p-4 flex items-center shadow-sm active:scale-98 transition-transform text-left group"
          >
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm mr-4 group-hover:scale-105 transition-transform">
              <FileText size={20} className="text-primary" />
            </div>
            <div className="flex-1">
              <span className="font-sans font-semibold text-[15px] text-text-primary block">
                {t('profile.termsOfService')}
              </span>
              <span className="font-sans text-[12px] text-text-tertiary">{t('legal.tapToRead')}</span>
            </div>
            <div className="w-8 h-8 rounded-full bg-white/50 flex items-center justify-center">
              <span className="text-text-secondary">→</span>
            </div>
          </button>

          <button 
            onClick={() => setModalContent('privacy')}
            className="w-full bg-gradient-to-r from-[#EAF4FC] to-[#E3EDF4] rounded-2xl p-4 flex items-center shadow-sm active:scale-98 transition-transform text-left group"
          >
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm mr-4 group-hover:scale-105 transition-transform">
              <ShieldCheck size={20} className="text-[#4A90E2]" />
            </div>
            <div className="flex-1">
              <span className="font-sans font-semibold text-[15px] text-text-primary block">
                {t('profile.privacyPolicy')}
              </span>
              <span className="font-sans text-[12px] text-text-tertiary">{t('legal.tapToRead')}</span>
            </div>
            <div className="w-8 h-8 rounded-full bg-white/50 flex items-center justify-center">
              <span className="text-text-secondary">→</span>
            </div>
          </button>
        </div>

        <div className="space-y-3 mb-8">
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
          <span className="font-sans text-[14px] text-text-secondary leading-snug">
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
          <span className="font-sans text-[14px] text-text-secondary leading-snug">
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
          <span className="font-sans text-[14px] text-text-secondary leading-snug">
            {t('legal.acceptDataTransfer')}
          </span>
        </label>
        </div>

        <button
          onClick={handleAccept}
          disabled={!isReadyToContinue}
          className={clsx(
            "w-full h-14 rounded-2xl font-sans font-semibold text-[16px] transition-all",
            isReadyToContinue
              ? "bg-primary text-white active:scale-95 shadow-md" 
              : "bg-border-main text-text-tertiary"
          )}
        >
          {t('legal.continue')}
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
