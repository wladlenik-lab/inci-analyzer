/**
 * HomeScreen Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockNavigate = vi.fn();
const mockSelectCategory = vi.fn();
const mockSelectSubcategory = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('../store', () => ({
  useAppStore: vi.fn(() => ({
    profile: { language: 'ru' },
    selectCategory: mockSelectCategory,
    selectSubcategory: mockSelectSubcategory,
  })),
}));

vi.mock('../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, any> = {
        'home.welcome': 'Welcome',
        'home.faceCare': 'Face Care',
        'home.faceCareSub': 'Cleanser, Toner, Serum',
        'home.hairCare': 'Hair Care',
        'home.hairCareSub': 'Shampoo, Conditioner',
        'home.quickStart': 'Quick Start',
        'home.universalAnalysis': 'Universal Analysis',
        'home.tipOfDay': 'Tip of the Day',
        'home.tipToday': 'Today',
        'home.tipSwipe': 'Swipe',
        'common.search': 'Search',
        'tips': ['Tip 1', 'Tip 2', 'Tip 3'],
      };
      return map[key] ?? key;
    },
  }),
}));

import { HomeScreen } from './HomeScreen';

describe('HomeScreen', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockSelectCategory.mockClear();
    mockSelectSubcategory.mockClear();
  });

  it('renders header and categories', () => {
    render(<HomeScreen />);
    expect(screen.getByText('INCI Analyzer')).toBeTruthy();
    expect(screen.getByText((content) => content.includes('Face'))).toBeTruthy();
    expect(screen.getByText((content) => content.includes('Hair'))).toBeTruthy();
  });

  it('navigates to subcategory on face care click', () => {
    const { container } = render(<HomeScreen />);
    const buttons = container.querySelectorAll('button');
    const faceBtn = Array.from(buttons).find((b) => b.textContent?.includes('Face'));
    expect(faceBtn).toBeTruthy();
    fireEvent.click(faceBtn!);
    expect(mockSelectCategory).toHaveBeenCalledWith('face');
    expect(mockNavigate).toHaveBeenCalledWith('/subcategory');
  });

  it('navigates to input on universal analysis click', () => {
    render(<HomeScreen />);
    fireEvent.click(screen.getByText('Universal Analysis'));
    expect(mockSelectSubcategory).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/input');
  });

  it('renders tips carousel', () => {
    render(<HomeScreen />);
    expect(screen.getByText('Tip 1')).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
  });
});
