/**
 * MatchScreen.test.tsx — smoke test of the «Мэтч» state machine:
 * picker renders launchable categories, start builds the deck, swipes
 * advance, results render with the honest metric.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MatchScreen } from './MatchScreen';
import { buildIndexes } from '../services/match/productDb';
import type { MatchProduct } from '../services/match/types';

const fixture: MatchProduct[] = Array.from({ length: 90 }, (_, i) => ({
  i: `t:${i}`,
  b: 'TestLab',
  n: `Serum ${i}`,
  c: ['serum'],
  ci: i % 2 === 0 ? ['aqua', 'niacinamide', 'glycerin'] : ['aqua', 'glycerin', 'squalane'],
  tr: ['no-fragrance', 'no-alcohol'],
  t: 1,
  img: '',
  q: 80,
  pop: 60,
  src: 'obf' as const,
}));

vi.mock('../services/match/productDb', async () => {
  const actual = await vi.importActual<typeof import('../services/match/productDb')>(
    '../services/match/productDb',
  );
  return {
    ...actual,
    loadProductDb: async () => buildIndexes(fixture),
  };
});

vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: {
      language: 'ru',
      pregnancy: false,
      sensitivity: 'low',
      strictMode: false,
      concerns: [],
      allergies: [],
      skinType: 'normal',
    },
  }),
}));

describe('MatchScreen', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders picker with gated categories and starts the goal stage', async () => {
    render(
      <MemoryRouter>
        <MatchScreen />
      </MemoryRouter>,
    );

    // loading first
    expect(screen.getByText('Загружаем базу продуктов…')).toBeTruthy();

    // db resolves
    const start = await screen.findByTestId('match-start');
    // toner is below the 80 gate → disabled
    expect((screen.getByTestId('match-cat-toner') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('match-cat-serum') as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByTestId('match-cat-serum'));
    fireEvent.click(start);

    // goal stage: understandable goal cards
    await screen.findByTestId('match-goal-postacne');
    expect(screen.getByTestId('match-goal-dryness')).toBeTruthy();
  });

  it('goal → yes/no questions → results with metric', async () => {
    render(
      <MemoryRouter>
        <MatchScreen />
      </MemoryRouter>,
    );
    await screen.findByTestId('match-start');
    fireEvent.click(screen.getByTestId('match-cat-serum'));
    fireEvent.click(screen.getByTestId('match-start'));

    await screen.findByTestId('match-goal-postacne');
    fireEvent.click(screen.getByTestId('match-goal-postacne'));

    // wait for the first question, then answer all yes/no until results appear
    await screen.findByTestId('match-answer-yes', {}, { timeout: 3000 });
    for (let i = 0; i < 16; i++) {
      const yes = screen.queryByTestId('match-answer-yes');
      if (!yes) break;
      await act(async () => {
        fireEvent.click(yes);
      });
    }

    // results stage: products render with percent metric chips
    await screen.findByTestId('match-open-wishlist');
    const metricChips = screen.getAllByTestId(/^match-metric-/);
    expect(metricChips.length).toBeGreaterThan(0);
  });
});
