/**
 * SearchScreen Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockNavigate = vi.fn();

vi.mock('react-router', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ state: null }),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
}));

vi.mock('../store', () => ({
  useAppStore: vi.fn(() => ({
    profile: { language: 'ru' },
  })),
}));

vi.mock('../i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../i18n')>()),
  useTranslation: () => {
    const map: Record<string, string> = {
      'common.search': 'Поиск',
      'input.searching': 'Поиск...',
      'common.nothingFound': 'Ничего не найдено',
      'search.emptyDesc': 'Попробуйте другое название',
      'ingredient.ratingGood': 'Безопасен',
      'ingredient.ratingWarning': 'Осторожно',
      'ingredient.ratingBad': 'Опасен',
      'ingredient.ratingUnknown': 'Неизвестно',
    };
    return {
      t: (key: string) => map[key] || key,
      // tt зеркалит t (map → иначе ключ), сохраняя прежний рендер в тестах.
      tt: (key: string) => map[key] || key,
    };
  },
}));

vi.mock('../services/ingredientDbService', () => ({
  searchIngredientFuzzy: vi.fn(),
}));

import { SearchScreen } from './SearchScreen';
import { searchIngredientFuzzy } from '../services/ingredientDbService';

describe('SearchScreen', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    vi.mocked(searchIngredientFuzzy).mockClear();
  });

  it('renders search input', () => {
    render(<SearchScreen />);
    expect(screen.getByPlaceholderText('Поиск')).toBeTruthy();
  });

  it('shows empty state on no results', async () => {
    vi.mocked(searchIngredientFuzzy).mockResolvedValue([]);
    render(<SearchScreen />);
    const input = screen.getByPlaceholderText('Поиск');
    fireEvent.change(input, { target: { value: 'xyz123' } });
    await waitFor(() => {
      expect(screen.getByText('Ничего не найдено')).toBeTruthy();
    });
  });

  it('shows results and navigates on click', async () => {
    vi.mocked(searchIngredientFuzzy).mockResolvedValue([
      {
        name: 'Niacinamide',
        rating: 'good',
        aliases: ['Vitamin B3'],
        functions: ['Brightening'],
      } as any,
    ]);
    render(<SearchScreen />);
    const input = screen.getByPlaceholderText('Поиск');
    fireEvent.change(input, { target: { value: 'niac' } });
    await waitFor(() => {
      expect(screen.getByText('Niacinamide')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('Niacinamide'));
    expect(mockNavigate).toHaveBeenCalledWith('/ingredient/Niacinamide');
  });
});
