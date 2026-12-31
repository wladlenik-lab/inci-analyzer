import React, { useMemo, useState } from 'react';
import { ChevronDown, ExternalLink, Layers, Scale, Sun } from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { NarrativeModel, NarrativeRationaleRow } from '../../services/narrative';
import type { ScorePart } from '../../types';
import { collectFormulaCitations } from '../../data/regulatoryCitations';
import { summarizeFormulaComposition } from './resultFacts';
import { formulaView } from '../../services/scoring/formulaView';

/**
 * Разбор итогового числа: каждая строка — слагаемое из универсального скорера
 * (плюс потолки и скидки), и строки складываются в тот балл, что в круге.
 */
function ScorePartRow({ part, maxAbs }: { part: ScorePart; maxAbs: number }) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const positive = part.points >= 0;

  return (
    <div className="px-5 py-2" data-testid="narrative-score-part-row">
      <div className="flex items-center justify-between gap-2">
        <span className="text-text-secondary text-[12px]">{t(part.labelKey)}</span>
        <span
          className={clsx(
            'text-[12px] font-semibold',
            positive ? 'text-status-good' : 'text-status-danger',
          )}
          data-testid="narrative-score-part-value"
        >
          {positive ? '+' : '−'}
          {Math.abs(part.points).toFixed(1)}
        </span>
      </div>
      <div className="bg-border-main/40 mt-1 h-1.5 w-full overflow-hidden rounded-full">
        <div
          className={clsx('h-full rounded-full', positive ? 'bg-status-good' : 'bg-status-danger')}
          style={{ width: `${Math.max(3, (Math.abs(part.points) / maxAbs) * 100)}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Секция 3: вещественная разбивка оценки. Каждая строка — бар 0–10,
 * строка «почему» и раскрывающийся список контрибьюторов.
 */
function RationaleRowItem({ row }: { row: NarrativeRationaleRow }) {
  const [open, setOpen] = useState(false);
  const barColor =
    row.score >= 8
      ? 'bg-status-good'
      : row.score >= 6
        ? 'bg-primary'
        : row.score >= 4
          ? 'bg-status-warning'
          : 'bg-status-danger';

  return (
    <div className="px-5 py-3">
      <button
        type="button"
        onClick={() => row.contributors.length > 0 && setOpen(!open)}
        className="flex w-full items-center justify-between gap-2 text-left"
        aria-expanded={open}
      >
        <span className="text-text-secondary text-[12px]">{row.title}</span>
        <span className="text-text-primary flex items-center gap-1 text-[12px] font-semibold">
          {row.score}
          {row.contributors.length > 0 && (
            <ChevronDown
              size={12}
              className={clsx('text-text-tertiary transition-transform', open && 'rotate-180')}
            />
          )}
        </span>
      </button>
      <div className="bg-border-main/40 mt-1.5 h-1.5 w-full overflow-hidden rounded-full">
        <div
          className={clsx('h-full rounded-full', barColor)}
          style={{ width: `${Math.max(4, Math.min(10, row.score) * 10)}%` }}
        />
      </div>
      <p className="text-text-tertiary mt-1 text-[11px] leading-snug">{row.subline}</p>
      {open && row.contributors.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {row.contributors.map((c) => (
            <span
              key={c}
              className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 text-[10px]"
            >
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function ScoreRationaleSection({ narrative }: { narrative: NarrativeModel }) {
  const { profile, currentAnalysis: stored } = useAppStore();
  const currentAnalysis = useMemo(() => formulaView(stored), [stored]);
  const { t } = useTranslation(profile.language);
  const lang = profile.language === 'en' ? 'en' : 'ru';
  // Низкое распознавание делает и итог, и его арифметическую разбивку
  // ненадёжными. Не показываем частичные баллы как будто они подтверждены.
  const parts = currentAnalysis?.scoreWithheld ? [] : (currentAnalysis?.scoreParts ?? []);
  const maxAbs = Math.max(1, ...parts.map((p) => Math.abs(p.points)));

  const composition = useMemo(
    () =>
      currentAnalysis?.ingredients?.length ? summarizeFormulaComposition(currentAnalysis) : null,
    [currentAnalysis],
  );
  const citations = useMemo(
    () => (currentAnalysis?.ingredients?.length ? collectFormulaCitations(currentAnalysis) : []),
    [currentAnalysis],
  );

  return (
    <div
      className="bg-surface border-border-main divide-border-main/40 divide-y border-t"
      data-testid="narrative-rationale"
    >
      {parts.length > 0 && (
        <div className="border-border-main/40 border-b pb-1">
          <p
            className="text-text-tertiary px-5 pt-3 pb-1 text-[10px] font-semibold tracking-[1.2px] uppercase"
            data-testid="narrative-score-math-title"
          >
            {t('narrative.scoreMathTitle')}
          </p>
          {parts.map((part) => (
            <ScorePartRow key={part.id} part={part} maxAbs={maxAbs} />
          ))}
          <div className="flex items-center justify-between px-5 py-2">
            <span className="text-text-secondary text-[12px] font-semibold">
              {t('scorePart.total')}
            </span>
            <span
              className="text-text-primary text-[12px] font-bold"
              data-testid="narrative-score-parts-total"
            >
              {currentAnalysis?.overallScore}/10
            </span>
          </div>
        </div>
      )}

      {/* Actives vs Base separation + UV filter generation summary */}
      {composition && (
        <div className="space-y-2 px-5 py-3" data-testid="rationale-composition-split">
          <p className="text-text-tertiary flex items-center gap-1.5 text-[10px] font-semibold tracking-[1.2px] uppercase">
            <Layers size={11} aria-hidden />
            {t('narrative.compositionSplitTitle')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-surface-secondary rounded-xl p-2 text-center">
              <p className="text-status-good text-[15px] font-bold">
                {composition.workingActives.length}
              </p>
              <p className="text-text-secondary text-[10px] leading-tight">
                {t('narrative.splitWorking')}
              </p>
            </div>
            <div className="bg-surface-secondary rounded-xl p-2 text-center">
              <p className="text-status-warning text-[15px] font-bold">
                {composition.traceActives.length}
              </p>
              <p className="text-text-secondary text-[10px] leading-tight">
                {t('narrative.splitTrace')}
              </p>
            </div>
            <div className="bg-surface-secondary rounded-xl p-2 text-center">
              <p className="text-text-primary text-[15px] font-bold">{composition.baseCount}</p>
              <p className="text-text-secondary text-[10px] leading-tight">
                {t('narrative.splitBase')}
              </p>
            </div>
          </div>
          {composition.uvSummary && (
            <div
              className="bg-primary-soft/60 text-text-primary flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-snug"
              data-testid="rationale-uv-generations"
            >
              <Sun size={13} className="text-primary mt-0.5 shrink-0" aria-hidden />
              <span>
                {t('narrative.uvGenerationsSummary', {
                  total: composition.uvSummary.count,
                  modern: composition.uvSummary.modernCount,
                  legacy: composition.uvSummary.legacyCount,
                  mineral: composition.uvSummary.mineralCount,
                })}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Clickable verified regulatory references (EU Annex II/III/V/VI, SCCS) */}
      {citations.length > 0 && (
        <div className="space-y-2 px-5 py-3" data-testid="rationale-regulatory-refs">
          <p className="text-text-tertiary flex items-center gap-1.5 text-[10px] font-semibold tracking-[1.2px] uppercase">
            <Scale size={11} aria-hidden />
            {t('narrative.regulatoryRefsTitle')}
          </p>
          <ul className="space-y-1.5">
            {citations.map((item) => (
              <li
                key={`${item.ingredientName}-${item.code}`}
                className="bg-surface-secondary/70 rounded-xl px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-text-primary truncate text-[12px] font-semibold">
                    {item.ingredientName}
                  </span>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={clsx(
                      'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold underline-offset-2 hover:underline',
                      item.authority === 'EU_ANNEX_II'
                        ? 'bg-status-danger-light text-status-danger'
                        : 'bg-primary-soft text-primary',
                    )}
                    data-testid="rationale-regulatory-link"
                  >
                    {item.code}
                    <ExternalLink size={10} aria-hidden />
                  </a>
                </div>
                <p className="text-text-secondary mt-0.5 text-[11px] leading-snug">
                  {lang === 'en' ? item.noteEn : item.noteRu}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p
        className="text-text-tertiary px-5 pt-3 pb-1 text-[11px] leading-snug"
        data-testid="narrative-rationale-weighted-note"
      >
        {t('narrative.rationaleWeightedNote')}
        {parts.length > 0 ? ` ${t('narrative.rationaleSeeScoreMath')}` : ''}
      </p>
      {narrative.rationale.map((row) => (
        <RationaleRowItem key={row.id} row={row} />
      ))}
    </div>
  );
}
