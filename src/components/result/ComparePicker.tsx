import { useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { AnalysisResult } from '../../types';
import { PrimaryButton } from '../ui';
import { ToolArt } from '../home/ToolArt';
import { ComparePickerModal } from './ComparePickerModal';

type Side = 'a' | 'b';

/** Сравнение, открытое без средств: два места, которые человек заполняет сам. */
export function ComparePicker({
  onCompare,
}: {
  onCompare: (a: AnalysisResult, b: AnalysisResult) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const [picked, setPicked] = useState<Partial<Record<Side, AnalysisResult>>>({});
  const [picking, setPicking] = useState<Side | null>(null);
  const { a, b } = picked;

  return (
    <div className="px-5 pt-4" data-testid="compare-picker">
      <ToolArt id="compare" className="mx-auto h-32" />
      <p className="text-text-secondary mx-auto mt-4 max-w-72 text-center text-[15px] leading-relaxed">
        {t('comparison.pickText')}
      </p>
      <div className="mt-6 space-y-3">
        {(['a', 'b'] as const).map((side) => {
          const chosen = picked[side];
          const Icon = chosen ? RefreshCw : Plus;
          return (
            <button
              key={side}
              type="button"
              data-testid={`compare-slot-${side}`}
              onClick={() => setPicking(side)}
              className={`flex min-h-18 w-full items-center gap-3 rounded-3xl border px-4 py-3 text-left ${
                chosen
                  ? 'bg-surface border-border-main'
                  : 'border-border-main border-2 border-dashed bg-transparent'
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="text-text-primary line-clamp-2 text-[15px] leading-snug font-semibold">
                  {chosen
                    ? chosen.productName || chosen.productTypeRu
                    : t(side === 'a' ? 'comparison.pickFirst' : 'comparison.pickSecond')}
                </span>
                {chosen && (
                  <span className="text-text-secondary mt-0.5 block text-[13px]">
                    {chosen.productTypeRu}
                  </span>
                )}
              </span>
              <Icon size={20} className="text-primary shrink-0" aria-hidden />
            </button>
          );
        })}
      </div>
      <PrimaryButton
        className="mt-5"
        disabled={!a || !b}
        data-testid="compare-start"
        onClick={() => a && b && onCompare(a, b)}
      >
        {t('comparison.pickStart')}
      </PrimaryButton>

      {picking && (
        <ComparePickerModal
          isOpen
          excludeId={picked[picking === 'a' ? 'b' : 'a']?.id}
          title={String(t(picking === 'a' ? 'comparison.pickFirst' : 'comparison.pickSecond'))}
          onClose={() => setPicking(null)}
          onPick={(analysis) => {
            setPicked((prev) => ({ ...prev, [picking]: analysis }));
            setPicking(null);
          }}
          t={t}
        />
      )}
    </div>
  );
}
