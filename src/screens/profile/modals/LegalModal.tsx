import { X } from 'lucide-react';
import { getLegalDocument } from '../../../constants/legal';
import { useDialogA11y } from '../../../hooks/useDialogA11y';

type Translator = (key: string) => string;

interface Props {
  which: 'privacy' | 'terms' | null;
  onClose: () => void;
  t: Translator;
  language?: 'ru' | 'en';
}

const SECTION_RULE = /━{5,}/;

/** Документ хранится сплошным текстом: разделы, пункты и списки размечаем здесь. */
function LegalDocument({ content }: { content: string }) {
  const sections = content
    .split(SECTION_RULE)
    .map((section) =>
      section
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0);

  return (
    <div className="space-y-6">
      {sections.map(([title, ...lines], index) => (
        <section key={index}>
          <h3
            className={`text-text-primary mb-2 font-sans font-semibold ${index === 0 ? 'text-[18px]' : 'text-[15px]'}`}
          >
            {title}
          </h3>
          <div className="text-text-secondary space-y-2 font-sans text-[14px] leading-relaxed">
            {lines.map((line, lineIndex) =>
              line.startsWith('•') ? (
                <p key={lineIndex} className="flex gap-2">
                  <span className="text-primary" aria-hidden>
                    •
                  </span>
                  <span>{line.slice(1).trim()}</span>
                </p>
              ) : (
                <p key={lineIndex}>{line}</p>
              ),
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Политика конфиденциальности или соглашение дословно из ``constants/legal``. */
export function LegalModal({ which, onClose, t, language = 'ru' }: Props) {
  const dialogRef = useDialogA11y<HTMLDivElement>(!!which, onClose);
  if (!which) return null;
  const title = which === 'privacy' ? t('profile.privacyPolicy') : t('profile.termsOfService');
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="bg-surface flex h-[90dvh] w-full flex-col rounded-t-3xl outline-none sm:h-[80dvh] sm:max-w-xl sm:rounded-3xl"
      >
        <div className="border-border-light flex shrink-0 items-center justify-between border-b py-2 pr-2 pl-5">
          <h2 className="text-text-primary font-sans text-[16px] font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="text-text-tertiary flex h-11 w-11 items-center justify-center rounded-xl"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="pb-safe-6 flex-1 overflow-y-auto px-5 pt-5">
          <LegalDocument content={getLegalDocument(which, language)} />
        </div>
      </div>
    </div>
  );
}
