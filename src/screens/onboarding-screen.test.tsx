import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { CURRENT_PRIVACY_VERSION } from '../constants/legalVersion';
import { useAppStore } from '../store';
import { OnboardingScreen } from './OnboardingScreen';

const navigate = vi.fn();
vi.mock('react-router', async (orig) => ({
  ...(await orig<typeof import('react-router')>()),
  useNavigate: () => navigate,
}));

const telegram = vi.hoisted(() => ({ inside: false, login: vi.fn() }));
vi.mock('../services/telegram', async (orig) => ({
  ...(await orig<typeof import('../services/telegram')>()),
  isTelegramMiniApp: () => telegram.inside,
  telegramLogin: telegram.login,
}));

const renderScreen = () =>
  render(
    <MemoryRouter>
      <OnboardingScreen />
    </MemoryRouter>,
  );

const primary = () => screen.getByTestId('welcome-register');
const agreeWithAll = () => screen.getAllByRole('checkbox').forEach((box) => fireEvent.click(box));

describe('OnboardingScreen', () => {
  beforeEach(() => {
    navigate.mockClear();
    telegram.inside = false;
    telegram.login.mockReset();
    useAppStore.setState({
      onboardingCompleted: false,
      privacyAccepted: false,
      privacyVersion: null,
      isAuthenticated: false,
    });
    useAppStore.getState().updateProfile({ language: 'ru' });
  });

  it('до трёх согласий дальше не пускает ни одна кнопка', () => {
    renderScreen();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    expect(primary()).toBeDisabled();
    expect(screen.queryByText('Без аккаунта')).toBeNull();

    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[1]);
    expect(primary()).toBeDisabled();
    fireEvent.click(boxes[2]);
    expect(primary()).toBeEnabled();
    expect(screen.getByText('Без аккаунта')).toBeInTheDocument();
  });

  it('регистрация запоминает согласия, но приветствие ещё не закрывает', () => {
    renderScreen();
    agreeWithAll();
    fireEvent.click(primary());

    expect(navigate).toHaveBeenCalledWith('/register');
    expect(useAppStore.getState()).toMatchObject({
      privacyAccepted: true,
      privacyVersion: CURRENT_PRIVACY_VERSION,
      onboardingCompleted: false,
    });
  });

  it('после возврата с формы согласия отмечены', () => {
    useAppStore.setState({ privacyAccepted: true, privacyVersion: CURRENT_PRIVACY_VERSION });
    renderScreen();
    screen.getAllByRole('checkbox').forEach((box) => expect(box).toBeChecked());
  });

  it('согласие со старой редакцией документов не считается', () => {
    useAppStore.setState({ privacyAccepted: true, privacyVersion: '0.9' });
    renderScreen();
    expect(primary()).toBeDisabled();
  });

  it('гостевой вход открывает приложение без аккаунта', () => {
    renderScreen();
    agreeWithAll();
    fireEvent.click(screen.getByText('Без аккаунта'));
    expect(useAppStore.getState()).toMatchObject({
      onboardingCompleted: true,
      privacyAccepted: true,
      isAuthenticated: false,
    });
  });

  it('документ открывается по ссылке и не ставит галочку', async () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'политику конфиденциальности' }));
    expect(
      await screen.findByRole('dialog', { name: 'Политика конфиденциальности' }),
    ).toBeVisible();
    expect(screen.getAllByRole('checkbox', { hidden: true })[0]).not.toBeChecked();
  });

  it('внутри Telegram вход в одно касание, а сбой не запирает человека', async () => {
    telegram.inside = true;
    telegram.login.mockResolvedValue({ ok: false, error: 'invoke_failed' });
    renderScreen();
    expect(telegram.login).not.toHaveBeenCalled();

    agreeWithAll();
    await act(async () => fireEvent.click(primary()));

    expect(telegram.login).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(primary()).toBeEnabled();
    expect(screen.getByText('Войти по почте')).toBeInTheDocument();
  });

  it('вошедшему после очистки данных нужны только согласия', () => {
    useAppStore.setState({ isAuthenticated: true });
    renderScreen();
    agreeWithAll();
    expect(screen.queryByText('Без аккаунта')).toBeNull();
    fireEvent.click(primary());
    expect(useAppStore.getState().onboardingCompleted).toBe(true);
  });
});
