import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Info, CheckCircle, AlertTriangle, XCircle } from 'lucide-react';
import { clsx } from 'clsx';

export type ToastType = 'info' | 'success' | 'warning' | 'error';

interface ToastProps {
  message: string;
  isVisible: boolean;
  onClose: () => void;
  duration?: number;
  type?: ToastType;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function Toast({
  message,
  isVisible,
  onClose,
  duration = 3000,
  type = 'info',
  action,
}: ToastProps) {
  // Кнопка «Вернуть» — не повод висеть вечно: прежде такая плашка не закрывалась
  // сама и ездила за человеком по всем экранам. Время идёт и без нажатия.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  const shownFor = action ? Math.max(duration, 5000) : duration;
  useEffect(() => {
    if (!isVisible) return;
    const timer = setTimeout(() => close.current(), shownFor);
    return () => clearTimeout(timer);
  }, [isVisible, shownFor]);

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle size={18} aria-hidden="true" className="mr-3 shrink-0 text-white" />;
      case 'warning':
        return <AlertTriangle size={18} aria-hidden="true" className="mr-3 shrink-0 text-white" />;
      case 'error':
        return <XCircle size={18} aria-hidden="true" className="mr-3 shrink-0 text-white" />;
      default:
        return <Info size={18} aria-hidden="true" className="mr-3 shrink-0 text-sky-300" />;
    }
  };

  /* Dedicated high-contrast surfaces (>= 5.1:1 with white text in both light & dark modes). */
  const getBgColor = () => {
    switch (type) {
      case 'success':
        return 'bg-[#2E7D32]';
      case 'warning':
        return 'bg-[#9A5B00]';
      case 'error':
        return 'bg-[#C62828]';
      default:
        return 'bg-slate-800 dark:bg-slate-700';
    }
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          role={type === 'error' ? 'alert' : 'status'}
          aria-live={type === 'error' ? 'assertive' : 'polite'}
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 50 }}
          className={clsx(
            'flex w-full items-center justify-between rounded-xl px-4 py-3 text-white shadow-lg',
            getBgColor(),
          )}
        >
          <div className="flex flex-1 items-center">
            {getIcon()}
            <p className="font-sans text-[13px] leading-snug">{message}</p>
          </div>
          {action && (
            <button
              onClick={() => {
                action.onClick();
                onClose();
              }}
              className="ml-3 shrink-0 rounded-lg bg-white/20 px-3 py-1.5 font-sans text-[12px] font-medium transition-colors hover:bg-white/30"
            >
              {action.label}
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
