import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';

/** Экран поверх карточки: «назад» и Escape возвращают в неё. */
export function FullScreenDialog({
  title,
  backLabel,
  onClose,
  footer,
  children,
  testId,
}: {
  title: string;
  backLabel: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  testId: string;
}) {
  const ref = useDialogA11y<HTMLDivElement>(true, onClose);
  return (
    <div className="fixed inset-x-0 top-0 bottom-(--tabbar-h) z-[130] flex justify-center bg-black/60">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-testid={testId}
        className="bg-background flex h-full w-full max-w-xl flex-col font-sans outline-none"
      >
        <header className="pt-safe-2 flex shrink-0 items-center gap-1 px-2 pb-1.5">
          <button
            type="button"
            onClick={onClose}
            aria-label={backLabel}
            className="text-text-primary flex h-11 w-11 items-center justify-center"
          >
            <ChevronLeft size={22} aria-hidden />
          </button>
          <h2 className="heading-ui text-text-primary text-[18px]">{title}</h2>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">{children}</div>
        {footer && (
          <div className="border-border-main bg-surface pb-safe shrink-0 border-t">
            <div className="px-4 py-3">{footer}</div>
          </div>
        )}
      </div>
    </div>
  );
}
