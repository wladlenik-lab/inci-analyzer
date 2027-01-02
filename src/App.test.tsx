/**
 * App.tsx Tests - Simplified Version
 * Covers routing, authentication flow, and basic app functionality
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import App from './App';
import '@testing-library/jest-dom';

// Mock all lazy-loaded screens
vi.mock('./screens/HomeScreen', () => ({
  HomeScreen: () => <div data-testid="home-screen">Home Screen</div>,
}));

vi.mock('./screens/OnboardingScreen', () => ({
  OnboardingScreen: () => <div data-testid="onboarding-screen">Onboarding Screen</div>,
}));

vi.mock('./screens/LoginScreen', () => ({
  LoginScreen: () => <div data-testid="login-screen">Login Screen</div>,
}));

vi.mock('./screens/RegistrationScreen', () => ({
  RegistrationScreen: () => <div data-testid="registration-screen">Registration Screen</div>,
}));

vi.mock('./screens/InputScreen', () => ({
  InputScreen: () => <div data-testid="input-screen">Input Screen</div>,
}));

vi.mock('./screens/ResultScreen', () => ({
  ResultScreen: () => <div data-testid="result-screen">Result Screen</div>,
}));

vi.mock('./screens/SearchScreen', () => ({
  SearchScreen: () => <div data-testid="search-screen">Search Screen</div>,
}));

// Mock components
vi.mock('./components/layout', () => ({
  MobileContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="mobile-container">{children}</div>
  ),
  BottomTabs: () => <div data-testid="bottom-tabs">Bottom Tabs</div>,
  DesktopSidebar: () => <aside data-testid="desktop-sidebar">Sidebar</aside>,
  MAIN_NAV_PATHS: new Set(['/', '/match', '/tops', '/cosmeticbag', '/profile']),
}));

vi.mock('./components/common', () => ({
  ToastContainer: () => <div data-testid="toast-container">Toast Container</div>,
  OfflineBanner: () => <div data-testid="offline-banner">Offline Banner</div>,
}));

vi.mock('./components/auth/RequireAuth', () => ({
  RequireAuth: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="require-auth">{children}</div>
  ),
}));

vi.mock('./components/pwa/UpdateBanner', () => ({
  UpdateBanner: ({ onDismiss, onUpdate }: { onDismiss: () => void; onUpdate: () => void }) => (
    <div data-testid="update-banner">
      <button onClick={onDismiss}>Dismiss</button>
      <button onClick={onUpdate}>Update</button>
    </div>
  ),
}));

// Mock store
vi.mock('./store', () => {
  const persist = {
    onHydrate: vi.fn(() => vi.fn()),
    onFinishHydration: vi.fn(() => vi.fn()),
    setOptions: vi.fn(),
    rehydrate: vi.fn(),
    hasHydrated: vi.fn(() => true),
  };
  return {
    useAppStore: Object.assign(
      () => ({
        onboardingCompleted: true,
        profile: {},
        isAuthenticated: false,
        onLogin: vi.fn(),
        initHistoryFromDB: vi.fn().mockResolvedValue(undefined),
        // App обязан видеть тот же surface, что и настоящий стор: попытка
        // восстановления сессии завершается вызовом markAuthChecked в finally,
        // и без этого поля в mock промис падал с unhandled rejection —
        // тесты зелёные, а `npm test` красный.
        markAuthChecked: vi.fn(),
      }),
      { persist },
    ),
  };
});

// Mock hooks
vi.mock('./hooks/usePWA', () => ({
  usePWA: () => ({
    isStandalone: false,
    isIOS: false,
  }),
  useOnlineStatus: () => ({ isOnline: true, wasOffline: false }),
}));
vi.mock('./hooks/useIOSKeyboard', () => ({
  useIOSKeyboard: () => ({
    keyboardHeight: 0,
    isKeyboardVisible: false,
    resetKeyboard: () => {},
  }),
}));

// Mock Supabase
vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
  },
}));

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
};
Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Mock window PWA update
Object.defineProperty(window, '__pwaUpdateSW', {
  writable: true,
  value: vi.fn().mockResolvedValue(undefined),
});

Object.defineProperty(window, 'location', {
  writable: true,
  value: {
    reload: vi.fn(),
  },
});

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.getItem.mockReturnValue(null);
  });

  const renderApp = (initialEntries = ['/']) => {
    return render(
      <MemoryRouter initialEntries={initialEntries}>
        <App />
      </MemoryRouter>,
    );
  };

  it('renders home screen when onboarded', async () => {
    renderApp(['/']);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeTruthy();
    });
  });

  it('renders login screen', async () => {
    renderApp(['/login']);

    await waitFor(() => {
      expect(screen.getByTestId('login-screen')).toBeTruthy();
    });
  });

  it('renders registration screen', async () => {
    renderApp(['/register']);

    await waitFor(() => {
      expect(screen.getByTestId('registration-screen')).toBeTruthy();
    });
  });

  it('renders input screen', async () => {
    renderApp(['/input']);

    await waitFor(() => {
      expect(screen.getByTestId('input-screen')).toBeTruthy();
    });
  });

  it('renders result screen', async () => {
    renderApp(['/result']);

    await waitFor(() => {
      expect(screen.getByTestId('result-screen')).toBeTruthy();
    });
  });

  it('renders search screen', async () => {
    renderApp(['/search']);

    await waitFor(() => {
      expect(screen.getByTestId('search-screen')).toBeTruthy();
    });
  });

  it('shows bottom tabs on home screen', async () => {
    renderApp(['/']);

    await waitFor(() => {
      expect(screen.getByTestId('bottom-tabs')).toBeTruthy();
    });
  });

  it('меню видно и на вложенных экранах, а на входе его нет', async () => {
    const inner = renderApp(['/input']);
    await waitFor(() => expect(screen.getByTestId('bottom-tabs')).toBeTruthy());
    inner?.unmount();

    renderApp(['/login']);
    await waitFor(() => expect(screen.queryByTestId('bottom-tabs')).toBeFalsy());
  });

  it('renders all required components', async () => {
    renderApp(['/']);

    await waitFor(() => {
      expect(screen.getByTestId('mobile-container')).toBeTruthy();
      expect(screen.getByTestId('toast-container')).toBeTruthy();
      expect(screen.getByTestId('offline-banner')).toBeTruthy();
    });
  });

  it('handles PWA update banner', async () => {
    renderApp(['/']);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeTruthy();
    });

    // Trigger PWA update event
    fireEvent(window, new Event('pwa-update-available'));

    await waitFor(() => {
      expect(screen.getByTestId('update-banner')).toBeTruthy();
    });

    // Test dismiss
    fireEvent.click(screen.getByText('Dismiss'));

    await waitFor(() => {
      expect(screen.queryByTestId('update-banner')).toBeFalsy();
    });
  });

  it('applies PWA update when requested', async () => {
    const mockUpdateSW = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window, '__pwaUpdateSW', {
      writable: true,
      value: mockUpdateSW,
    });

    renderApp(['/']);

    await waitFor(() => {
      expect(screen.getByTestId('home-screen')).toBeTruthy();
    });

    // Trigger PWA update event
    fireEvent(window, new Event('pwa-update-available'));

    await waitFor(() => {
      expect(screen.getByTestId('update-banner')).toBeTruthy();
    });

    // Test update
    fireEvent.click(screen.getByText('Update'));

    await waitFor(() => {
      expect(mockUpdateSW).toHaveBeenCalledWith(true);
      expect(window.location.reload).toHaveBeenCalled();
    });
  });
});
