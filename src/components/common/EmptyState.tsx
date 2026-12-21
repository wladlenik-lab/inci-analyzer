import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="bg-primary-light border-primary/20 mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border">
        <Icon size={30} className="text-primary" />
      </div>
      <h3 className="text-text-primary font-sans text-[18px] font-semibold">{title}</h3>
      {description ? (
        <p className="text-text-secondary mt-2 max-w-80 font-sans text-[14px] leading-relaxed">
          {description}
        </p>
      ) : null}
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="bg-primary text-text-on-primary mt-5 h-11 rounded-xl px-5 font-sans text-[14px] font-semibold active:opacity-90"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
