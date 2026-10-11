import React from 'react';
import { clsx } from 'clsx';
import { AlertTriangle, CheckCircle2, Lightbulb, Scale, Tag } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { NarrativeModel } from '../../services/narrative';
import { CollapsibleProse } from '../common/CollapsibleProse';
import {
  SELECTABLE_CLAIM_AXES,
  formatWorkingRange,
  getClaimAxisLabel,
  reconcileClaim,
} from '../../services/claimReconciliation';
import type { ProductActionAxis } from '../../types';
import { resolveDoseGuidance } from '../../services/claimDoseGuidance';
import { resolveIngredientsByNamesSync } from '../../services/ingredientDbService';

/**
 * Секция «Заявлено vs фактически».
 *
 * Решает проблему пользователя: средство купили «для отшелушивания», а разбор
 * честно пишет «увлажняет» — без объяснения это выглядит как ошибка. Карточка
 * показывает заявленное назначение рядом с фактическим и объясняет разрыв
 * конкретными ингредиентами заявленной оси (позиция, оценка дозы, рабочий
 * диапазон). Чипы позволяют уточнить обещание бренда вручную (гибридный режим).
 */
export function ClaimRealityCard({ narrative }: { narrative: NarrativeModel }) {
  const { currentAnalysis, setCurrentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  // Face-first: для волос/кожи головы карточка не показывается.
  if (narrative.config.surface !== 'skin' || !currentAnalysis) return null;

  const lang = profile.language === 'en' ? 'en' : 'ru';
  const claimCheck = narrative.claimCheck;
  const activeClaim: ProductActionAxis | undefined =
    currentAnalysis.declaredClaim ?? claimCheck?.claimedAxis;

  const handleSelectClaim = (axis: ProductActionAxis) => {
    // Повторный тап по активной оси снимает ручной выбор (возврат к автоопределению).
    const isClearing = currentAnalysis.declaredClaim === axis;
    const updated = {
      ...currentAnalysis,
      declaredClaim: isClearing ? undefined : axis,
    };
    // dbMap нужен, чтобы reconcileClaim обогатил evidence верхней границей рабочего
    // диапазона (maxSafePct) — без неё dose-guidance не сможет определить уровень.
    const dbMap = resolveIngredientsByNamesSync(updated.ingredients.map((i) => i.name));
    updated.claimCheck = reconcileClaim(updated, dbMap) ?? undefined;
    setCurrentAnalysis(updated);
  };

  const isGap =
    claimCheck != null &&
    (claimCheck.verdict === 'weak_dose' ||
      claimCheck.verdict === 'mismatch' ||
      claimCheck.verdict === 'absent');

  // Guidance: подсказка по дозе для подтверждённого обещания (низ/середина/верх
  // рабочего диапазона). Показывается, только когда уровень определим по данным дозы.
  const doseGuidance = resolveDoseGuidance(claimCheck);
  const guidanceText =
    doseGuidance && claimCheck
      ? t(
          doseGuidance.level === 'low'
            ? 'claimCheck.guidance.low'
            : doseGuidance.level === 'medium'
              ? 'claimCheck.guidance.medium'
              : 'claimCheck.guidance.high',
        ).replace('{{axis}}', lang === 'en' ? claimCheck.claimedLabelEn : claimCheck.claimedLabelRu)
      : '';

  return (
    <div
      className="bg-surface border-border-main mx-4 mt-4 rounded-3xl border p-5 shadow-sm"
      data-testid="narrative-claim-check"
    >
      <div className="flex items-center gap-2">
        <Scale size={16} className="text-primary" />
        <h3 className="text-text-primary font-serif text-[17px] font-bold">
          {t('claimCheck.title')}
        </h3>
      </div>

      {claimCheck ? (
        <>
          {/* Обещание vs факт */}
          <div className="border-border-main/40 mt-3 grid grid-cols-2 gap-3">
            <div className="bg-surface-secondary/60 rounded-2xl p-3">
              <p className="text-text-tertiary text-[9.5px] font-semibold tracking-[1px] uppercase">
                {t('claimCheck.claimed')}
              </p>
              <p className="text-text-primary mt-1 text-[13px] leading-snug font-bold">
                {lang === 'en' ? claimCheck.claimedLabelEn : claimCheck.claimedLabelRu}
              </p>
            </div>
            <div className="bg-surface-secondary/60 rounded-2xl p-3">
              <p className="text-text-tertiary text-[9.5px] font-semibold tracking-[1px] uppercase">
                {t('claimCheck.actual')}
              </p>
              <p className="text-text-primary mt-1 text-[13px] leading-snug font-bold">
                {lang === 'en' ? claimCheck.actualLabelEn : claimCheck.actualLabelRu}
              </p>
            </div>
          </div>

          {/* Вердикт + объяснение */}
          <div
            className={clsx(
              'mt-3 flex items-start gap-2 rounded-2xl border p-3.5',
              isGap
                ? 'border-amber-200/70 bg-amber-50/70 dark:border-amber-900/40 dark:bg-amber-950/20'
                : 'border-emerald-100 bg-emerald-50/60 dark:border-emerald-900/40 dark:bg-emerald-950/20',
            )}
          >
            {isGap ? (
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[#B26A00]" />
            ) : (
              <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" />
            )}
            <div className="min-w-0">
              <p className="text-text-primary text-[13px] leading-snug font-bold">
                {isGap ? t('claimCheck.gapTitle') : t('claimCheck.confirmedTitle')}
              </p>
              <CollapsibleProse
                text={lang === 'en' ? claimCheck.explanationEn : claimCheck.explanationRu}
                lines={3}
                testid="claim-check-explanation"
                className="text-text-secondary mt-1.5 text-[12px] leading-relaxed"
              />
            </div>
          </div>

          {/* Guidance: кому подойдёт подтверждённая доза */}
          {!isGap && doseGuidance && (
            <div className="border-primary/20 bg-primary/5 mt-2 flex items-start gap-2 rounded-2xl border p-3.5">
              <Lightbulb size={15} className="text-primary mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-text-primary text-[12.5px] leading-snug font-semibold">
                  {t('claimCheck.guidance.title')}
                </p>
                <CollapsibleProse
                  text={guidanceText}
                  lines={3}
                  className="text-text-secondary mt-1 text-[12px] leading-relaxed"
                />
              </div>
            </div>
          )}

          {/* Что видим в составе (только ингредиенты заявленной оси) */}
          {claimCheck.evidence.length > 0 && (
            <div className="mt-3">
              <p className="text-text-tertiary text-[10px] font-semibold tracking-[1px] uppercase">
                {t('claimCheck.evidenceTitle')}
              </p>
              <div className="border-border-main/40 mt-2 divide-y">
                {claimCheck.evidence.slice(0, 4).map((e) => {
                  const working =
                    e.verdict === 'above_effective_threshold' ||
                    e.verdict === 'possible_working_range';
                  // Нейтральная точка — когда обещание подтверждено самим
                  // наличием распознанного фильтра (долю по INCI не измерить):
                  // янтарная читалась бы как «доза мала», а это не так.
                  const neutral = !working && claimCheck.verdict === 'confirmed';
                  const range = formatWorkingRange(e.minEffectivePct, e.maxSafePct, lang);
                  // position -1 = позицию не установили (COSING дал химический
                  // синоним вместо INCI): показываем пусто, а не выдуманное «#1».
                  const meta = [
                    e.position >= 0 ? `#${e.position + 1}` : '',
                    e.estimatedLabel,
                    range,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <div key={e.name} className="flex items-center justify-between gap-2 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={clsx(
                            'h-1.5 w-1.5 shrink-0 rounded-full',
                            working
                              ? 'bg-emerald-500'
                              : neutral
                                ? 'bg-text-tertiary'
                                : 'bg-amber-500',
                          )}
                        />
                        <span className="text-text-primary truncate text-[12.5px] font-semibold">
                          {e.name}
                        </span>
                      </div>
                      <span className="text-text-tertiary shrink-0 text-[11px]">{meta}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="text-text-secondary mt-2 text-[12.5px] leading-relaxed">
          {t('claimCheck.prompt')}
        </p>
      )}

      {/* Чипы: уточнить обещание бренда (гибридный режим) */}
      <div className="mt-4">
        <div className="flex items-center gap-1.5">
          <Tag size={12} className="text-text-tertiary" />
          <p className="text-text-tertiary text-[10px] font-semibold tracking-[1px] uppercase">
            {t('claimCheck.brandPromises')}
          </p>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SELECTABLE_CLAIM_AXES.map((axis) => {
            const isActive = activeClaim === axis;
            return (
              <button
                key={axis}
                onClick={() => handleSelectClaim(axis)}
                aria-pressed={isActive}
                className={clsx(
                  'min-h-[44px] rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors',
                  isActive
                    ? 'bg-primary/10 border-primary/30 text-primary'
                    : 'bg-surface border-border-main text-text-secondary active:opacity-60',
                )}
              >
                {getClaimAxisLabel(axis, lang)}
              </button>
            );
          })}
        </div>
        <p className="text-text-tertiary mt-2 text-[10.5px]">{t('claimCheck.adjustHint')}</p>
      </div>
    </div>
  );
}
