import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';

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
  const dialogRef = useDialogA11y<HTMLDivElement>(isOpen, onCancel);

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
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={title}
              tabIndex={-1}
              data-testid="confirm-modal"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface border-border-light pointer-events-auto w-full max-w-80 overflow-hidden rounded-3xl border shadow-xl outline-none"
            >
              <div className="p-6">
                <div className="mb-4 flex items-start justify-between">
                  <div className="bg-status-error/10 flex h-11 w-11 items-center justify-center rounded-full">
                    <AlertTriangle size={22} className="text-status-error" />
                  </div>
                  <button
                    type="button"
                    onClick={onCancel}
                    aria-label="Close"
                    className="text-text-tertiary -mt-2 -mr-2 flex h-10 w-10 items-center justify-center rounded-xl"
                  >
                    <X size={20} />
                  </button>
                </div>

                <h3 className="heading-ui text-text-primary mb-2 text-[19px] leading-snug">
                  {title}
                </h3>
                <p className="text-text-secondary mb-6 font-sans text-[14px] leading-relaxed">
                  {message}
                </p>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={onCancel}
                    data-testid="confirm-modal-cancel"
                    className="bg-surface-secondary text-text-primary active:bg-border-light h-12 flex-1 rounded-xl font-sans text-[15px] font-semibold transition-colors"
                  >
                    {cancelText}
                  </button>
                  <button
                    type="button"
                    onClick={onConfirm}
                    data-testid="confirm-modal-confirm"
                    className={`h-12 flex-1 rounded-xl font-sans text-[15px] font-semibold transition-colors ${
                      isDestructive
                        ? 'bg-[#C62828] text-white active:bg-[#B71C1C]'
                        : 'bg-primary text-text-on-primary active:bg-primary-dark'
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
