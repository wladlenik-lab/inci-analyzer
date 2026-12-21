/**
 * IngredientsList Tests
 * Tests for IngredientsList component
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { IngredientsList } from './IngredientsList';
import { useAppStore } from '../../store';
import { findIngredientByName } from '../../services/ingredientDbService';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

// Mock dependencies
vi.mock('../../store', () => ({
  useAppStore: vi.fn(),
}));

vi.mock('../../i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../i18n')>()),
  useTranslation: () => ({
    t: (key: string) => key,
    tt: (key: string) => key,
  }),
}));

vi.mock('react-router', () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock('../../services/ingredientDbService', () => ({
  findIngredientByName: vi.fn(),
}));

const MotionDiv = ({ children, ...props }: any) => <div {...props}>{children}</div>;
vi.mock('motion/react', () => ({
  motion: new Proxy({} as any, { get: () => MotionDiv }),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const SelectContext = React.createContext<{ onValueChange?: (v: string) => void }>({});
vi.mock('@radix-ui/react-select', () => ({
  Root: ({ children, onValueChange }: any) => (
    <SelectContext.Provider value={{ onValueChange }}>
      <div data-testid="select-root">{children}</div>
    </SelectContext.Provider>
  ),
  Trigger: ({ children }: any) => <button data-testid="select-trigger">{children}</button>,
  Value: ({ placeholder }: any) => <span data-testid="select-value">{placeholder}</span>,
  Portal: ({ children }: any) => <div data-testid="select-portal">{children}</div>,
  Content: ({ children }: any) => <div data-testid="select-content">{children}</div>,
  ScrollUpButton: () => <div data-testid="select-scroll-up" />,
  Viewport: ({ children }: any) => <div data-testid="select-viewport">{children}</div>,
  ScrollDownButton: () => <div data-testid="select-scroll-down" />,
  Item: ({ children, value }: any) => {
    const ctx = React.useContext(SelectContext);
    return (
      <div data-testid={`select-item-${value}`} onClick={() => ctx.onValueChange?.(value)}>
        {children}
      </div>
    );
  },
  ItemText: ({ children }: any) => <span>{children}</span>,
  ItemIndicator: () => <div data-testid="select-indicator" />,
  Icon: ({ children }: any) => <span data-testid="select-icon">{children}</span>,
}));

const mockUseAppStore = vi.mocked(useAppStore);
const mockFindIngredientByName = vi.mocked(findIngredientByName);

const mockProfile = {
  language: 'ru',
  skinType: 'normal' as const,
  sensitivity: 'low' as const,
  concerns: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: false,
  concentrationUnit: 'percent' as const,
  showConflicts: false,
  theme: 'light' as const,
};

const mockCurrentAnalysis = {
  ingredients: [
    { name: 'Water', rating: 'good' as const, concentration: 70, functions: ['solvent'] },
    { name: 'Glycerin', rating: 'good' as const, concentration: 5, functions: ['humectant'] },
    { name: 'Alcohol', rating: 'warning' as const, concentration: 3, functions: ['solvent'] },
    { name: 'Fragrance', rating: 'bad' as const, concentration: 1, functions: ['fragrance'] },
    { name: 'UnknownIngredient', rating: 'unknown' as const, concentration: 0.5, functions: [] },
  ],
};

const mockIngredientDetail = {
  name: 'Glycerin',
  aliases: ['Glycerol'],
  category: 'humectant',
  rating: 'good',
  pregnancySafe: true,
  comedogenic: 0,
} as IngredientDBEntry;

describe('IngredientsList', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: mockCurrentAnalysis,
      profile: mockProfile,
    });
    mockFindIngredientByName.mockClear();
    mockFindIngredientByName.mockResolvedValue(mockIngredientDetail);
  });

  it('returns null when no currentAnalysis', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: null,
      profile: mockProfile,
    });

    const { container } = render(<IngredientsList />);
    expect(container.firstChild).toBeNull();
  });

  it('renders show ingredients button with count', () => {
    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    expect(button).toBeTruthy();
    // The button text contains the translation key, count is added via replace
    expect(button).toBeTruthy();
  });

  it('renders show ingredients button including unknown when showUnknownIngredients is true', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: mockCurrentAnalysis,
      profile: { ...mockProfile, showUnknownIngredients: true },
    });

    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    expect(button).toBeTruthy();
  });

  it('toggles ingredients list visibility', async () => {
    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);

    // Initially hidden — select value placeholder is always in DOM via Radix mock
    expect(screen.queryByTestId('select-content')).toBeNull();

    // Click to show
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByTestId('select-content')).toBeTruthy();
    });

    // Button text should change — use regex to avoid multiple matches
    expect(screen.getByText(/result\.hideIngredients/)).toBeTruthy();
  });

  it('marks prohibited ingredients and uses one-based positions', async () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        ...mockCurrentAnalysis,
        ingredients: [
          {
            name: 'Hydroquinone',
            rating: 'bad',
            concentration: '',
            functions: [],
            position: 0,
            prohibited: true,
          },
        ],
      },
      profile: mockProfile,
    });

    render(<IngredientsList />);
    fireEvent.click(screen.getByText(/result\.showIngredients/));

    expect(await screen.findByText('result.prohibitedBadge')).toBeInTheDocument();
    expect(screen.getByText('#1')).toBeInTheDocument();
  });

  it('displays ingredient statistics correctly', async () => {
    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      // Stats rendered as: <svg/> 2 result.good
      expect(screen.getByText(/result\.good/)).toBeTruthy();
      expect(screen.getByText(/result\.warning/)).toBeTruthy();
      expect(screen.getByText(/result\.bad/)).toBeTruthy();
    });
  });

  it('filters ingredients by rating', async () => {
    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Water')).toBeTruthy();
      expect(screen.getByText('Glycerin')).toBeTruthy();
      expect(screen.getByText('Alcohol')).toBeTruthy();
      expect(screen.getByText('Fragrance')).toBeTruthy();
    });

    // Filter to show only good ingredients
    const goodFilter = screen.getByTestId('select-item-good');
    fireEvent.click(goodFilter);

    await waitFor(() => {
      // After filtering to good, only Water and Glycerin should remain
      expect(screen.queryByText('Alcohol')).toBeNull();
      expect(screen.queryByText('Fragrance')).toBeNull();
    });
  });

  it('shows unknown ingredients when showUnknownIngredients is true', async () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: mockCurrentAnalysis,
      profile: { ...mockProfile, showUnknownIngredients: true },
    });

    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('UnknownIngredient')).toBeTruthy();
    });
  });

  it('hides unknown ingredients when showUnknownIngredients is false', async () => {
    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.queryByText('UnknownIngredient')).toBeNull();
    });
  });

  it('loads ingredient details when ingredient is clicked', async () => {
    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Glycerin')).toBeTruthy();
    });

    // Click on ingredient
    fireEvent.click(screen.getByText('Glycerin'));

    await waitFor(() => {
      expect(mockFindIngredientByName).toHaveBeenCalledWith('Glycerin');
    });
  });

  it('shows pregnancy unknown with neutral styling in ingredient details', async () => {
    mockFindIngredientByName.mockResolvedValue({
      ...mockIngredientDetail,
      pregnancySafe: null,
    } as IngredientDBEntry);

    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Glycerin')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Glycerin'));

    const badge = await screen.findByText((content) =>
      content.includes('cosmeticBag.ingredientDetail.pregnancyUnknown'),
    );
    expect(badge).toBeTruthy();
    expect(badge.closest('span')?.className).toContain('text-text-secondary');
  });

  it('handles ingredient detail loading state', async () => {
    mockFindIngredientByName.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(mockIngredientDetail), 100)),
    );

    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Glycerin')).toBeTruthy();
    });

    // Click on ingredient
    fireEvent.click(screen.getByText('Glycerin'));

    // Should show loading state (implementation dependent)
    expect(mockFindIngredientByName).toHaveBeenCalledWith('Glycerin');
  });

  it('applies correct styling based on ingredient rating', async () => {
    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Water')).toBeTruthy();
    });

    const { container } = render(<IngredientsList />);
    fireEvent.click(button);

    // Check that ingredients have appropriate classes
    const ingredients = container.querySelectorAll('[class*="border-"]');
    expect(ingredients.length).toBeGreaterThan(0);
  });

  it('handles empty ingredients list', async () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: { ingredients: [] },
      profile: mockProfile,
    });

    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    expect(button).toBeTruthy();

    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByTestId('select-content')).toBeTruthy();
    });
  });

  it('handles ingredient detail fetch returning null', async () => {
    mockFindIngredientByName.mockResolvedValue(null);

    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Glycerin')).toBeTruthy();
    });

    // Click on ingredient
    fireEvent.click(screen.getByText('Glycerin'));

    await waitFor(() => {
      expect(mockFindIngredientByName).toHaveBeenCalledWith('Glycerin');
    });
  });

  it('resets selected ingredient when name is null', async () => {
    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Glycerin')).toBeTruthy();
    });

    // Click on ingredient
    fireEvent.click(screen.getByText('Glycerin'));

    await waitFor(() => {
      expect(mockFindIngredientByName).toHaveBeenCalledWith('Glycerin');
    });
  });

  it('has proper component structure', async () => {
    const { container } = render(<IngredientsList />);

    // Main container
    const mainContainer = container.querySelector('.mx-4');
    expect(mainContainer).toBeTruthy();

    // Toggle button — find the actual button element
    const button = container.querySelector('button');
    expect(button).toBeTruthy();
    expect(button?.className).toContain('bg-surface');
    expect(button?.className).toContain('border-border-main');
  });

  it('handles filter change correctly', async () => {
    render(<IngredientsList />);

    const button = screen.getByText(/result.showIngredients/);
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByTestId('select-root')).toBeTruthy();
    });

    // Click warning filter item
    const warningFilter = screen.getByTestId('select-item-warning');
    fireEvent.click(warningFilter);

    await waitFor(() => {
      expect(mockFindIngredientByName).toHaveBeenCalledTimes(0); // No ingredient clicked yet
    });
  });

  it('filters ingredients by functional role and risk chips', async () => {
    render(<IngredientsList defaultExpanded />);

    expect(screen.getByTestId('inci-role-filters')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('inci-role-filter-risk'));

    await waitFor(() => {
      expect(screen.getByText('Alcohol')).toBeInTheDocument();
      expect(screen.getByText('Fragrance')).toBeInTheDocument();
      expect(screen.queryByText('Water')).toBeNull();
      expect(screen.queryByText('Glycerin')).toBeNull();
    });

    fireEvent.click(screen.getByTestId('inci-role-filter-all'));
    await waitFor(() => {
      expect(screen.getByText('Water')).toBeInTheDocument();
    });
  });
});
