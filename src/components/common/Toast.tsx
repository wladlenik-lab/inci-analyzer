import React, { useEffect } from 'react';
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
  useEffect(() => {
    if (isVisible && !action) {
      const timer = setTimeout(() => {
        onClose();
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [isVisible, duration, onClose, action]);

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle size={18} className="mr-3 shrink-0 text-white" />;
      case 'warning':
        return <AlertTriangle size={18} className="mr-3 shrink-0 text-white" />;
      case 'error':
        return <XCircle size={18} className="mr-3 shrink-0 text-white" />;
      default:
        return <Info size={18} className="mr-3 shrink-0 text-blue-400" />;
    }
  };

  const getBgColor = () => {
    switch (type) {
      case 'success':
        return 'bg-status-success';
      case 'warning':
        return 'bg-status-warning';
      case 'error':
        return 'bg-status-error';
      default:
        return 'bg-gray-800';
    }
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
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
