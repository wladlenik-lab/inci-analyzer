/**
 * Screens Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockNavigate = vi.fn();
const mockSelectSubcategory = vi.fn();

vi.mock('react-router', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('../store', () => ({
  useAppStore: vi.fn(() => ({
    selectedCategory: 'face',
    profile: { language: 'ru' },
    selectSubcategory: mockSelectSubcategory,
  })),
}));

vi.mock('../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'subcategory.faceCare': 'Уход за лицом',
        'subcategory.hairCare': 'Уход за волосами',
        'subcategory.selectType': 'Выберите тип',
        'subcategory.universalAnalysis': 'Универсальный анализ',
        'categories.toner.title': 'Тонер',
        'categories.toner.description': 'Баланс',
        'categories.serum.title': 'Сыворотка',
        'categories.serum.description': 'Концентрат',
        'categories.cream.title': 'Крем',
        'categories.cream.description': 'Увлажнение',
      };
      return map[key] || key;
    },
  }),
}));

import { SubcategoryScreen } from './SubcategoryScreen';

describe('SubcategoryScreen', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockSelectSubcategory.mockClear();
  });

  it('renders face categories', () => {
    render(<SubcategoryScreen />);
    expect(screen.getByText('Уход за лицом')).toBeTruthy();
    expect(screen.getByText('Тонер')).toBeTruthy();
    expect(screen.getByText('Сыворотка')).toBeTruthy();
  });

  it('navigates on category click', () => {
    render(<SubcategoryScreen />);
    fireEvent.click(screen.getByText('Тонер'));
    expect(mockSelectSubcategory).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/input');
  });
});
