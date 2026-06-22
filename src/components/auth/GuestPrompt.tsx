import React, { useEffect, useState } from 'react';
import { LogIn, Cloud, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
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

export function GuestPrompt({ context = 'general', onDismiss, dismissible = true }: GuestPromptProps) {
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
        className="mx-5 mt-4 mb-2 rounded-2xl overflow-hidden border border-[#E8D5C1] bg-gradient-to-br from-[#FDF6F0] to-[#F4E6D6]"
      >
        <div className="p-4 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#2A9D8F]/20 flex items-center justify-center shrink-0">
            <Cloud size={20} className="text-[#1E7268]" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-sans font-semibold text-[14px] text-[#5C4033] leading-tight">
              {copy.title}
            </h4>
            <p className="font-sans text-[12px] text-[#8B7355] mt-1 leading-relaxed">
              {copy.body}
            </p>
            <div className="flex items-center gap-2 mt-3">
              <button
                onClick={() => {
                  setVisible(false);
                  navigate('/login');
                }}
                className="px-4 py-2 bg-[#2A9D8F] text-white rounded-xl font-sans text-[13px] font-medium active:opacity-90 transition-opacity flex items-center gap-1.5"
              >
                <LogIn size={14} />
                Войти
              </button>
              <button
                onClick={() => {
                  setVisible(false);
                  navigate('/register');
                }}
                className="px-4 py-2 bg-white/80 text-[#8B7355] border border-[#E8D5C1] rounded-xl font-sans text-[13px] font-medium active:opacity-80 transition-opacity"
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
              className="p-1 rounded-full hover:bg-[#2A9D8F]/10 active:opacity-60 transition-opacity shrink-0"
            >
              <X size={16} className="text-[#1E7268]" />
            </button>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}


