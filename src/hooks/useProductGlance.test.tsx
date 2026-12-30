import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '../store';
import type { CosmeticBagItem } from '../types';
import * as local from '../services/localAnalysisService';
import { requestGlance } from '../services/productGlance';
import { useProductGlance } from './useProductGlance';

const cream = (rawComposition: string): CosmeticBagItem => ({
  id: 'мой крем',
  name: 'Мой крем',
  productType: 'cream',
  ingredients: [],
  rawComposition,
  addedAt: '',
  timeOfDay: 'pm',
});

/** Первый ответ ждёт загрузку базы ингредиентов. */
const LOADING = { timeout: 15000 };

function Row({ item }: { item: CosmeticBagItem }) {
  const { ref, glance } = useProductGlance<HTMLDivElement>({ item });
  return (
    <div ref={ref} data-testid="row">
      {glance === undefined ? 'считаем' : (glance?.fit ?? 'нечего')}
    </div>
  );
}

describe('балл в строке списка', () => {
  beforeEach(() => {
    const { profile } = useAppStore.getState();
    useAppStore.setState({
      profile: {
        ...profile,
        language: 'ru',
        personalized: true,
        skinType: 'normal',
        sensitivity: 'low',
        concerns: [],
        allergies: ['Отдушка'],
      },
    });
  });

  it('после правки состава ответ новый, а не прежнее «Подходит»', async () => {
    const { rerender } = render(<Row item={cream('Aqua, Glycerin, Panthenol, Ceramide NP')} />);
    await waitFor(
      () => expect(screen.getByTestId('row')).toHaveTextContent(/good|caution/),
      LOADING,
    );
    rerender(<Row item={cream('Aqua, Glycerin, Panthenol, Parfum')} />);
    expect(screen.getByTestId('row')).toHaveTextContent('считаем');
    await waitFor(() => expect(screen.getByTestId('row')).toHaveTextContent('avoid'), LOADING);
  });

  it('сбой не запоминается: следующий запрос считает заново', async () => {
    const { profile } = useAppStore.getState();
    const subject = { item: cream('Aqua, Glycerin, Squalane, Allantoin') };
    const broken = vi
      .spyOn(local, 'analyzeProductLocally')
      .mockRejectedValueOnce(new Error('нет сети'));
    expect(await requestGlance(subject, profile)).toBeUndefined();
    expect((await requestGlance(subject, profile))?.score).toBeGreaterThan(0);
    broken.mockRestore();
  });
});
