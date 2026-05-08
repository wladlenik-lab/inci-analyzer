type Translator = (key: string) => any;

interface Props {
  t: Translator;
}

/**
 * Footer with app version + sources note.
 */
export function VersionFooter({ t }: Props) {
  return (
    <div className="mt-4 mb-[calc(32px+env(safe-area-inset-bottom))] flex flex-col items-center">
      <div className="cursor-default select-none pt-2 px-6">
        <p className="font-sans text-[12px] text-[#BBBBBB] mb-1 text-center">{t('profile.versionText')}</p>
      </div>
      <p className="font-sans text-[11px] text-[#CCCCCC] text-center">{t('profile.sourcesText')}</p>
    </div>
  );
}
