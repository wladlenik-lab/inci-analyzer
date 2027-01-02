import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import type { HistoryMeta } from '../../services/analysisDb';
import { getScoreStatus, type ScoreStatus } from '../../services/narrative/bands';
import { useAppStore } from '../../store';
import { countForm } from '../../utils/ruCount';
import { ToolArt } from '../home/ToolArt';
import { TILE } from '../ui/tiles';

const BAR: [ScoreStatus, string][] = [
  ['good', 'bg-status-good'],
  ['warning', 'bg-status-warning'],
  ['danger', 'bg-status-danger'],
];
/** По двум записям итог подводить рано. */
const ENOUGH = 3;

/** Сколько составов разобрано и какими они оказались. */
export function HistorySummary({ history }: { history: readonly HistoryMeta[] }) {
  const { t, lang } = useTranslation(useAppStore((s) => s.profile.language));
  const scored = history.filter(({ scoreWithheld }) => !scoreWithheld);
  if (scored.length < ENOUGH) return null;
  const counts = BAR.map(([status, color]) => ({
    status,
    color,
    count: scored.filter(({ overallScore }) => getScoreStatus(overallScore) === status).length,
  })).filter(({ count }) => count > 0);

  return (
    <section
      data-testid="history-summary"
      className={clsx('mb-4 flex items-center gap-3 rounded-[28px] p-5', TILE.sage)}
    >
      <div className="min-w-0 flex-1">
        <p className="text-text-primary font-serif text-[24px] leading-tight font-bold">
          {t('history.summary', {
            count: history.length,
            unit: countForm(
              history.length,
              t('history.summaryForms') as unknown as [string, string, string],
              lang,
            ),
          })}
        </p>
        <div className="mt-3.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {counts.map(({ status, color, count }) => (
            <span key={status} className={color} style={{ flexGrow: count }} />
          ))}
        </div>
        <ul className="text-text-secondary mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[13px]">
          {counts.map(({ status, color, count }) => (
            <li key={status} className="flex items-center gap-1.5">
              <span className={clsx('h-2 w-2 rounded-full', color)} aria-hidden />
              {t(`history.summaryPart.${status}`, { count })}
            </li>
          ))}
        </ul>
      </div>
      <ToolArt id="glossary" className="h-20 w-24 shrink-0" />
    </section>
  );
}
