/**
 * RoutineStage — экран шагов рутины.
 *
 * Проверяем ровно то, чего на экране не было: альтернативы шага. Движок
 * `buildRoutinePicks` считает `pick.alternates` давно, но рисовался только
 * первый ответ — и если первое средство не подходило, человеку оставалось
 * пересобирать всю рутину.
 */
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RoutineStage } from './RoutineStage';
import type { RoutineBuildResult, TypePick } from '../../services/match/routineBuilder';
import type { MatchProduct } from '../../services/match/types';
import { translations } from '../../i18n';

function prod(i: string, n: string, over: Partial<MatchProduct> = {}): MatchProduct {
  return {
    i,
    b: 'TestLab',
    n,
    c: ['serum'],
    ci: ['aqua'],
    tr: [],
    t: 1,
    img: '',
    q: 80,
    src: 'seed',
    ...over,
  };
}

const t = (key: string, params?: Record<string, unknown>) => {
  const raw = key
    .split('.')
    .reduce<unknown>(
      (acc, part) => (acc as Record<string, unknown> | undefined)?.[part],
      translations.ru,
    ) as string | undefined;
  if (typeof raw !== 'string') return key;
  return params
    ? raw.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name] ?? ''))
    : raw;
};

function stage(picks: TypePick[]): RoutineBuildResult {
  return { picks, unmet: [] };
}

const primary = prod('t:primary', 'Niacinamide 10%');
const alt1 = prod('t:alt1', 'Zinc PCA Serum');
const alt2 = prod('t:alt2', 'PPC Ampoule');

describe('RoutineStage', () => {
  it('показывает альтернативы шага и добавляет их по тапу', () => {
    const onAddProduct = vi.fn();
    render(
      <RoutineStage
        build={stage([
          {
            productType: 'serum',
            phases: ['am'],
            required: true,
            actives: ['niacinamide'],
            product: primary,
            alternates: [alt1, alt2],
          },
        ])}
        addedIds={new Set<string>()}
        onAddProduct={onAddProduct}
        onAddAll={vi.fn()}
        onNewRoutine={vi.fn()}
        language="ru"
        t={t}
      />,
    );

    expect(screen.getByTestId('match-routine-alternates-serum:am')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('match-routine-alternate-serum:am-t:alt1'));

    // Альтернатива — тот же шаг и та же фаза, а не «средство вообще».
    expect(onAddProduct).toHaveBeenCalledWith(alt1, 'serum', 'am');
  });

  it('не рисует блок альтернатив, когда их нет', () => {
    render(
      <RoutineStage
        build={stage([
          {
            productType: 'cream',
            phases: ['pm'],
            required: false,
            actives: [],
            product: primary,
            alternates: [],
          },
        ])}
        addedIds={new Set<string>()}
        onAddProduct={vi.fn()}
        onAddAll={vi.fn()}
        onNewRoutine={vi.fn()}
        language="ru"
        t={t}
      />,
    );
    expect(screen.queryByTestId('match-routine-alternates-cream:pm')).toBeNull();
  });

  it('альтернатива, уже лежащая в косметичке, не предлагается повторно', () => {
    const onAddProduct = vi.fn();
    render(
      <RoutineStage
        build={stage([
          {
            productType: 'serum',
            phases: ['pm'],
            required: true,
            actives: [],
            product: primary,
            alternates: [alt1],
          },
        ])}
        addedIds={new Set(['t:alt1'])}
        onAddProduct={onAddProduct}
        onAddAll={vi.fn()}
        onNewRoutine={vi.fn()}
        language="ru"
        t={t}
      />,
    );
    const button = screen.getByTestId('match-routine-alternate-serum:pm-t:alt1');
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onAddProduct).not.toHaveBeenCalled();
  });
});
