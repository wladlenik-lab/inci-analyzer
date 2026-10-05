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
        <p className="mb-1 text-center font-sans text-[12px] text-[#BBBBBB]">
          {t('profile.versionText')}
        </p>
      </div>
      <p className="text-center font-sans text-[11px] text-[#CCCCCC]">{t('profile.sourcesText')}</p>
    </div>
  );
}
