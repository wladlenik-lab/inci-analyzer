/**
 * Выход из аккаунта как отдельное действие (PrivacySection + LogoutModal).
 *
 * Найдено прокликом 18.10.2026: `onLogout` в сторе жил с самого начала
 * приложения, но до него не вела ни одна кнопка — на чужом телефоне можно
 * было только УДАЛИТЬ аккаунт. Тесты держат три границы: ряд «Выйти» есть у
 * вошедшего и отсутствует у гостя; модалка различает «выйти» и «выйти и
 * стереть это устройство» (история разборов живёт локально, и решать, стирать
 * её или нет, должен человек, а не приложение); закрытие модалки не является
 * выходом.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi } from 'vitest';
import { AccountSection } from './sections/AccountSection';
import { PrivacySection } from './sections/PrivacySection';
import { LogoutModal } from './modals/LogoutModal';
import type { AccountInfo } from '../../types';

const t = (key: string) => key;
const ACCOUNT: AccountInfo = {
  id: 1,
  email: 'owner@example.com',
  authProvider: 'email',
  isPremium: false,
  isAdmin: false,
  createdAt: '2026-01-01T00:00:00Z',
};

function renderAccount(account: AccountInfo | null, firstName = '') {
  render(
    <MemoryRouter>
      <AccountSection
        account={account}
        profile={{ firstName, language: 'ru' }}
        t={t}
        onLogin={vi.fn()}
      />
    </MemoryRouter>,
  );
}

function renderData(hasAccount: boolean) {
  const onLogout = vi.fn();
  render(
    <PrivacySection
      t={t}
      onExportData={vi.fn()}
      onClearCache={vi.fn()}
      onLogout={onLogout}
      onDeleteAccount={vi.fn()}
      hasAccount={hasAccount}
    />,
  );
  return onLogout;
}

describe('«Данные и аккаунт»', () => {
  it('у вошедшего есть ряд «Выйти», отдельный от удаления', () => {
    const onLogout = renderData(true);
    fireEvent.click(screen.getByText('profile.accountLogout'));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.getByText('profile.accountDeleteAccount')).toBeTruthy();
  });

  it('гостю не предлагаем выйти и удалить то, чего у него нет', () => {
    renderData(false);
    expect(screen.queryByText('profile.accountLogout')).toBeNull();
    expect(screen.queryByText('profile.accountDeleteAccount')).toBeNull();
    expect(screen.getByText('profile.exportData')).toBeTruthy();
  });
});

describe('AccountSection', () => {
  it('гостю предлагает войти', () => {
    renderAccount(null);
    expect(screen.getByText('profile.accountLogin')).toBeTruthy();
  });

  it('у Telegram-аккаунта показывает имя, а не служебный адрес', () => {
    renderAccount(
      { ...ACCOUNT, authProvider: 'telegram', email: 'tg_42@tg.inci-analyzer.app' },
      'Аня',
    );
    expect(screen.getByText('Аня')).toBeTruthy();
    expect(screen.queryByText(/tg_42/)).toBeNull();
  });

  it('вход в админку виден только админу', () => {
    renderAccount(ACCOUNT);
    expect(screen.queryByText('profile.adminPanel')).toBeNull();
    renderAccount({ ...ACCOUNT, isAdmin: true });
    expect(screen.getByText('profile.adminPanel')).toBeTruthy();
  });
});

describe('LogoutModal: два разных выхода', () => {
  it('обычный выход не стирает локальные данные', () => {
    const onSignOut = vi.fn();
    const onSignOutAndErase = vi.fn();
    render(
      <LogoutModal
        open
        onClose={vi.fn()}
        onSignOut={onSignOut}
        onSignOutAndErase={onSignOutAndErase}
        t={t}
      />,
    );
    fireEvent.click(screen.getByTestId('logout-confirm'));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(onSignOutAndErase).not.toHaveBeenCalled();
  });

  it('вариант для общего устройства стирает локальные данные', () => {
    const onSignOut = vi.fn();
    const onSignOutAndErase = vi.fn();
    render(
      <LogoutModal
        open
        onClose={vi.fn()}
        onSignOut={onSignOut}
        onSignOutAndErase={onSignOutAndErase}
        t={t}
      />,
    );
    fireEvent.click(screen.getByTestId('logout-erase'));
    expect(onSignOutAndErase).toHaveBeenCalledTimes(1);
    expect(onSignOut).not.toHaveBeenCalled();
  });

  it('закрыть — не выйти: ни одно действие не вызывается', () => {
    const onSignOut = vi.fn();
    const onSignOutAndErase = vi.fn();
    const onClose = vi.fn();
    render(
      <LogoutModal
        open
        onClose={onClose}
        onSignOut={onSignOut}
        onSignOutAndErase={onSignOutAndErase}
        t={t}
      />,
    );
    fireEvent.click(screen.getByText('profile.cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSignOut).not.toHaveBeenCalled();
    expect(onSignOutAndErase).not.toHaveBeenCalled();
  });

  it('закрытая модалка не держит кнопки в DOM', () => {
    render(
      <LogoutModal
        open={false}
        onClose={vi.fn()}
        onSignOut={vi.fn()}
        onSignOutAndErase={vi.fn()}
        t={t}
      />,
    );
    expect(screen.queryByTestId('logout-confirm')).toBeNull();
  });
});
