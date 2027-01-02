import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';

/** Шторка снизу: заголовок, содержимое с прокруткой и кнопки под ним. */
export function BottomSheet({
  title,
  children,
  footer,
  onClose,
  testId,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  testId?: string;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const ref = useDialogA11y<HTMLDivElement>(true, onClose);
  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 z-[130] bg-black/50"
        onClick={onClose}
        aria-hidden
      />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[135] flex max-h-[88dvh] justify-center">
        <motion.div
          ref={ref}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
          data-testid={testId}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          className="bg-background pointer-events-auto flex w-full max-w-120 flex-col overflow-hidden rounded-t-[28px] shadow-xl outline-none"
        >
          <div className="flex items-center justify-between gap-3 py-3 pr-3 pl-5">
            <h2 className="text-text-primary min-w-0 truncate font-serif text-[21px] font-bold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={String(t('common.close'))}
              className="text-text-secondary flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            >
              <X size={21} aria-hidden />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
          {footer && (
            <div className="border-border-light pb-safe-3 flex shrink-0 gap-2.5 border-t px-5 pt-3">
              {footer}
            </div>
          )}
        </motion.div>
      </div>
    </>
  );
}
