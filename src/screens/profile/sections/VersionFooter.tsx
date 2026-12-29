type Translator = (key: string) => string;

interface Props {
  t: Translator;
}

/**
 * Footer with app version + sources note.
 */
export function VersionFooter({ t }: Props) {
  return (
    <div className="mt-4 mb-[calc(32px+env(safe-area-inset-bottom))] flex flex-col items-center">
      <div className="cursor-default px-6 pt-2 select-none">
        <p className="text-text-tertiary mb-1 text-center font-sans text-[12px]">
          {t('profile.versionText')}
        </p>
      </div>
      <p className="text-text-tertiary text-center font-sans text-[12px]">
        {t('profile.sourcesText')}
      </p>
    </div>
  );
}
