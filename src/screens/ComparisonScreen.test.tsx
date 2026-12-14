import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisResult } from '../types';
import type { ComparisonResult } from '../services/comparisonService';
import { ComparisonScreen } from './ComparisonScreen';
import '@testing-library/jest-dom';

const mocks = vi.hoisted(() => ({
  profile: {
    language: 'ru' as 'ru' | 'en',
    skinType: 'dry' as const,
    pregnancy: true,
    allergies: ['Fragrance'],
  },
  analysisA: null as unknown,
  analysisB: null as unknown,
  comparison: null as unknown,
}));

vi.mock('../store', () => ({
  useAppStore: (selector: (state: { profile: typeof mocks.profile }) => unknown) =>
    selector({ profile: mocks.profile }),
}));

vi.mock('../i18n', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key,
  }),
}));

vi.mock('../services/analysisDb', () => ({
  getAnalysis: vi.fn((id: string) =>
    Promise.resolve(id === 'a' ? mocks.analysisA : mocks.analysisB),
  ),
}));

vi.mock('../services/comparisonService', () => ({
  compareTwoProducts: vi.fn(() => mocks.comparison),
}));

vi.mock('../services/match/catalogAnalysis', () => ({
  analyzeCatalogProduct: vi.fn(),
  weakestCompleteness: (a: string, b: string) =>
    a === 'unknown' || b === 'unknown'
      ? 'unknown'
      : a === 'partial' || b === 'partial'
        ? 'partial'
        : 'verified',
}));

function makeAnalysis(
  id: string,
  name: string,
  ingredients: string[],
  overrides: Record<string, unknown> = {},
): AnalysisResult {
  return {
    id,
    date: '2026-11-01T00:00:00.000Z',
    productName: name,
    productType: 'serum',
    productTypeRu: 'Сыворотка',
    rawComposition: ingredients.join(', '),
    overallScore: id === 'a' ? 8 : 6,
    algorithmVerdict: '',
    ingredients: ingredients.map((ingredient, position) => ({
      name: ingredient,
      rating: 'neutral',
      functions: [],
      concentration: '',
      isMarketing: false,
      position,
    })),
    scales: [],
    comedogenic: [],
    warnings: [],
    conflicts: [],
    synergies: [],
    hasMarketingDoses: false,
    marketingIngredients: [],
    marketingDoseCount: 0,
    comedogenicIndex: 0,
    comedogenicRisk: 'none',
    scoreExplanation: '',
    analysisConfidence: { level: 'high', source: 'database', score: id === 'a' ? 95 : 80 },
    pregnancySafety: id === 'a' ? 'unknown' : 'safe',
    ...overrides,
  } as AnalysisResult;
}

function makeComparison(overrides: Partial<ComparisonResult> = {}): ComparisonResult {
  return {
    duplicateActives: [],
    skinOnlyMetricsRelevant: true,
    layeringConflicts: [],
    layeringSynergies: [],
    sideBySide: {
      overallScore: { a: 8, b: 6, winner: 'A' },
      skinTypeFit: {
        a: { score: 0.6, label: '80/100' },
        b: { score: 0.2, label: '60/100' },
        winner: 'A',
      },
      comedogenic: {
        a: { score: null, level: 'unknown', label: 'Нет данных' },
        b: { score: null, level: 'unknown', label: 'Нет данных' },
        winner: 'Tie',
      },
      activeSupport: {
        a: { score: 70, label: '70/100', topActives: [] },
        b: { score: null, label: 'Нет данных', topActives: [] },
        winner: 'Tie',
      },
      safety: {
        a: { score: null, endocrineRisk: null, fungalAcneRisk: null },
        b: { score: null, endocrineRisk: null, fungalAcneRisk: null },
        winner: 'Tie',
      },
    },
    functionalComparison: [],
    activeEffectiveness: {
      winner: 'Tie',
      reason: 'Active evidence reason',
      activesA: [],
      activesB: [],
    },
    goalWinners: [],
    recommendation: {
      winner: 'A',
      reason: 'Decision reason',
      prosA: [],
      prosB: [],
      consA: [],
      consB: [],
    },
    goalVerdicts: [
      {
        goal: 'hydration',
        labelRu: 'Увлажнение',
        labelEn: 'Hydration',
        winner: 'A',
        strengthA: 3,
        strengthB: 1,
        verdictRu: 'A better for hydration',
        verdictEn: 'A better for hydration',
        contributorsA: [],
        contributorsB: [],
      },
    ],
    bestFor: [],
    outcome: 'meaningfully_different',
    formulaMatch: { overlapRatio: 0.5, sharedCount: 1, totalCount: 2, likelySameFormula: false },
    summary: 'Long duplicate summary',
    ...overrides,
  };
}

async function renderComparison() {
  render(
    <MemoryRouter initialEntries={['/compare?a=a&b=b']}>
      <ComparisonScreen />
    </MemoryRouter>,
  );
  return screen.findByTestId('comparison-decision');
}

describe('ComparisonScreen decision-first layout', () => {
  beforeEach(() => {
    mocks.profile = {
      language: 'ru',
      skinType: 'dry',
      pregnancy: true,
      allergies: ['Fragrance'],
    };
    mocks.analysisA = makeAnalysis('a', 'Serum A', ['Aqua', 'Parfum']);
    mocks.analysisB = makeAnalysis('b', 'Serum B', ['Aqua', 'Glycerin']);
    mocks.comparison = makeComparison();
  });

  it('puts the decision and confidence before product metrics', async () => {
    const decision = await renderComparison();
    const firstMetric = (await screen.findAllByTestId('comparison-metric'))[0];

    expect(decision).toHaveTextContent('comparison.decisionWinner Serum A');
    expect(decision).toHaveTextContent('comparison.confidence');
    expect(decision.compareDocumentPosition(firstMetric)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.queryByText('comparison.verdictTitle')).toBeNull();
  });

  it('shows no more than six relevant criteria including personal restrictions', async () => {
    await renderComparison();
    const metrics = screen.getAllByTestId('comparison-metric');

    expect(metrics).toHaveLength(6);
    expect(metrics[2]).toHaveTextContent('comparison.personalRestrictions');
    expect(metrics[2]).toHaveTextContent('comparison.allergyFound Parfum');
    expect(metrics[2]).toHaveTextContent('comparison.allergyNoneFound');
    expect(metrics[2]).toHaveTextContent('comparison.pregnancyUnknown');
    expect(metrics[2]).toHaveTextContent('comparison.pregnancyNoKnownIssues');
    expect(metrics[5]).toHaveTextContent('95%');
    expect(metrics[5]).toHaveTextContent('80%');
  });

  it('keeps goals, formula compatibility, and full INCI behind disclosure', async () => {
    await renderComparison();
    const goals = screen.getByTestId('comparison-goals-details');
    const formula = screen.getByTestId('comparison-formula-details');
    const inci = screen.getByTestId('comparison-inci-details');

    expect(goals).not.toHaveAttribute('open');
    expect(formula).not.toHaveAttribute('open');
    expect(inci).not.toHaveAttribute('open');

    fireEvent.click(screen.getByText('comparison.detailsGoals'));
    fireEvent.click(screen.getByText('comparison.detailsFormula'));
    fireEvent.click(screen.getByText('comparison.detailsInci'));

    expect(goals).toHaveAttribute('open');
    expect(formula).toHaveAttribute('open');
    expect(inci).toHaveAttribute('open');
    expect(screen.getByTestId('comparison-inci-a')).toHaveTextContent('Parfum');
    expect(screen.getByTestId('comparison-inci-b')).toHaveTextContent('Glycerin');
  });

  it('honestly reports insufficient evidence instead of naming a winner', async () => {
    mocks.comparison = makeComparison({
      outcome: 'insufficient_evidence',
      recommendation: {
        winner: 'Tie',
        reason: 'Not enough comparable evidence',
        prosA: [],
        prosB: [],
        consA: [],
        consB: [],
      },
    });
    const decision = await renderComparison();

    expect(decision).toHaveTextContent('comparison.decisionInsufficient');
    expect(decision).not.toHaveTextContent('comparison.decisionWinner');
    expect(decision).toHaveTextContent('comparison.confidenceLevel.low');
  });

  it('keeps four useful criteria for hair products without skin-only rows', async () => {
    mocks.profile = { ...mocks.profile, pregnancy: false, allergies: [] };
    mocks.comparison = makeComparison({ skinOnlyMetricsRelevant: false });
    await renderComparison();

    expect(screen.getAllByTestId('comparison-metric')).toHaveLength(4);
    expect(screen.getByText('comparison.formulaSafety')).toBeTruthy();
  });
});
