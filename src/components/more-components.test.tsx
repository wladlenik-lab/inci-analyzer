/**
 * More Components Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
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
vi.mock('react-router-dom', () => ({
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
        'plans.freeF1': 'f1', 'plans.freeF2': 'f2', 'plans.freeF3': 'f3', 'plans.freeF4': 'f4',
        'plans.freeActivated': 'Активировано',
        'plans.title': 'Тарифы',
        'plans.subtitle': 'Выберите',
        'plans.proDesc': 'Pro',
        'plans.premiumDesc': 'Premium',
        'plans.proF1': 'p1', 'plans.proF2': 'p2', 'plans.proF3': 'p3', 'plans.proF4': 'p4',
        'plans.premiumF1': 'm1', 'plans.premiumF2': 'm2', 'plans.premiumF3': 'm3', 'plans.premiumF4': 'm4',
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
    setItem: (k: string, v: string) => { sessionStore[k] = v; },
    removeItem: (k: string) => { delete sessionStore[k]; },
  },
  writable: true,
});

vi.mock('./auth/pin', () => ({
  normalizePin: (v: string) => v.replace(/\D/g, '').slice(0, 4),
  hashPin: vi.fn().mockResolvedValue('hashed1234'),
}));

import { QuickPrompts } from './spirit/QuickPrompts';
import { TypingIndicator } from './spirit/TypingIndicator';
import { MobileContainer } from './layout/MobileContainer';
import { UpdateBanner } from './pwa/UpdateBanner';
import { PinLockScreen } from './auth/PinLockScreen';

describe('QuickPrompts', () => {
  it('renders prompts and triggers onSelect', () => {
    const onSelect = vi.fn();
    render(<QuickPrompts onSelect={onSelect} skinType="жирной" />);
    expect(screen.getByText('Ниацинамид — что это?')).toBeTruthy();
    expect(screen.getByText('Для жирной кожи')).toBeTruthy();
    fireEvent.click(screen.getByText('Ниацинамид — что это?'));
    expect(onSelect).toHaveBeenCalledWith('Ниацинамид — что это?');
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
      </MobileContainer>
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

describe('PinLockScreen', () => {
  it('shows error for short pin', async () => {
    render(<PinLockScreen pinHash="hashed1234" onUnlocked={() => {}} />);
    const input = screen.getByPlaceholderText('••••');
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(screen.getByText('Разблокировать'));
    await waitFor(() => {
      expect(screen.getByText('Введите 4 цифры')).toBeTruthy();
    });
  });

  it('unlocks on correct pin', async () => {
    const onUnlocked = vi.fn();
    render(<PinLockScreen pinHash="hashed1234" onUnlocked={onUnlocked} />);
    const input = screen.getByPlaceholderText('••••');
    fireEvent.change(input, { target: { value: '1234' } });
    fireEvent.click(screen.getByText('Разблокировать'));
    await waitFor(() => {
      expect(onUnlocked).toHaveBeenCalledTimes(1);
    }, { timeout: 2000 });
  });
});

describe('pin utilities', () => {
  it('normalizePin strips non-digits and limits to 4', async () => {
    const { normalizePin } = await vi.importActual('./auth/pin') as any;
    expect(normalizePin('abc1234def')).toBe('1234');
    expect(normalizePin('12')).toBe('12');
    expect(normalizePin('123456')).toBe('1234');
  });

  it('hashPin returns hex string', async () => {
    const { hashPin } = await vi.importActual('./auth/pin') as any;
    const result = await hashPin('1234');
    expect(result).toBeTruthy();
    expect(result.length).toBe(64);
    expect(result).toMatch(/^[0-9a-f]{64}$/);
  });
});
