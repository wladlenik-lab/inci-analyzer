import React, { useEffect, useState } from 'react';
import { LogIn, Cloud, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '../../store';

interface GuestPromptProps {
  context?: 'history' | 'cosmeticbag' | 'diary' | 'profile' | 'general';
  onDismiss?: () => void;
  dismissible?: boolean;
}

const CONTEXT_COPY: Record<string, { title: string; body: string }> = {
  history: {
    title: 'Сохраняйте историю анализов',
    body: 'Ваши анализы хранятся локально на устройстве. Войдите, чтобы не потерять данные при смене телефона.',
  },
  cosmeticbag: {
    title: 'Синхронизируйте косметичку',
    body: 'Ваша косметичка сохраняется здесь. Авторизуйтесь для доступа с любого устройства.',
  },
  diary: {
    title: 'Сохраняйте записи дневника',
    body: 'Записи о состоянии кожи хранятся локально. Войдите для облачного бэкапа.',
  },
  profile: {
    title: 'Войдите в аккаунт',
    body: 'Получите доступ ко всем функциям: синхронизация, Premium, персональные настройки.',
  },
  general: {
    title: 'Войдите для синхронизации',
    body: 'Ваши данные хранятся локально. Авторизуйтесь, чтобы не потерять их.',
  },
};

export function GuestPrompt({
  context = 'general',
  onDismiss,
  dismissible = true,
}: GuestPromptProps) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAppStore();
  const copy = CONTEXT_COPY[context] || CONTEXT_COPY.general;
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
        className="mx-5 mt-4 mb-2 overflow-hidden rounded-2xl border border-[#E8D5C1] bg-linear-to-br from-[#FDF6F0] to-[#F4E6D6]"
      >
        <div className="flex items-start gap-3 p-4">
          <div className="bg-primary/20 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <Cloud size={20} className="text-primary-dark" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-sans text-[14px] leading-tight font-semibold text-[#5C4033]">
              {copy.title}
            </h4>
            <p className="mt-1 font-sans text-[12px] leading-relaxed text-[#8B7355]">{copy.body}</p>
            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={() => {
                  setVisible(false);
                  navigate('/login');
                }}
                className="bg-primary flex items-center gap-1.5 rounded-xl px-4 py-2 font-sans text-[13px] font-medium text-white transition-opacity active:opacity-90"
              >
                <LogIn size={14} />
                Войти
              </button>
              <button
                onClick={() => {
                  setVisible(false);
                  navigate('/register');
                }}
                className="rounded-xl border border-[#E8D5C1] bg-white/80 px-4 py-2 font-sans text-[13px] font-medium text-[#8B7355] transition-opacity active:opacity-80"
              >
                Создать аккаунт
              </button>
            </div>
          </div>
          {dismissible && onDismiss && (
            <button
              onClick={() => {
                setVisible(false);
                onDismiss();
              }}
              className="hover:bg-primary/10 shrink-0 rounded-full p-1 transition-opacity active:opacity-60"
            >
              <X size={16} className="text-primary-dark" />
            </button>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
