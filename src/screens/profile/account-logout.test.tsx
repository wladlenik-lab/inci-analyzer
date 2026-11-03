/**
 * Выход из аккаунта как отдельное действие (AccountSection + LogoutModal).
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
import { LogoutModal } from './modals/LogoutModal';
import type { AccountInfo } from '../../types';

const store = { profile: { language: 'ru' } };
vi.mock('../../store', () => ({ useAppStore: () => store }));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const t = (key: string) => key;
const ACCOUNT: AccountInfo = {
  id: 1,
  email: 'owner@example.com',
  authProvider: 'email',
  isPremium: false,
  isAdmin: false,
  createdAt: '2026-01-01T00:00:00Z',
};

function renderSection(props: Partial<Parameters<typeof AccountSection>[0]> = {}) {
  const onLogout = vi.fn();
  render(
    <MemoryRouter>
      <AccountSection
        account={ACCOUNT}
        t={t}
        onLogin={vi.fn()}
        onExportData={vi.fn()}
        onDeleteAccount={vi.fn()}
        onLogout={onLogout}
        {...props}
      />
    </MemoryRouter>,
  );
  return onLogout;
}

describe('AccountSection: выход из аккаунта', () => {
  it('у вошедшего есть ряд «Выйти», и он вызывает onLogout', () => {
    const onLogout = renderSection();
    fireEvent.click(screen.getByText('profile.accountLogout'));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('гостю ряд не показывается — ему нужна «Войти», а не мёртвая кнопка', () => {
    renderSection({ account: null });
    expect(screen.queryByText('profile.accountLogout')).toBeNull();
    expect(screen.getByText('profile.accountLogin')).toBeTruthy();
  });

  it('без пропа onLogout ряда нет (модалка живёт у родителя, а не здесь)', () => {
    renderSection({ onLogout: undefined });
    expect(screen.queryByText('profile.accountLogout')).toBeNull();
  });

  it('«Удалить аккаунт» остался отдельным рядом — выход его не подменил', () => {
    renderSection();
    expect(screen.getByText('profile.accountDeleteAccount')).toBeTruthy();
    expect(screen.getByText('profile.accountLogout')).toBeTruthy();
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
