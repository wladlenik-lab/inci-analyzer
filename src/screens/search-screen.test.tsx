/**
 * SearchScreen Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockNavigate = vi.fn();

let mockSearchParams = new URLSearchParams();

vi.mock('react-router', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ state: null }),
  useSearchParams: () => [mockSearchParams, vi.fn()],
}));

vi.mock('../store', () => ({
  useAppStore: vi.fn(() => ({
    profile: { language: 'ru' },
  })),
}));

vi.mock('../i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../i18n')>()),
  useTranslation: (language = 'ru') => {
    const isEn = language === 'en';
    const map: Record<string, unknown> = {
      'common.search': isEn ? 'Search' : 'Поиск',
      'input.searching': isEn ? 'Searching...' : 'Поиск...',
      'common.nothingFound': isEn ? 'Nothing found' : 'Ничего не найдено',
      'search.emptyDesc': isEn ? 'Try another query' : 'Попробуйте другое название',
      'ingredient.ratingGood': isEn ? 'Safe' : 'Безопасен',
      'ingredient.ratingWarning': isEn ? 'Caution' : 'Осторожно',
      'ingredient.ratingBad': isEn ? 'Unsafe' : 'Опасен',
      'ingredient.ratingUnknown': isEn ? 'Unknown' : 'Неизвестно',
      'home.brandsGroup': isEn ? 'Brands' : 'Бренды',
      'home.productsGroup': isEn ? 'Products' : 'Средства',
      'brand.productsCountForms': isEn
        ? ['product in catalog', 'products in catalog', 'products in catalog']
        : ['средство в каталоге', 'средства в каталоге', 'средств в каталоге'],
    };
    return {
      lang: isEn ? 'en' : 'ru',
      t: (key: string, params?: Record<string, unknown>) => {
        if (key === 'brand.productsCount' && params) {
          return `${params.count ?? ''} ${params.unit ?? ''}`.trim();
        }
        return (map[key] as string) || key;
      },
      // tt зеркалит t (map → иначе ключ), сохраняя прежний рендер в тестах.
      tt: (key: string) => (map[key] as string) || key,
    };
  },
}));

vi.mock('../services/ingredientDbService', () => ({
  searchIngredientFuzzy: vi.fn(),
}));

vi.mock('../services/match/productDb', () => ({
  loadProductDb: vi.fn(),
}));

import { SearchScreen } from './SearchScreen';
import { useAppStore } from '../store';
import { searchIngredientFuzzy } from '../services/ingredientDbService';
import { loadProductDb } from '../services/match/productDb';
import type { MatchProduct } from '../services/match/types';

function makeProduct(i: string, b: string, n: string): MatchProduct {
  return {
    i,
    b,
    n,
    c: ['cleanser'],
    ci: ['aqua', 'glycerin'],
    tr: ['no-fragrance'],
    t: 1,
    img: '',
    q: 84,
    pop: 50,
    src: 'obf',
  };
}

describe('SearchScreen', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockSearchParams = new URLSearchParams();
    vi.mocked(useAppStore).mockReturnValue({
      profile: { language: 'ru' },
    } as any);
    vi.mocked(searchIngredientFuzzy).mockClear();
    vi.mocked(loadProductDb).mockResolvedValue({
      products: [],
      byCategory: new Map(),
      byIngredient: new Map(),
      byTrait: new Map(),
    });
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

  it('shows both brand card with pluralized count and catalog products for ?q=cerave without EmptyState', async () => {
    const ceraveProducts = Array.from({ length: 21 }, (_, idx) => ({
      ...makeProduct(
        `obf:cerave-${idx}`,
        'CeraVe',
        idx === 0 ? 'CeraVe Hydrating Cleanser' : `CeraVe Formula ${idx}`,
      ),
      q: idx === 0 ? 98 : 80,
    }));
    mockSearchParams = new URLSearchParams('q=cerave');
    vi.mocked(searchIngredientFuzzy).mockResolvedValue([]);
    vi.mocked(loadProductDb).mockResolvedValue({
      products: ceraveProducts,
      byCategory: new Map(),
      byIngredient: new Map(),
      byTrait: new Map(),
    });

    render(<SearchScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('search-brands-section')).toBeTruthy();
      expect(screen.getByTestId('search-products-section')).toBeTruthy();
    });
    expect(screen.getByText('21 средство в каталоге')).toBeTruthy();
    expect(screen.getByText('CeraVe Hydrating Cleanser')).toBeTruthy();
    expect(screen.queryByText('Ничего не найдено')).toBeNull();

    fireEvent.click(screen.getByText('CeraVe Hydrating Cleanser'));
    expect(mockNavigate).toHaveBeenCalledWith('/result?src=match&id=obf%3Acerave-0');
  });

  it('does not show EmptyState when only catalog productHits match', async () => {
    mockSearchParams = new URLSearchParams('q=hydrating+cleanser');
    vi.mocked(searchIngredientFuzzy).mockResolvedValue([]);
    vi.mocked(loadProductDb).mockResolvedValue({
      products: [makeProduct('obf:cerave-hc', 'CeraVe', 'Hydrating Cleanser')],
      byCategory: new Map(),
      byIngredient: new Map(),
      byTrait: new Map(),
    });

    render(<SearchScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('search-products-section')).toBeTruthy();
    });
    expect(screen.queryByTestId('search-brands-section')).toBeNull();
    expect(screen.queryByText('Ничего не найдено')).toBeNull();
  });

  it('uses English plural form (not Russian mod-10 rule) for 21 products in English mode', async () => {
    const ceraveProducts = Array.from({ length: 21 }, (_, idx) =>
      makeProduct(`obf:cerave-${idx}`, 'CeraVe', `CeraVe Formula ${idx}`),
    );
    mockSearchParams = new URLSearchParams('q=cerave');
    vi.mocked(useAppStore).mockReturnValue({
      profile: { language: 'en' },
    } as any);
    vi.mocked(searchIngredientFuzzy).mockResolvedValue([]);
    vi.mocked(loadProductDb).mockResolvedValue({
      products: ceraveProducts,
      byCategory: new Map(),
      byIngredient: new Map(),
      byTrait: new Map(),
    });

    render(<SearchScreen />);

    await waitFor(() => {
      expect(screen.getByTestId('search-brands-section')).toBeTruthy();
    });
    expect(screen.getByText('21 products in catalog')).toBeTruthy();
  });
});
