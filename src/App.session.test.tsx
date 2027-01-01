/**
 * Кто и когда входит: настоящее хранилище, подменены только сеть и Telegram.
 */
import { act, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { useAppStore } from './store';
import { supabase } from './lib/supabase';
import { telegramLogin } from './services/telegram';

vi.mock('./screens/HomeScreen', () => ({ HomeScreen: () => null }));
vi.mock('./services/telegram', async (original) => ({
  ...(await original<typeof import('./services/telegram')>()),
  isTelegramMiniApp: () => true,
  isForeignTelegramSession: () => false,
  initTelegram: vi.fn(),
  showBackButton: vi.fn(),
  hideBackButton: vi.fn(),
  loadTelegramSdk: vi.fn(),
  telegramLogin: vi.fn(async () => ({ ok: true })),
}));
vi.mock('./services/telegram/miniApp', async (original) => ({
  ...(await original<typeof import('./services/telegram/miniApp')>()),
  getTelegramUserId: () => 1,
}));
vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      getUser: vi.fn(async () => ({ data: { user: null } })),
      signOut: vi.fn(async () => ({ error: null })),
      onAuthStateChange: vi.fn(),
    },
  },
}));

const session = { access_token: 't', user: { id: 'u1', email: 'tg_1@tg.inci-analyzer.app' } };
type Listener = (event: string, session: unknown) => void;
let emit: Listener = () => {};

const open = async (saved: unknown) => {
  vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: saved } } as never);
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  await waitFor(() => expect(useAppStore.getState().authChecked).toBe(true));
};

describe('вход внутри Telegram', () => {
  beforeEach(async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(supabase.auth.onAuthStateChange).mockImplementation(((listener: Listener) => {
      emit = listener;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    }) as never);
    await useAppStore.persist.rehydrate();
    useAppStore.setState({
      onboardingCompleted: true,
      isAuthenticated: false,
      authChecked: false,
    });
  });

  it('гостя впускает сам', async () => {
    await open(null);
    await waitFor(() => expect(telegramLogin).toHaveBeenCalledTimes(1));
  });

  it('до согласий на приветствии аккаунт не заводит', async () => {
    useAppStore.setState({ onboardingCompleted: false, privacyAccepted: false });
    await open(null);
    await waitFor(() => expect(useAppStore.getState().authChecked).toBe(true));
    expect(telegramLogin).not.toHaveBeenCalled();
  });

  it('вход закрывает приветствие, только если согласия приняты', async () => {
    useAppStore.setState({ onboardingCompleted: false, privacyAccepted: false });
    await act(() => useAppStore.getState().onLogin('t', { id: 'u1' }));
    expect(useAppStore.getState().onboardingCompleted).toBe(false);

    useAppStore.setState({ privacyAccepted: true });
    await act(() => useAppStore.getState().onLogin('t', { id: 'u1' }));
    expect(useAppStore.getState().onboardingCompleted).toBe(true);
  });

  it('вышедшего обратно не впускает — ни сразу, ни при следующем запуске', async () => {
    await open(session);
    expect(useAppStore.getState().isAuthenticated).toBe(true);
    await act(() => useAppStore.getState().onLogout());
    expect(useAppStore.getState().isAuthenticated).toBe(false);
    expect(telegramLogin).not.toHaveBeenCalled();

    useAppStore.setState({ authChecked: false });
    await open(null);
    expect(telegramLogin).not.toHaveBeenCalled();
  });

  it('открытое без сети приложение входит, когда токен обновился', async () => {
    await open(null);
    await act(async () => emit('TOKEN_REFRESHED', session));
    expect(useAppStore.getState().isAuthenticated).toBe(true);
  });

  it('у вошедшего обновление токена профиль не перечитывает', async () => {
    await open(session);
    vi.mocked(supabase.auth.getUser).mockClear();
    await act(async () => emit('TOKEN_REFRESHED', session));
    expect(supabase.auth.getUser).not.toHaveBeenCalled();
  });
});
