import React, { useEffect, useState } from 'react';
import { LogIn, Cloud, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface GuestPromptProps {
  context?: 'history' | 'cosmeticbag' | 'diary' | 'profile' | 'general';
  onDismiss?: () => void;
  dismissible?: boolean;
}

const CONTEXT_KEYS: Record<string, { titleKey: string; bodyKey: string }> = {
  history: { titleKey: 'guestPrompt.historyTitle', bodyKey: 'guestPrompt.historyBody' },
  cosmeticbag: {
    titleKey: 'guestPrompt.cosmeticbagTitle',
    bodyKey: 'guestPrompt.cosmeticbagBody',
  },
  diary: { titleKey: 'guestPrompt.diaryTitle', bodyKey: 'guestPrompt.diaryBody' },
  profile: { titleKey: 'guestPrompt.profileTitle', bodyKey: 'guestPrompt.profileBody' },
  general: { titleKey: 'guestPrompt.generalTitle', bodyKey: 'guestPrompt.generalBody' },
};

export function GuestPrompt({
  context = 'general',
  onDismiss,
  dismissible = true,
}: GuestPromptProps) {
  const navigate = useNavigate();
  const { isAuthenticated, language } = useAppStore(
    useShallow((s) => ({
      isAuthenticated: s.isAuthenticated,
      language: s.profile?.language ?? 'ru',
    })),
  );
  const { t } = useTranslation(language);
  const keys = CONTEXT_KEYS[context] || CONTEXT_KEYS.general;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      setVisible(false);
      return;
    }

    const sessionKey = 'inci-guest-prompt-shown';
    const wasShown = sessionStorage.getItem(sessionKey) === '1';
    if (wasShown) {
      setVisible(false);
      return;
    }

    sessionStorage.setItem(sessionKey, '1');
    setVisible(true);
  }, [isAuthenticated]);

  if (isAuthenticated || !visible) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="border-border-main bg-surface-peach mx-5 mt-4 mb-2 overflow-hidden rounded-2xl border"
      >
        <div className="flex items-start gap-3 p-4">
          <div className="bg-primary/15 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <Cloud size={20} className="text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-text-primary font-sans text-[14px] leading-tight font-semibold">
              {t(keys.titleKey)}
            </h4>
            <p className="text-text-secondary mt-1 font-sans text-[12px] leading-relaxed">
              {t(keys.bodyKey)}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setVisible(false);
                  navigate('/login');
                }}
                className="bg-primary text-text-on-primary flex items-center gap-1.5 rounded-xl px-4 py-2 font-sans text-[13px] font-medium transition-opacity active:opacity-90"
              >
                <LogIn size={14} />
                {t('guestPrompt.signIn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVisible(false);
                  navigate('/register');
                }}
                className="border-border-main bg-surface text-text-secondary rounded-xl border px-4 py-2 font-sans text-[13px] font-medium transition-opacity active:opacity-80"
              >
                {t('guestPrompt.createAccount')}
              </button>
            </div>
          </div>
          {dismissible && onDismiss && (
            <button
              type="button"
              onClick={() => {
                setVisible(false);
                onDismiss();
              }}
              aria-label={String(t('common.close'))}
              className="hover:bg-primary/10 shrink-0 rounded-full p-1 transition-opacity active:opacity-60"
            >
              <X size={16} className="text-text-secondary" />
            </button>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
