/**
 * Auth Components Tests - Simplified Version
 * Tests for RequireAuth and GuestPrompt components
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RequireAuth } from './RequireAuth';
import { GuestPrompt } from './GuestPrompt';
import '@testing-library/jest-dom';

// Mock store
// `authChecked` — флаг «попытка восстановить сессию закончена»: без него
// RequireAuth держит экран ожидания вместо контента (с 15.10.2026).
const mockStore = {
  isAuthenticated: false,
  authChecked: true,
  account: null,
  profile: { language: 'ru' },
};

vi.mock('../../store', () => ({
  useAppStore: () => mockStore,
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock sessionStorage
Object.defineProperty(window, 'sessionStorage', {
  value: {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  },
});

describe('RequireAuth', () => {
  beforeEach(() => {
    mockStore.isAuthenticated = false;
    mockStore.account = null;
  });

  it('renders children when authenticated', () => {
    mockStore.isAuthenticated = true;

    render(
      <MemoryRouter>
        <RequireAuth>
          <div>Protected Content</div>
        </RequireAuth>
      </MemoryRouter>,
    );

    expect(screen.getByText('Protected Content')).toBeTruthy();
  });

  it('renders admin content for admin users', () => {
    mockStore.isAuthenticated = true;
    mockStore.account = { isAdmin: true } as any;

    render(
      <MemoryRouter>
        <RequireAuth adminOnly>
          <div>Admin Content</div>
        </RequireAuth>
      </MemoryRouter>,
    );

    expect(screen.getByText('Admin Content')).toBeTruthy();
  });

  it('has proper component structure', () => {
    mockStore.isAuthenticated = true;

    render(
      <MemoryRouter>
        <RequireAuth>
          <div data-testid="protected-content">Protected Content</div>
        </RequireAuth>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('protected-content')).toBeTruthy();
  });

  it('handles children rendering properly', () => {
    mockStore.isAuthenticated = true;

    render(
      <MemoryRouter>
        <RequireAuth>
          <div>
            <h1>Protected Page</h1>
            <p>This is protected content</p>
          </div>
        </RequireAuth>
      </MemoryRouter>,
    );

    expect(screen.getByText('Protected Page')).toBeTruthy();
    expect(screen.getByText('This is protected content')).toBeTruthy();
  });
});

describe('GuestPrompt', () => {
  beforeEach(() => {
    mockStore.isAuthenticated = false;
    vi.clearAllMocks();
  });

  it('does not render when authenticated', () => {
    mockStore.isAuthenticated = true;

    const { container } = render(
      <MemoryRouter>
        <GuestPrompt />
      </MemoryRouter>,
    );

    // Should not render anything
    expect(container.firstChild).toBeNull();
  });

  it('renders when not authenticated', () => {
    render(
      <MemoryRouter>
        <GuestPrompt />
      </MemoryRouter>,
    );

    expect(screen.getByText('Войдите для синхронизации')).toBeTruthy();
    expect(
      screen.getByText('Ваши данные хранятся локально. Авторизуйтесь, чтобы не потерять их.'),
    ).toBeTruthy();
  });

  it('shows context-specific content for history', () => {
    render(
      <MemoryRouter>
        <GuestPrompt context="history" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Сохраняйте историю анализов')).toBeTruthy();
    expect(
      screen.getByText(
        'Ваши анализы хранятся локально на устройстве. Войдите, чтобы не потерять данные при смене телефона.',
      ),
    ).toBeTruthy();
  });

  it('shows context-specific content for cosmeticbag', () => {
    render(
      <MemoryRouter>
        <GuestPrompt context="cosmeticbag" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Сохраните уход в облаке')).toBeTruthy();
    expect(
      screen.getByText(
        'Сейчас он хранится только на этом устройстве. Авторизуйтесь для доступа с любого устройства.',
      ),
    ).toBeTruthy();
  });

  it('shows context-specific content for diary', () => {
    render(
      <MemoryRouter>
        <GuestPrompt context="diary" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Сохраняйте записи дневника')).toBeTruthy();
    expect(
      screen.getByText('Записи о состоянии кожи хранятся локально. Войдите для облачного бэкапа.'),
    ).toBeTruthy();
  });

  it('shows context-specific content for profile', () => {
    render(
      <MemoryRouter>
        <GuestPrompt context="profile" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Войдите в аккаунт')).toBeTruthy();
    expect(
      screen.getByText(
        'Получите доступ ко всем функциям: синхронизация, Premium, персональные настройки.',
      ),
    ).toBeTruthy();
  });

  it('displays login and register buttons', () => {
    render(
      <MemoryRouter>
        <GuestPrompt />
      </MemoryRouter>,
    );

    expect(screen.getByText('Войти')).toBeTruthy();
    expect(screen.getByText('Создать аккаунт')).toBeTruthy();
  });

  it('shows dismiss button when onDismiss provided', () => {
    const onDismiss = vi.fn();

    render(
      <MemoryRouter>
        <GuestPrompt onDismiss={onDismiss} />
      </MemoryRouter>,
    );

    // Should have 3 buttons: login, register, dismiss
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(3);
  });

  it('does not show dismiss button when not dismissible', () => {
    render(
      <MemoryRouter>
        <GuestPrompt dismissible={false} />
      </MemoryRouter>,
    );

    // Should only have login and register buttons
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(2);
  });

  it('has proper styling and structure', () => {
    render(
      <MemoryRouter>
        <GuestPrompt />
      </MemoryRouter>,
    );

    // Should have title, description, and buttons
    expect(screen.getByText('Войдите для синхронизации')).toBeTruthy();
    expect(
      screen.getByText('Ваши данные хранятся локально. Авторизуйтесь, чтобы не потерять их.'),
    ).toBeTruthy();
    expect(screen.getByText('Войти')).toBeTruthy();
    expect(screen.getByText('Создать аккаунт')).toBeTruthy();
  });

  it('handles button interactions', () => {
    render(
      <MemoryRouter>
        <GuestPrompt />
      </MemoryRouter>,
    );

    // Should have clickable buttons
    const loginButton = screen.getByText('Войти');
    const registerButton = screen.getByText('Создать аккаунт');

    expect(loginButton.closest('button')).toBeTruthy();
    expect(registerButton.closest('button')).toBeTruthy();
  });

  it('handles dismiss functionality', () => {
    const onDismiss = vi.fn();

    render(
      <MemoryRouter>
        <GuestPrompt onDismiss={onDismiss} />
      </MemoryRouter>,
    );

    // Find dismiss button (should be last button)
    const buttons = screen.getAllByRole('button');
    const dismissButton = buttons[buttons.length - 1];

    fireEvent.click(dismissButton);

    expect(onDismiss).toHaveBeenCalled();
  });

  it('renders with proper layout for all contexts', () => {
    const contexts = ['general', 'history', 'cosmeticbag', 'diary', 'profile'] as const;

    contexts.forEach((context) => {
      const { unmount } = render(
        <MemoryRouter>
          <GuestPrompt context={context} />
        </MemoryRouter>,
      );

      // Should render content for each context
      expect(screen.getAllByRole('button').length).toBeGreaterThan(0);

      unmount();
    });
  });
});
