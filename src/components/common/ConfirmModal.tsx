import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDestructive?: boolean;
}

export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
  isDestructive = false,
}: ConfirmModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] bg-black/60"
            onClick={onCancel}
          />
          <div className="pointer-events-none fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface pointer-events-auto w-full max-w-80 overflow-hidden rounded-3xl shadow-xl"
            >
              <div className="p-6">
                <div className="mb-4 flex items-start justify-between">
                  <div className="bg-status-error/10 flex h-12 w-12 items-center justify-center rounded-full">
                    <AlertTriangle size={24} className="text-status-error" />
                  </div>
                  <button onClick={onCancel} className="text-text-tertiary -mt-2 -mr-2 p-2">
                    <X size={20} />
                  </button>
                </div>

                <h3 className="text-text-primary mb-2 font-serif text-[22px] leading-tight font-bold">
                  {title}
                </h3>
                <p className="text-text-secondary mb-6 font-sans text-[15px] leading-relaxed">
                  {message}
                </p>

                <div className="flex gap-3">
                  <button
                    onClick={onCancel}
                    className="bg-surface-secondary text-text-primary active:bg-border-light h-12 flex-1 rounded-xl font-sans text-[15px] font-semibold transition-colors"
                  >
                    {cancelText}
                  </button>
                  <button
                    onClick={onConfirm}
                    className={`h-12 flex-1 rounded-xl font-sans text-[15px] font-semibold text-white transition-colors ${
                      isDestructive
                        ? 'bg-status-error active:bg-red-600'
                        : 'bg-primary active:bg-primary-dark'
                    }`}
                  >
                    {confirmText}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
