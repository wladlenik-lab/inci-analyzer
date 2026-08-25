/**
 * ResultScreen Tests — narrative redesign v3.
 * Проверяет последовательность нарративных секций и Pro-гейт.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi } from 'vitest';
import { ResultScreen } from './ResultScreen';
import '@testing-library/jest-dom';

// Mock dependencies
vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: {
      language: 'ru',
      concerns: ['hydration'],
      pregnancy: false,
      sensitivity: 'medium',
      skinType: 'dry',
    },
    cosmeticBag: [],
    currentAnalysis: {
      id: 'test-analysis-id',
      date: '2024-01-01',
      productType: 'cleanser',
      productTypeRu: 'Очищающее средство',
      rawComposition: 'Aqua, Glycerin',
      ingredients: [
        { name: 'Aqua', displayName: 'Aqua', rating: 1, functions: [], position: 1 },
        { name: 'Glycerin', displayName: 'Glycerin', rating: 1, functions: [], position: 2 },
      ],
      overallScore: 8,
      algorithmVerdict: 'Хороший состав',
      warnings: [],
      marketingIngredients: [],
      productProfile: {
        archetype: 'hydrator',
        archetypeLabelRu: 'Увлажнитель',
        oneLiner: 'Базовое увлажнение',
        actions: [
          { axis: 'hydration', labelRu: 'Увлажнение', strength: 2, weight: 3, contributors: ['Glycerin'] },
        ],
        flags: [],
        bestFor: [],
        avoidIf: [],
        concentrationConfidence: 0.5,
      },
      concentrationAnalysis: { detected: [], keyActives: [], activeSignals: [], confidenceScore: 0.5 },
      analysisConfidence: { level: 'medium', source: 'database', score: 100 },
    },
    addToCosmeticBag: vi.fn(),
    addToast: vi.fn(),
    saveAnalysis: vi.fn(),
    loadAnalysis: vi.fn().mockResolvedValue(undefined),
    shareAnalysis: vi.fn(),
  }),
}));

vi.mock('../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock only the heavy/Pro components; narrative sections render for real.
vi.mock('../components/analysis', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../components/analysis')>();
  return {
    ...actual,
    ProFeature: ({ children }: any) => <div data-testid="pro-feature-mock">{children}</div>,
    IngredientsList: () => <div data-testid="ingredients-list">Aqua, Glycerin</div>,
    SmartMetricsPanel: () => <div data-testid="smart-metrics-panel">Smart Metrics</div>,
    ScoreBreakdownSection: () => <div data-testid="score-breakdown-section">Score Breakdown</div>,
    HiddenPitfallsCard: () => <div data-testid="hidden-pitfalls-card">Hidden Pitfalls</div>,
    HairPorosityMatchCard: () => <div data-testid="hair-porosity-match-card">Porosity</div>,
    ProteinMoistureCard: () => <div data-testid="protein-moisture-card">Protein</div>,
    CurlCompatibilityCard: () => <div data-testid="curl-compatibility-card">Curl</div>,
    DewPointCard: () => <div data-testid="dew-point-card">Dew Point</div>,
    ProConcentrationAnalysis: () => <div data-testid="pro-concentration">Conc</div>,
    ProFormulaQuality: () => <div data-testid="pro-formula">Formula</div>,
    ProSynergiesConflicts: () => <div data-testid="pro-synergies">Synergies</div>,
  };
});

// Mock services
vi.mock('../hooks', () => ({
  useSubscriptionFeatures: () => ({
    hasActiveProSubscription: true,
  }),
}));

vi.mock('../services', () => ({
  saveSharedAnalysis: vi.fn(),
}));

vi.mock('../services/analysisDb', () => ({
  getAnalysis: vi.fn().mockResolvedValue(null),
}));

describe('ResultScreen (narrative redesign)', () => {
  const renderResultScreen = (initialEntries = ['/result']) => {
    return render(
      <MemoryRouter initialEntries={initialEntries}>
        <ResultScreen />
      </MemoryRouter>,
    );
  };

  it('renders header and narrative title block', () => {
    renderResultScreen();

    expect(screen.getByText('result.analysis')).toBeTruthy();
    expect(screen.getByTestId('narrative-title-header')).toBeTruthy();
  });

  it('renders the full narrative section sequence', () => {
    renderResultScreen();

    expect(screen.getByTestId('narrative-title-header')).toBeTruthy();
    expect(screen.getByTestId('narrative-hero-card')).toBeTruthy();
    expect(screen.getByTestId('narrative-promises')).toBeTruthy();
    expect(screen.getByTestId('narrative-actives')).toBeTruthy();
    expect(screen.getByTestId('narrative-attention')).toBeTruthy();
    expect(screen.getByTestId('narrative-routine')).toBeTruthy();
  });

  it('hero shows the score', () => {
    renderResultScreen();

    expect(screen.getByTestId('narrative-hero-card')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
  });

  it('rationale is hidden until the collapse is opened', () => {
    renderResultScreen();

    expect(screen.queryByTestId('narrative-rationale')).toBeNull();
    fireEvent.click(screen.getByText('narrative.rationaleTitle'));
    expect(screen.getByTestId('narrative-rationale')).toBeTruthy();
  });

  it('renders ingredients list after clicking the INCI button', () => {
    renderResultScreen();

    expect(screen.queryByTestId('ingredients-list')).toBeNull();
    fireEvent.click(screen.getByText('narrative.fullInci'));
    expect(screen.getByTestId('ingredients-list')).toBeTruthy();
  });

  it('shows action buttons for cosmetic bag', () => {
    renderResultScreen();

    expect(screen.getByText('result.addToAM')).toBeTruthy();
    expect(screen.getByText('result.addToPM')).toBeTruthy();
  });

  it('renders share and save buttons', () => {
    renderResultScreen();

    expect(screen.getByText('result.save')).toBeTruthy();
    expect(screen.getByLabelText('result.shareAriaLabel')).toBeTruthy();
  });

  it('expert cards hidden by default and shown after toggle', () => {
    renderResultScreen();

    expect(screen.queryByTestId('smart-metrics-panel')).toBeNull();

    fireEvent.click(screen.getByText(/result\.expertMode/));

    expect(screen.getByTestId('smart-metrics-panel')).toBeTruthy();
    expect(screen.getByTestId('score-breakdown-section')).toBeTruthy();
    expect(screen.getByTestId('hidden-pitfalls-card')).toBeTruthy();
  });

  it('handles different route parameters', () => {
    renderResultScreen(['/result/custom-id']);

    expect(screen.getByTestId('narrative-hero-card')).toBeTruthy();
  });
});
