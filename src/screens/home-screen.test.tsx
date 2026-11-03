/**
 * HomeScreen Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockNavigate = vi.fn();
const mockSelectCategory = vi.fn();
const mockSelectSubcategory = vi.fn();

vi.mock('react-router', () => ({
  useNavigate: () => mockNavigate,
}));

const mockUseAppStore = vi.fn();
vi.mock('../store', () => ({
  useAppStore: (...args: unknown[]) => mockUseAppStore(...args),
}));

// 14 general tips so the seeded daily rotation (limit 10) kicks in.
const { GENERAL_TIPS } = vi.hoisted(() => ({
  GENERAL_TIPS: Array.from({ length: 14 }, (_, i) => `Tip ${i + 1}`),
}));

vi.mock('../i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../i18n')>()),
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
        tips: GENERAL_TIPS,
        'tipsContext.byGoal.acne': [
          'Acne context tip A',
          'Acne context tip B',
          'Acne context tip C',
        ],
        'tipsContext.bySkinType.oily': [
          'Oily context tip A',
          'Oily context tip B',
          'Oily context tip C',
        ],
      };
      return map[key] ?? key;
    },
  }),
}));

import { HomeScreen } from './HomeScreen';

const defaultStore = {
  profile: { language: 'ru' },
  selectCategory: mockSelectCategory,
  selectSubcategory: mockSelectSubcategory,
};

describe('HomeScreen', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockSelectCategory.mockClear();
    mockSelectSubcategory.mockClear();
    mockUseAppStore.mockReturnValue(defaultStore);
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

  it('renders tips carousel with a daily selection of 10', () => {
    const { container } = render(<HomeScreen />);
    expect(screen.getByText('Tip of the Day')).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
    // Only 10 of the 14 general tips are shown per day.
    const shown = GENERAL_TIPS.filter((tip) => screen.queryByText(tip));
    expect(shown).toHaveLength(10);
    // Pagination dots match the visible tips count.
    const dots = container.querySelectorAll('.justify-center button');
    expect(dots).toHaveLength(10);
  });

  it('mixes contextual tips in only when the profile was filled on purpose', () => {
    mockUseAppStore.mockReturnValue({
      ...defaultStore,
      profile: {
        language: 'ru',
        personalized: true,
        skinType: 'oily',
        concerns: ['acne'],
      },
    });
    render(<HomeScreen />);
    const contextTips = [
      'Acne context tip A',
      'Acne context tip B',
      'Acne context tip C',
      'Oily context tip A',
      'Oily context tip B',
      'Oily context tip C',
    ];
    const shownContext = contextTips.filter((tip) => screen.queryByText(tip));
    expect(shownContext.length).toBeGreaterThanOrEqual(2);
    expect(shownContext.length).toBeLessThanOrEqual(3);
    // Total carousel size stays at 10.
    const shownGeneral = GENERAL_TIPS.filter((tip) => screen.queryByText(tip));
    expect(shownGeneral.length + shownContext.length).toBe(10);
  });

  // Пользователь мог пропустить онбординг: skinType тогда просто дефолт
  // 'normal', и подсказывать «для нормальной кожи» — выдуманная персонализация.
  it('keeps tips general when the profile was never filled in', () => {
    mockUseAppStore.mockReturnValue({
      ...defaultStore,
      profile: { language: 'ru', skinType: 'oily', concerns: ['acne'] },
    });
    render(<HomeScreen />);
    const contextTips = [
      'Acne context tip A',
      'Acne context tip B',
      'Acne context tip C',
      'Oily context tip A',
      'Oily context tip B',
      'Oily context tip C',
    ];
    expect(contextTips.filter((tip) => screen.queryByText(tip))).toHaveLength(0);
    expect(GENERAL_TIPS.filter((tip) => screen.queryByText(tip))).toHaveLength(10);
  });

  // Отдельного блока «Персональные подсказки» на экране нет (фидбек 07.10.2026):
  // домашний экран не должен быть пересказом анкеты.
  it('does not render the personalized tips block even for a filled profile', () => {
    mockUseAppStore.mockReturnValue({
      ...defaultStore,
      profile: { language: 'ru', skinType: 'oily', concerns: ['acne'], sensitivity: 'high' },
    });
    render(<HomeScreen />);
    expect(screen.queryByText('Personalized Tips')).toBeNull();
    expect(screen.queryByText('Oily skin note')).toBeNull();
    expect(screen.queryByText(/We consider your goals/)).toBeNull();
  });
});
