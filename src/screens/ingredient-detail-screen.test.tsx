/**
 * IngredientDetailScreen Tests
 */
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IngredientDetailScreen } from './IngredientDetailScreen';
import { findIngredientByName } from '../services/ingredientDbService';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import '@testing-library/jest-dom';

const mockNavigate = vi.fn();

const { mockUseParams } = vi.hoisted(() => ({
  mockUseParams: vi.fn((): { name?: string } => ({ name: 'Glycerin' })),
}));

vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru' },
  }),
}));

vi.mock('../services/ingredientDbService', () => ({
  findIngredientByName: vi.fn(),
}));

vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: mockUseParams,
  };
});

const mockFindIngredientByName = vi.mocked(findIngredientByName);

const baseIngredient: IngredientDBEntry = {
  name: 'Glycerin',
  aliases: [],
  category: 'humectant',
  rating: 'good',
  pregnancySafe: true,
  comedogenic: 0,
  functions: ['humectant'],
  conflicts: [],
  synergies: [],
  skinTypeFit: { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  uvFilterGeneration: null,
  minEffectivePct: null,
  maxSafePct: null,
  typicalConcentration: '',
  fungalAcneSafe: null,
  endocrineDisruptor: null,
  carcinogenFlag: null,
  allergenFlag: null,
  description: 'Test humectant',
  notes: '',
  source: 'test',
  tier: 1,
  verified: true,
};

describe('IngredientDetailScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({ name: 'Glycerin' });
    mockFindIngredientByName.mockResolvedValue(baseIngredient);
  });

  const renderScreen = () =>
    render(
      <MemoryRouter>
        <IngredientDetailScreen />
      </MemoryRouter>,
    );

  it('shows not found when ingredient is missing from database', async () => {
    mockFindIngredientByName.mockResolvedValue(null);

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('Ингредиент не найден')).toBeTruthy();
    });
    expect(mockFindIngredientByName).toHaveBeenCalledWith('Glycerin');
  });

  it('shows not found when route name param is missing', async () => {
    mockUseParams.mockReturnValue({});
    mockFindIngredientByName.mockClear();

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('Ингредиент не найден')).toBeTruthy();
    });
    expect(mockFindIngredientByName).not.toHaveBeenCalled();
  });

  it('renders loaded ingredient with pregnancy safe status', async () => {
    renderScreen();

    await waitFor(() => {
      // Шаг 10-3: для ru в шапке русское имя, INCI — субтайтлом.
      expect(screen.getByRole('heading', { name: 'Глицерин' })).toBeTruthy();
    });
    expect(screen.getByText('Glycerin')).toBeTruthy();
    expect(screen.getByText('безопасно')).toBeTruthy();
    expect(screen.getByText('Беременность')).toBeTruthy();
  });

  it('renders pregnancy caution for unsafe ingredients', async () => {
    mockFindIngredientByName.mockResolvedValue({
      ...baseIngredient,
      pregnancySafe: false,
    });

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('с осторожностью')).toBeTruthy();
    });
  });

  it('renders pregnancy unknown when data is missing', async () => {
    mockFindIngredientByName.mockResolvedValue({
      ...baseIngredient,
      pregnancySafe: null,
    });

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('нет данных')).toBeTruthy();
    });
    expect(screen.getByText('нет данных').className).toContain('text-text-secondary');
    expect(screen.getByText('Беременность')).toBeTruthy();
  });
});
