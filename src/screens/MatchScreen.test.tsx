/**
 * MatchScreen.test.tsx — smoke test of the «Мэтч» state machine:
 * picker renders launchable categories, start builds the deck, swipes
 * advance, results render with the honest metric.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { faceFixture, MATCH_NOW } from '../test/matchFixtures';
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
    loadProductDb: async () =>
      buildIndexes([
        ...fixture,
        faceFixture({ i: 'test:cream', n: 'Verified moisturizer' }),
        faceFixture({ i: 'test:cream2', n: 'Alternative moisturizer' }),
      ]),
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
    cosmeticBag: [],
    addToCosmeticBag: vi.fn(),
    addToast: vi.fn(),
    createScenario: vi.fn(),
  }),
}));

describe('MatchScreen', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.setSystemTime(MATCH_NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const open = async () => {
    render(
      <MemoryRouter>
        <MatchScreen />
      </MemoryRouter>,
    );
    await screen.findByTestId('match-quick-start');
  };

  it('starts with one-click recommendations and no mandatory quiz', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-quick-start'));
    await screen.findByTestId('match-result-test:cream');
    expect(screen.queryByTestId('match-answer-yes')).toBeNull();
    expect(screen.queryAllByTestId(/^match-metric-/)).toHaveLength(0);
    const link = screen.getByTestId('match-retailer-test:cream-holyshop');
    expect(link.getAttribute('href')).toContain('https://hollyshop.ru/catalog/product/');
  });

  it('keeps unknown answers optional and never persists health answers', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-comfort-unknown'));
    fireEvent.click(screen.getByTestId('match-reactive-unknown'));
    fireEvent.click(screen.getByTestId('match-quick-start'));
    await screen.findByTestId('match-result-test:cream');
    const saved = JSON.parse(localStorage.getItem('inci-match-shopping-v1')!);
    expect(Object.keys(saved).sort()).toEqual(['budget', 'retailers']);
  });

  it('shows retailer coverage gaps without recommending unverified legacy products', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-quick-start'));
    fireEvent.change(screen.getByLabelText('Предпочитаемые магазины'), {
      target: { value: 'goldapple' },
    });
    expect(screen.queryAllByTestId(/^match-result-/)).toHaveLength(0);
    expect(screen.getByText('В выбранном магазине нет проверенной карточки товара.')).toBeTruthy();
  });

  it('rejects invalid custom budgets and moves stale offers out of recommendations', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-quick-start'));
    fireEvent.click(screen.getByText('Своя сумма'));
    fireEvent.change(screen.getByLabelText('Своя сумма'), { target: { value: '-1' } });
    expect((screen.getByTestId('match-quick-start') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId('match-quick-results')).toBeNull();
    fireEvent.click(screen.getByTestId('match-budget-3000'));
    vi.setSystemTime(MATCH_NOW + 8 * 86400000);
    fireEvent.click(screen.getByTestId('match-quick-start'));
    expect(screen.getByTestId('match-check-offers')).toBeTruthy();
    expect(
      screen.getByText('Для этих условий пока нет проверенного направленного варианта.'),
    ).toBeTruthy();
  });

  it('retains category browsing and routes face categories to quick selection', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-discovery'));
    const start = await screen.findByTestId('match-start');
    expect((screen.getByTestId('match-cat-toner') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('match-cat-serum'));
    fireEvent.click(start);
    await screen.findByTestId('match-quick-start');
    expect(screen.queryByTestId('match-answer-yes')).toBeNull();
  });

  it('retains routine phases and makes optional extras opt-in', async () => {
    await open();
    fireEvent.click(screen.getByTestId('match-mode-routine'));
    await screen.findByTestId('match-rgoal-hydration');
    expect(
      (screen.getByLabelText('Добавить необязательные шаги') as HTMLInputElement).checked,
    ).toBe(false);
    fireEvent.click(screen.getByTestId('match-rgoal-hydration'));
    fireEvent.click(screen.getByTestId('match-routine-start'));
    await screen.findByTestId('match-routine-add-all');
    expect(screen.getByTestId('match-routine-serum:am')).toBeTruthy();
    expect(screen.getByTestId('match-routine-serum:pm')).toBeTruthy();
  });
});
