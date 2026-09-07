/**
 * SubscriptionPlans Tests — Free plan + real Telegram Stars premium flow.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockSetSubscriptionTier = vi.fn();
const mockAddToast = vi.fn();
const mockOnClose = vi.fn();

const mockIsTelegramMiniApp = vi.fn();
const mockOpenInvoice = vi.fn();
const mockGetBotLink = vi.fn();
const mockOpenLink = vi.fn();
const mockCreateInvoice = vi.fn();
const mockTelegramLogin = vi.fn();

vi.mock('../../store', () => ({
  useAppStore: vi.fn(() => ({
    subscriptionTier: 'free',
    setSubscriptionTier: mockSetSubscriptionTier,
    addToast: mockAddToast,
    profile: { language: 'ru' },
    isAuthenticated: true,
  })),
}));

vi.mock('../../services/telegram', () => ({
  isTelegramMiniApp: () => mockIsTelegramMiniApp(),
  openInvoice: (...a: unknown[]) => mockOpenInvoice(...a),
  getBotLink: (...a: unknown[]) => mockGetBotLink(...a),
  openLink: (...a: unknown[]) => mockOpenLink(...a),
  createInvoice: (...a: unknown[]) => mockCreateInvoice(...a),
  telegramLogin: (...a: unknown[]) => mockTelegramLogin(...a),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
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
        'plans.payStars': 'Оплатить {{stars}} ★',
        'plans.processing': 'Открываем оплату',
        'plans.paid': 'Premium активирован',
        'plans.paymentCancelled': 'Оплата отменена',
        'plans.paymentFailed': 'Не удалось',
        'plans.openInTelegram': 'Откройте в Telegram',
        'plans.periodMonth': 'Месяц',
        'plans.periodYear': 'Год',
        'plans.saveBadge': '−17%',
      };
      let value = map[key] || key;
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          value = value.replace(`{{${k}}}`, String(v));
        });
      }
      return value;
    },
  }),
}));

import { SubscriptionPlans } from './SubscriptionPlans';

describe('SubscriptionPlans', () => {
  beforeEach(() => {
    mockSetSubscriptionTier.mockClear();
    mockAddToast.mockClear();
    mockOnClose.mockClear();
    mockIsTelegramMiniApp.mockReset();
    mockIsTelegramMiniApp.mockReturnValue(false);
    mockOpenInvoice.mockReset();
    mockGetBotLink.mockReset();
    mockGetBotLink.mockReturnValue('https://t.me/test_bot?start=premium');
    mockOpenLink.mockReset();
    mockCreateInvoice.mockReset();
    mockTelegramLogin.mockReset();
    mockTelegramLogin.mockResolvedValue({ ok: true });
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

  it('outside Telegram: premium hands off to the bot (no local grant)', async () => {
    mockIsTelegramMiniApp.mockReturnValue(false);
    render(<SubscriptionPlans onClose={mockOnClose} />);
    fireEvent.click(screen.getByText('Оплатить 99 ★'));
    await waitFor(() =>
      expect(mockAddToast).toHaveBeenCalledWith('Откройте в Telegram', 'info'),
    );
    expect(mockOpenLink).toHaveBeenCalledWith('https://t.me/test_bot?start=premium');
    expect(mockSetSubscriptionTier).not.toHaveBeenCalled();
  });

  it('inside Telegram: premium opens a Stars invoice and activates on paid', async () => {
    mockIsTelegramMiniApp.mockReturnValue(true);
    mockCreateInvoice.mockResolvedValue({ invoiceUrl: 'https://t.me/invoice' });
    mockOpenInvoice.mockResolvedValue('paid');

    render(<SubscriptionPlans onClose={mockOnClose} />);
    fireEvent.click(screen.getByText('Оплатить 99 ★'));

    await waitFor(() => expect(mockCreateInvoice).toHaveBeenCalledWith('premium_month'));
    await waitFor(() => expect(mockOpenInvoice).toHaveBeenCalledWith('https://t.me/invoice'));
    await waitFor(() =>
      expect(mockSetSubscriptionTier).toHaveBeenCalledWith('premium', expect.any(String)),
    );
    expect(mockAddToast).toHaveBeenCalledWith('Premium активирован', 'success');
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('inside Telegram: year toggle bills premium_year and handles cancel', async () => {
    mockIsTelegramMiniApp.mockReturnValue(true);
    mockCreateInvoice.mockResolvedValue({ invoiceUrl: 'https://t.me/invoice' });
    mockOpenInvoice.mockResolvedValue('cancelled');

    render(<SubscriptionPlans onClose={mockOnClose} />);
    fireEvent.click(screen.getByText('Год'));
    fireEvent.click(screen.getByText('Оплатить 990 ★'));

    await waitFor(() => expect(mockCreateInvoice).toHaveBeenCalledWith('premium_year'));
    await waitFor(() => expect(mockAddToast).toHaveBeenCalledWith('Оплата отменена', 'info'));
    expect(mockSetSubscriptionTier).not.toHaveBeenCalled();
    expect(mockOnClose).not.toHaveBeenCalled();
  });
});
