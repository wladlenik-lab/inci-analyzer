import { LucideIcon } from "lucide-react";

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
    <div className="flex flex-col items-center justify-center text-center px-6 py-10">
      <div className="w-16 h-16 rounded-2xl bg-primary-light flex items-center justify-center mb-4 border border-primary/20">
        <Icon size={30} className="text-primary" />
      </div>
      <h3 className="font-sans font-semibold text-[18px] text-text-primary">{title}</h3>
      {description ? (
        <p className="font-sans text-[14px] text-text-secondary leading-relaxed mt-2 max-w-[320px]">
          {description}
        </p>
      ) : null}
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 h-11 px-5 rounded-xl bg-primary text-white font-sans font-semibold text-[14px] active:opacity-90"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
