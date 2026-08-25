interface UpdateBannerProps {
  onUpdate: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({ onUpdate, onDismiss }: UpdateBannerProps) {
  return (
    <div className="absolute top-3 right-3 left-3 z-60">
      <div className="bg-surface border-primary/30 flex items-center justify-between gap-3 rounded-2xl border p-3 shadow-lg">
        <div>
          <p className="text-text-primary font-sans text-[14px] font-semibold">
            Доступно обновление
          </p>
          <p className="text-text-secondary font-sans text-[12px]">
            Установить новую версию приложения
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="bg-surface-secondary text-text-secondary h-9 rounded-lg px-3 font-sans text-[13px]"
          >
            Позже
          </button>
          <button
            type="button"
            onClick={onUpdate}
            className="bg-primary h-9 rounded-lg px-3 font-sans text-[13px] font-semibold text-white"
          >
            Обновить
          </button>
        </div>
      </div>
    </div>
  );
}
