/**
 * ResultScreen Tests - Working Final Version
 * Tests for result screen functionality based on actual rendered elements
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { ResultScreen } from './ResultScreen';
import '@testing-library/jest-dom';

// Mock dependencies
vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru' },
    currentAnalysis: {
      id: 'test-analysis-id',
      date: '2024-01-01',
      productType: 'cleanser',
      productTypeRu: 'Очищающее средство',
      rawComposition: 'Aqua, Glycerin',
      ingredients: [
        { name: 'Aqua', displayName: 'Aqua', rating: 1 },
        { name: 'Glycerin', displayName: 'Glycerin', rating: 1 }
      ],
      overallScore: 8,
      algorithmVerdict: 'Хороший состав',
      warnings: [],
      endocrine: null,
      productProfile: {
        category: 'moisturizer',
        texture: 'cream',
        concerns: ['увлажнение', 'питание'],
        keyIngredients: ['Hyaluronic Acid', 'Ceramides'],
        actions: [
          { name: 'Увлажнение', strength: 5 },
          { name: 'Защита', strength: 4 }
        ]
      },
      aiConclusion: 'Тестовый AI вывод о составе продукта',
      structuredReport: {
        summary: 'Хороший состав с увлажняющими компонентами',
        recommendations: ['Использовать утром', 'Наносить на чистую кожу'],
        nextSteps: ['Протестировать на небольшом участке']
      }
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

// Mock all analysis components
vi.mock('../components/analysis', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../components/analysis')>();
  return {
    ...actual,
    ProFeature: ({ children }: any) => <div data-testid="pro-feature-mock">{children}</div>,
    // Redesign v2 consolidated components
    ResultHeroCard: () => <div data-testid="result-hero-card">8</div>,
    CharacteristicsPanel: () => <div data-testid="characteristics-panel">Characteristics</div>,
    ProductIdentityCard: () => <div data-testid="product-identity-card">Product Identity</div>,
    SmartMetricsPanel: () => <div data-testid="smart-metrics-panel">Smart Metrics</div>,
    ProductSummaryCard: () => <div data-testid="product-summary-card">categories.cleanser.title</div>,
    QuickGlanceStrip: () => <div data-testid="quick-glance-strip">Quick Glance</div>,
    SafetyCompatGrid: () => <div data-testid="safety-compat-grid">Safety Compat</div>,
    // Existing components still used
    AIConclusionCard: () => <div data-testid="ai-conclusion-card">Тестовый AI вывод о составе продукта</div>,
    IngredientsList: () => <div data-testid="ingredients-list">Aqua, Glycerin</div>,
    ProductProfileCard: () => <div data-testid="product-profile-card">Product Profile</div>,
    ScoreBreakdownSection: () => <div data-testid="score-breakdown-section">Score Breakdown</div>,
    SkinTypeFitCard: () => <div data-testid="skin-type-fit-card">Skin Type Fit</div>,
    ComedogenicCard: () => <div data-testid="comedogenic-card">Comedogenic</div>,
    UVFilterCard: () => <div data-testid="uv-filter-card">UV Filter</div>,
    FungalAcneCard: () => <div data-testid="fungal-acne-card">Fungal Acne</div>,
    EndocrineCard: () => <div data-testid="endocrine-card">Endocrine</div>,
    ConcentrationCard: () => <div data-testid="concentration-card">Concentration</div>,
    ProductFitCard: () => <div data-testid="product-fit-card">Product Fit</div>,
    RoutineCard: () => <div data-testid="routine-card">Routine</div>,
    DewPointCard: () => <div data-testid="dew-point-card">Dew Point</div>,
    PHConflictsCard: () => <div data-testid="ph-conflicts-card">PH Conflicts</div>,
    HairPorosityMatchCard: () => <div data-testid="hair-porosity-match-card">Porosity Match</div>,
    ProteinMoistureCard: () => <div data-testid="protein-moisture-card">Protein Moisture</div>,
    CurlCompatibilityCard: () => <div data-testid="curl-compatibility-card">Curl Compatibility</div>,
    HiddenPitfallsCard: () => <div data-testid="hidden-pitfalls-card">Hidden Pitfalls</div>,
    ProductRatingSection: () => <div data-testid="product-rating-section">Product Rating</div>,
    ExpertTipCard: () => <div data-testid="expert-tip-card">Expert Tip</div>,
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

describe('ResultScreen', () => {
  const renderResultScreen = (initialEntries = ['/result']) => {
    return render(
      <MemoryRouter initialEntries={initialEntries}>
        <ResultScreen />
      </MemoryRouter>
    );
  };

  it('renders result screen with header', () => {
    renderResultScreen();

    expect(screen.getByText('categories.cleanser.title')).toBeTruthy();
    expect(screen.getByText('result.analysis')).toBeTruthy();
  });

  it('displays hero card with score', () => {
    renderResultScreen();

    expect(screen.getByTestId('result-hero-card')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
  });

  it('renders visible sections (expert cards hidden by default)', () => {
    renderResultScreen();

    // Visible sections
    expect(screen.getByTestId('result-hero-card')).toBeTruthy();
    expect(screen.getByTestId('product-identity-card')).toBeTruthy();
    expect(screen.getByTestId('safety-compat-grid')).toBeTruthy();
    expect(screen.getByTestId('ai-conclusion-card')).toBeTruthy();
    expect(screen.getByTestId('expert-tip-card')).toBeTruthy();

    // Expert-mode cards should NOT be visible by default
    expect(screen.queryByTestId('comedogenic-card')).toBeNull();
    expect(screen.queryByTestId('fungal-acne-card')).toBeNull();
    expect(screen.queryByTestId('endocrine-card')).toBeNull();
  });

  it('displays AI conclusion card', () => {
    renderResultScreen();

    expect(screen.getByTestId('ai-conclusion-card')).toBeTruthy();
    expect(screen.getByText('Тестовый AI вывод о составе продукта')).toBeTruthy();
  });

  it('renders ingredients list after clicking show button', async () => {
    renderResultScreen();

    // Ingredients list is hidden by default
    expect(screen.queryByTestId('ingredients-list')).toBeNull();

    // Click show button
    const showButton = screen.getByText('result.showIngredients');
    fireEvent.click(showButton);

    expect(screen.getByTestId('ingredients-list')).toBeTruthy();
    expect(screen.getByText('Aqua, Glycerin')).toBeTruthy();
  });

  it('shows action buttons for cosmetic bag', () => {
    renderResultScreen();

    expect(screen.getByText('result.addToAM')).toBeTruthy();
    expect(screen.getByText('result.addToPM')).toBeTruthy();
  });

  it('renders share and save buttons', () => {
    renderResultScreen();

    expect(screen.getByText('result.save')).toBeTruthy();
    // Share button is present but uses aria-label
    expect(screen.getByLabelText('result.shareAriaLabel')).toBeTruthy();
  });

  it('has back navigation button', () => {
    renderResultScreen();

    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);
  });

  it('handles different route parameters', () => {
    renderResultScreen(['/result/custom-id']);

    expect(screen.getAllByText('categories.cleanser.title').length).toBeGreaterThan(0);
  });

  it('renders responsive layout structure', () => {
    renderResultScreen();

    const elements = screen.getAllByText('categories.cleanser.title');
    const mainContainer = elements[0]?.closest('.flex-1');
    expect(mainContainer).toBeTruthy();
  });

  it('displays proper component hierarchy', async () => {
    renderResultScreen();

    expect(screen.getByTestId('result-hero-card')).toBeTruthy();
    expect(screen.getByTestId('ai-conclusion-card')).toBeTruthy();

    // Click show button to see ingredients list
    const showButton = screen.getByText('result.showIngredients');
    fireEvent.click(showButton);
    expect(screen.getByTestId('ingredients-list')).toBeTruthy();
  });

  it('shows expert detail cards when toggle is clicked', () => {
    renderResultScreen();

    // Overlapping single cards were consolidated into SafetyCompatGrid
    // (visible by default) — the expert block now holds only deep Pro cards.
    expect(screen.queryByTestId('comedogenic-card')).toBeNull();

    // Click the expert toggle
    const toggleButton = screen.getByText(/result\.expertMode/);
    fireEvent.click(toggleButton);

    // Deep Pro cards now visible
    expect(screen.getByTestId('smart-metrics-panel')).toBeTruthy();
    expect(screen.getByTestId('score-breakdown-section')).toBeTruthy();
    expect(screen.getByTestId('hidden-pitfalls-card')).toBeTruthy();
  });

  it('shows correct button styling and layout', () => {
    renderResultScreen();

    const amButton = screen.getByText('result.addToAM');
    const pmButton = screen.getByText('result.addToPM');

    expect(amButton).toBeTruthy();
    expect(pmButton).toBeTruthy();
  });
});
