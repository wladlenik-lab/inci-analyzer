/**
 * React Components Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// ---- Mocks ----
const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useLocation: vi.fn().mockReturnValue({ pathname: '/' }),
  useNavigate: () => mockNavigate,
}));

vi.mock('../../store', () => ({
  useAppStore: vi.fn(() => ({
    profile: { language: 'ru' },
    currentAnalysis: null,
    historyMeta: [],
    cosmeticBag: [],
  })),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'tabs.analysis': 'Анализ',
        'tabs.bag': 'Косметичка',
        'tabs.spirit': 'Эксперт',
        'tabs.history': 'История',
        'tabs.profile': 'Профиль',
        'result.safetySummary': 'Безопасность',
        'result.safetySummaryDesc': 'Описание',
        'result.good': 'хорошо',
        'result.warning': 'внимание',
        'result.bad': 'плохо',
      };
      return map[key] || key;
    },
  }),
}));

vi.mock('../../hooks', () => ({
  useOnlineStatus: vi.fn().mockReturnValue({ isOnline: true, wasOffline: false }),
}));

vi.mock('../../services/ingredientDbService', () => ({
  findIngredientByName: vi.fn().mockResolvedValue(null),
}));

vi.mock('../spirit/SpiritIcon', () => ({
  SpiritIcon: ({ state }: { state: string }) => <span data-testid={`spirit-${state}`}>Spirit</span>,
}));

import { BottomTabs } from './layout/BottomTabs';
import { OfflineBanner } from './common/OfflineBanner';
import { SafetySummaryCard } from './analysis/SafetySummaryCard';
import { ErrorBoundary } from './common/ErrorBoundary';
import { ChatMessage } from './spirit/ChatMessage';

describe('BottomTabs', () => {
  beforeEach(() => { mockNavigate.mockClear(); });

  it('renders 5 tabs', () => {
    render(<BottomTabs />);
    expect(screen.getByText('Анализ')).toBeTruthy();
    expect(screen.getByText('Косметичка')).toBeTruthy();
    expect(screen.getByText('Эксперт')).toBeTruthy();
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
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns null when online and never offline', () => {
    const { container } = render(<OfflineBanner />);
    expect(container.firstChild).toBeNull();
  });
});

describe('SafetySummaryCard', () => {
  it('renders with default good rating', () => {
    render(<SafetySummaryCard overallRating="good" pregnancySafe={true} safetyNotes={[]} />);
    expect(screen.getByText('Хороший профиль безопасности')).toBeTruthy();
    expect(screen.getByText('✓ Безопасно при беременности')).toBeTruthy();
  });

  it('renders poor rating with risks', () => {
    render(
      <SafetySummaryCard
        overallRating="poor"
        pregnancySafe={false}
        endocrine={{ hasDisruptors: true, severityScore: 7, disruptors: [], summary: 'High risk' }}
        carcinogenRisk={true}
        allergenRisk={true}
        safetyNotes={['Contains parabens']}
      />
    );
    expect(screen.getByText('Выявлены серьёзные риски')).toBeTruthy();
    expect(screen.getByText('❌ Не безопасно при беременности')).toBeTruthy();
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
      </ErrorBoundary>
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
      </ErrorBoundary>
    );
    expect(screen.getByText('Что-то пошло не так')).toBeTruthy();
    (console.error as any).mockRestore();
  });
});

describe('ChatMessage', () => {
  const userMsg = { id: '1', role: 'user' as const, content: 'Hello', timestamp: Date.now(), createdAt: new Date().toISOString() };
  const assistantMsg = { id: '2', role: 'assistant' as const, content: 'Hi there', timestamp: Date.now(), createdAt: new Date().toISOString() };

  it('renders user message', () => {
    render(<ChatMessage message={userMsg} />);
    expect(screen.getByText('Hello')).toBeTruthy();
  });

  it('renders assistant message with actions', () => {
    render(<ChatMessage message={assistantMsg} />);
    expect(screen.getByText('Hi there')).toBeTruthy();
    expect(screen.getByTitle('Сохранить')).toBeTruthy();
    expect(screen.getByTitle('Копировать')).toBeTruthy();
    expect(screen.getByTitle('Поделиться')).toBeTruthy();
  });

  it('renders typing indicator', () => {
    render(<ChatMessage message={assistantMsg} isTyping={true} />);
    expect(screen.queryByText('Hi there')).toBeNull();
  });

  it('toggles bookmark and calls onBookmark', () => {
    const onBookmark = vi.fn();
    render(<ChatMessage message={assistantMsg} onBookmark={onBookmark} />);
    fireEvent.click(screen.getByTitle('Сохранить'));
    expect(onBookmark).toHaveBeenCalledWith('Hi there');
  });
});
