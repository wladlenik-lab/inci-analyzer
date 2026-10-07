/**
 * RoutineStage — «Мэтч» full-routine mode (plan Part B, Step B6). Renders the
 * catalog picks per routine step and hands everything to the existing Cosmetic
 * Bag: "add all" / "add" call addToCosmeticBag with catalog-backed items, then
 * the mentor engine owns AM/PM, weekly frequency and conflicts.
 */
import React from 'react';
import { clsx } from 'clsx';
import { Check, Plus, ShoppingBag, Sparkles } from 'lucide-react';
import type { RoutineBuildResult } from '../../services/match/routineBuilder';
import { phaseToTimeOfDay } from '../../services/match/routineBuilder';
import type { MatchProduct } from '../../services/match/types';
import type { ProductType } from '../../types';
import { getProductTypeLabel } from '../../utils/translationUtils';
import { ProductImage } from './ProductImage';

interface RoutineStageProps {
  build: RoutineBuildResult;
  addedIds: Set<string>;
  onAddProduct: (product: MatchProduct, type: ProductType, timeOfDay: 'am' | 'pm' | 'both') => void;
  onAddAll: () => void;
  onNewRoutine: () => void;
  language: 'ru' | 'en';
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function RoutineStage({
  build,
  addedIds,
  onAddProduct,
  onAddAll,
  onNewRoutine,
  t,
}: RoutineStageProps) {
  const addable = build.picks.filter((p) => p.product);
  const allAdded = addable.length > 0 && addable.every((p) => addedIds.has(p.product!.i));

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
      {build.unmet.length > 0 && (
        <div className="border-border-light bg-surface-secondary text-text-secondary rounded-xl border px-3 py-2 font-sans text-[12px]">
          {t('match.routine.unmet', {
            steps: build.unmet.map((ty) => getProductTypeLabel(t, ty)).join(', '),
          })}
        </div>
      )}

      {build.picks.map((pick) => {
        // Ключ должен быть уникальным: один тип может дать несколько пиков
        // (напр. утренняя и вечерняя сыворотка с разными активами).
        const phaseKey = pick.phases.join('-') || 'any';
        const pickKey = `${pick.productType}:${phaseKey}`;
        return (
          <div
            key={pickKey}
            className="bg-surface border-border-light rounded-2xl border p-3 shadow-sm"
            data-testid={`match-routine-${pickKey}`}
          >
            <div className="mb-2 flex items-center gap-2">
              <h3 className="text-text-primary font-sans text-[13px] font-semibold">
                {getProductTypeLabel(t, pick.productType)}
              </h3>
              {pick.required && (
                <span className="bg-primary-soft text-primary rounded-full px-2 py-0.5 font-sans text-[10px] font-semibold">
                  {t('match.routine.required')}
                </span>
              )}
              <span className="text-text-tertiary ml-auto font-sans text-[11px]">
                {pick.phases.map((ph) => t(`match.routine.phase.${ph}`)).join(' · ')}
              </span>
            </div>

            {!pick.product ? (
              <p className="text-text-tertiary font-sans text-[12px]">
                {t('match.routine.nothing')}
              </p>
            ) : (
              (() => {
                const p = pick.product;
                const type = pick.productType;
                const added = addedIds.has(p.i);
                return (
                  <div className="flex items-center gap-3">
                    <div className="bg-surface-secondary flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                      <ProductImage src={p.img} alt={p.n} brand={p.b} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-text-tertiary truncate font-sans text-[10px] uppercase">
                        {p.b}
                      </p>
                      <p className="text-text-primary truncate font-sans text-[13px] font-medium">
                        {p.n}
                      </p>
                    </div>
                    <button
                      data-testid={`match-routine-add-${pickKey}`}
                      onClick={() => onAddProduct(p, type, phaseToTimeOfDay(pick.phases))}
                      className={clsx(
                        'flex h-9 items-center gap-1 rounded-full px-3 font-sans text-[12px] font-semibold transition-transform active:scale-95',
                        added
                          ? 'bg-status-good-light text-status-good'
                          : 'bg-primary text-text-on-primary',
                      )}
                    >
                      {added ? <Check size={15} /> : <Plus size={15} />}
                      {added ? t('match.routine.added') : t('match.routine.add')}
                    </button>
                  </div>
                );
              })()
            )}

            {/*
             * Альтернативы шага. Движок (`buildRoutinePicks`) считает их давно и
             * складывает в `pick.alternates`, но на экране был только первый
             * ответ: не подошло первое средство — человеку некуда деться, кроме
             * как пересобрать всю рутину. Раскрытие свёрнуто, чтобы не утяжелять
             * список, и показывает ровно те карточки, что прошли те же требования
             * шага.
             */}
            {pick.alternates.length > 0 && (
              <details
                className="border-border-light mt-2 border-t pt-2"
                data-testid={`match-routine-alternates-${pickKey}`}
              >
                <summary className="text-text-secondary cursor-pointer list-none font-sans text-[12px]">
                  {t('match.routine.alternativesTitle', { count: pick.alternates.length })}
                </summary>
                <p className="text-text-tertiary mt-1 font-sans text-[11px] leading-snug">
                  {t('match.routine.alternativesNote')}
                </p>
                <div className="mt-2 flex flex-col gap-2">
                  {pick.alternates.map((alt) => {
                    const altAdded = addedIds.has(alt.i);
                    return (
                      <div
                        key={alt.i}
                        className="bg-surface-secondary flex items-center gap-2 rounded-xl p-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-text-tertiary truncate font-sans text-[10px] uppercase">
                            {alt.b}
                          </p>
                          <p className="text-text-primary truncate font-sans text-[12px]">
                            {alt.n}
                          </p>
                        </div>
                        <button
                          data-testid={`match-routine-alternate-${pickKey}-${alt.i}`}
                          onClick={() =>
                            onAddProduct(alt, pick.productType, phaseToTimeOfDay(pick.phases))
                          }
                          disabled={altAdded}
                          className={clsx(
                            'flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 font-sans text-[11px] font-semibold transition-transform active:scale-95',
                            altAdded
                              ? 'bg-status-good-light text-status-good'
                              : 'border-border-primary text-primary border',
                          )}
                        >
                          {altAdded ? <Check size={14} /> : <Plus size={14} />}
                          {altAdded ? t('match.routine.added') : t('match.routine.add')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </details>
            )}
          </div>
        );
      })}

      <div className="mt-auto flex flex-col gap-3 pt-2">
        <button
          data-testid="match-routine-add-all"
          onClick={onAddAll}
          disabled={allAdded}
          className={clsx(
            'flex h-13 w-full items-center justify-center gap-2 rounded-2xl font-sans text-[15px] font-semibold transition-transform active:scale-95',
            allAdded ? 'bg-status-good-light text-status-good' : 'bg-primary text-text-on-primary',
          )}
        >
          <ShoppingBag size={18} />
          {allAdded ? t('match.routine.allAdded') : t('match.routine.addAll')}
        </button>
        <button
          data-testid="match-routine-new"
          onClick={onNewRoutine}
          className="border-border-light text-text-secondary flex h-11 w-full items-center justify-center gap-2 rounded-2xl border font-sans text-[13px] font-medium active:scale-95"
        >
          <Sparkles size={15} />
          {t('match.routine.replan')}
        </button>
        <p className="text-text-tertiary max-w-72 text-center font-sans text-[11px] leading-snug">
          {t('match.routine.handoff')}
        </p>
      </div>
    </div>
  );
}
