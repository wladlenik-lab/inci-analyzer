/**
 * More Components Tests
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// Mock matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

const mockNavigate = vi.fn();
vi.mock('react-router', () => ({
  Navigate: ({ to }: { to: string }) => <div data-testid={`nav-${to}`} />,
  useLocation: () => ({ pathname: '/test' }),
  useNavigate: () => mockNavigate,
}));

let storeState: any;

vi.mock('../../store', () => ({
  useAppStore: () => storeState,
}));

storeState = {
  isAuthenticated: false,
  account: null,
  subscriptionTier: 'free',
  setSubscriptionTier: vi.fn(),
  addToast: vi.fn(),
  profile: { language: 'ru' },
};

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
        'plans.premiumDesc': 'Premium',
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

// Mock sessionStorage
const sessionStore: Record<string, string> = {};
Object.defineProperty(window, 'sessionStorage', {
  value: {
    getItem: (k: string) => sessionStore[k] ?? null,
    setItem: (k: string, v: string) => {
      sessionStore[k] = v;
    },
    removeItem: (k: string) => {
      delete sessionStore[k];
    },
  },
  writable: true,
});

import { QuickPrompts } from './spirit/QuickPrompts';
import { TypingIndicator } from './spirit/TypingIndicator';
import { MobileContainer } from './layout/MobileContainer';
import { UpdateBanner } from './pwa/UpdateBanner';

describe('QuickPrompts', () => {
  it('renders capability cards and triggers onSelect with full example', () => {
    const onSelect = vi.fn();
    render(<QuickPrompts onSelect={onSelect} skinType="oily" />);
    expect(screen.getByText('Разбор ингредиента')).toBeTruthy();
    expect(screen.getByText('Подбор ухода')).toBeTruthy();
    // Персонализация примера под тип кожи
    expect(screen.getByText('«Подбери уход для жирной кожи»')).toBeTruthy();
    fireEvent.click(screen.getByText('«Ниацинамид — что это и зачем в составе?»'));
    expect(onSelect).toHaveBeenCalledWith('Ниацинамид — что это и зачем в составе?');
  });
});

describe('TypingIndicator', () => {
  it('renders 3 dots', () => {
    const { container } = render(<TypingIndicator />);
    expect(container.querySelectorAll('.bg-primary').length).toBe(3);
  });
});

describe('MobileContainer', () => {
  it('renders children', () => {
    render(
      <MobileContainer>
        <div data-testid="child">Content</div>
      </MobileContainer>,
    );
    expect(screen.getByTestId('child')).toBeTruthy();
  });
});

describe('UpdateBanner', () => {
  it('renders update and dismiss buttons', () => {
    const onUpdate = vi.fn();
    const onDismiss = vi.fn();
    render(<UpdateBanner onUpdate={onUpdate} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByText('Обновить'));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Позже'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
