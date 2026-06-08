interface UpdateBannerProps {
  onUpdate: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({ onUpdate, onDismiss }: UpdateBannerProps) {
  return (
    <div className="absolute top-3 left-3 right-3 z-60">
      <div className="bg-surface border border-primary/30 rounded-2xl shadow-lg p-3 flex items-center justify-between gap-3">
        <div>
          <p className="font-sans font-semibold text-[14px] text-text-primary">
            Доступно обновление
          </p>
          <p className="font-sans text-[12px] text-text-secondary">
            Установить новую версию приложения
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="h-9 px-3 rounded-lg bg-surface-secondary text-text-secondary font-sans text-[13px]"
          >
            Позже
          </button>
          <button
            type="button"
            onClick={onUpdate}
            className="h-9 px-3 rounded-lg bg-primary text-white font-sans font-semibold text-[13px]"
          >
            Обновить
          </button>
        </div>
      </div>
    </div>
  );
}
