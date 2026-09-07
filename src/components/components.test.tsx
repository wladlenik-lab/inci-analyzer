/**
 * React Components Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// ---- Mocks ----
const mockNavigate = vi.fn();
vi.mock('react-router', () => ({
  useLocation: vi.fn().mockReturnValue({ pathname: '/' }),
  useNavigate: () => mockNavigate,
}));

vi.mock('../../hooks', () => ({
  useOnlineStatus: vi.fn().mockReturnValue({ isOnline: true, wasOffline: false }),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'analysis.safetySummary': 'Сводка безопасности',
        'cosmeticBag.ingredientDetail.pregnancySafe': 'безопасно',
        'cosmeticBag.ingredientDetail.pregnancyUnknown': 'нет данных',
        'cosmeticBag.wizardUnsafePregnancy': 'Небезопасно при беременности',
      };
      return map[key] ?? key;
    },
  }),
}));

vi.mock('../../services/ingredientDbService', () => ({
  findIngredientByName: vi.fn().mockResolvedValue(null),
}));

import { BottomTabs } from './layout/BottomTabs';
import { OfflineBanner } from './common/OfflineBanner';
import { SafetySummaryCard } from './analysis/SafetySummaryCard';
import { ErrorBoundary } from './common/ErrorBoundary';

describe('BottomTabs', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });

  it('renders 5 tabs', () => {
    render(<BottomTabs />);
    expect(screen.getByText('Анализ')).toBeTruthy();
    expect(screen.getByText('Косметичка')).toBeTruthy();
    expect(screen.getByText('Мэтч')).toBeTruthy();
    expect(screen.getByText('История')).toBeTruthy();
    expect(screen.getByText('Профиль')).toBeTruthy();
  });

  it('navigates on click', () => {
    render(<BottomTabs />);
    fireEvent.click(screen.getByText('История'));
    expect(mockNavigate).toHaveBeenCalledWith('/history');
  });
});

describe('OfflineBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null when online and never offline', () => {
    const { container } = render(<OfflineBanner />);
    expect(container.firstChild).toBeNull();
  });
});

describe('SafetySummaryCard', () => {
  it('renders with default good rating', () => {
    render(<SafetySummaryCard overallRating="good" pregnancySafety="safe" safetyNotes={[]} />);
    expect(screen.getByText('Хороший профиль безопасности')).toBeTruthy();
    const pregnancyBadge = screen.getByText('безопасно');
    expect(pregnancyBadge).toBeTruthy();
  });

  it('renders poor rating with risks', () => {
    render(
      <SafetySummaryCard
        overallRating="poor"
        pregnancySafety="unsafe"
        endocrine={{ hasDisruptors: true, severityScore: 7, disruptors: [], summary: 'High risk' }}
        carcinogenRisk={true}
        allergenRisk={true}
        safetyNotes={['Contains parabens']}
      />,
    );
    expect(screen.getByText('Выявлены серьёзные риски')).toBeTruthy();
    const pregnancyBadge = screen.getByText('Небезопасно при беременности');
    expect(pregnancyBadge).toBeTruthy();
    expect(pregnancyBadge.className).toContain('text-red-700');
    expect(screen.getByText('❌ Обнаружены потенциальные канцерогены')).toBeTruthy();
    expect(screen.getByText('⚠️ Потенциальные аллергены')).toBeTruthy();
    expect(screen.getByText('Contains parabens')).toBeTruthy();
  });
});

describe('ErrorBoundary', () => {
  it('renders children when no error', () => {
    render(
      <ErrorBoundary>
        <div data-testid="child">Safe content</div>
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('child')).toBeTruthy();
  });

  it('renders fallback UI after error', () => {
    const ThrowError = () => {
      throw new Error('Test crash');
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <ThrowError />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Что-то пошло не так')).toBeTruthy();
    (console.error as any).mockRestore();
  });
});
