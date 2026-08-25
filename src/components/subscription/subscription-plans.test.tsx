/**
 * SubscriptionPlans Tests
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockSetSubscriptionTier = vi.fn();
const mockAddToast = vi.fn();
const mockOnClose = vi.fn();

vi.mock('../../store', () => ({
  useAppStore: vi.fn(() => ({
    subscriptionTier: 'free',
    setSubscriptionTier: mockSetSubscriptionTier,
    addToast: mockAddToast,
    profile: { language: 'ru' },
  })),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'profile.tierFree': 'Бесплатный',
        'plans.free': 'Бесплатно',
        'plans.freeDesc': 'Базовый',
        'plans.freeF1': 'f1',
        'plans.freeF2': 'f2',
        'plans.freeF3': 'f3',
        'plans.freeF4': 'f4',
        'plans.freeActivated': 'Активировано',
        'plans.title': 'Тарифы',
        'plans.subtitle': 'Выберите',
        'plans.proDesc': 'Pro',
        'plans.premiumDesc': 'Premium',
        'plans.proF1': 'p1',
        'plans.proF2': 'p2',
        'plans.proF3': 'p3',
        'plans.proF4': 'p4',
        'plans.premiumF1': 'm1',
        'plans.premiumF2': 'm2',
        'plans.premiumF3': 'm3',
        'plans.premiumF4': 'm4',
        'plans.popular': 'Популярный',
        'plans.active': 'Активный',
        'plans.select': 'Выбрать',
        'plans.openStars': 'Открыть Stars {{tier}}',
      };
      return map[key] || key;
    },
  }),
}));

import { SubscriptionPlans } from './SubscriptionPlans';

describe('SubscriptionPlans', () => {
  beforeEach(() => {
    mockSetSubscriptionTier.mockClear();
    mockAddToast.mockClear();
    mockOnClose.mockClear();
  });

  it('renders two plans (Free + Premium, шаг 11)', () => {
    render(<SubscriptionPlans onClose={mockOnClose} />);
    expect(screen.getAllByText('Бесплатный').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Premium').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Pro')).toBeNull();
  });

  it('selects free plan and shows success toast', () => {
    render(<SubscriptionPlans onClose={mockOnClose} />);
    fireEvent.click(screen.getByText('Активный'));
    expect(mockSetSubscriptionTier).toHaveBeenCalledWith('free');
    expect(mockAddToast).toHaveBeenCalledWith('Активировано', 'success');
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('selects premium plan with stars info', () => {
    render(<SubscriptionPlans onClose={mockOnClose} />);
    const selectButtons = screen.getAllByText('Выбрать');
    fireEvent.click(selectButtons[0]);
    expect(mockAddToast).toHaveBeenCalledWith('Открыть Stars premium', 'info');
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });
});
