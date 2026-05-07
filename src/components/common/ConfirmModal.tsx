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
  isDestructive = false
}: ConfirmModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 z-[110]"
            onClick={onCancel}
          />
          <div className="fixed inset-0 flex items-center justify-center z-[120] pointer-events-none p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-[320px] bg-surface rounded-[24px] shadow-xl overflow-hidden pointer-events-auto"
            >
              <div className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-12 h-12 rounded-full bg-status-error/10 flex items-center justify-center">
                    <AlertTriangle size={24} className="text-status-error" />
                  </div>
                  <button onClick={onCancel} className="p-2 -mr-2 -mt-2 text-text-tertiary">
                    <X size={20} />
                  </button>
                </div>
                
                <h3 className="font-serif font-bold text-[22px] text-text-primary mb-2 leading-tight">
                  {title}
                </h3>
                <p className="font-sans text-[15px] text-text-secondary leading-relaxed mb-6">
                  {message}
                </p>
                
                <div className="flex gap-3">
                  <button
                    onClick={onCancel}
                    className="flex-1 h-12 bg-surface-secondary text-text-primary rounded-xl font-sans font-semibold text-[15px] active:bg-border-light transition-colors"
                  >
                    {cancelText}
                  </button>
                  <button
                    onClick={onConfirm}
                    className={`flex-1 h-12 rounded-xl font-sans font-semibold text-[15px] text-white transition-colors ${
                      isDestructive ? 'bg-status-error active:bg-red-600' : 'bg-primary active:bg-primary-dark'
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