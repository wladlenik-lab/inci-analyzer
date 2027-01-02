/** Экран профиля целиком: строки с ответами, вопросы, выход и удаление. */
import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '../store';
import type { AccountInfo, UserProfile } from '../types';
import { ProfileScreen } from './ProfileScreen';

vi.mock('../components/subscription/SubscriptionPlans', () => ({
  SubscriptionPlans: () => <div data-testid="subscription-plans" />,
}));

const initial = useAppStore.getState();
const account = {
  id: 1,
  email: 'test@example.com',
  authProvider: 'email',
  isPremium: false,
  createdAt: null,
} as AccountInfo;

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{pathname + search}</div>;
}

function open(profile: Partial<UserProfile> = {}, state?: Record<string, unknown>) {
  useAppStore.setState({ profile: { ...initial.profile, language: 'ru', ...profile } });
  render(
    <MemoryRouter initialEntries={[{ pathname: '/profile', state }]}>
      <Routes>
        <Route path="/profile" element={<ProfileScreen />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}
const row = (id: string) => screen.getByTestId(`profile-row-${id}`);

describe('ProfileScreen', () => {
  beforeEach(() => {
    useAppStore.setState(initial, true);
    window.history.replaceState({}, '');
  });

  it('показывает ответы человека, а незаполненное зовёт указать', () => {
    open({
      personalized: true,
      skinType: 'oily',
      concerns: ['acne', 'pores'],
      allergies: ['Отдушка'],
      hairType: undefined,
    });
    expect(row('skinType')).toHaveTextContent('Жирная');
    expect(row('concerns')).toHaveTextContent('Акне / Прыщи и ещё 1');
    expect(row('allergies')).toHaveTextContent('Отдушка');
    expect(row('pregnancy')).toHaveTextContent('Нет');
    expect(row('hairType')).toHaveTextContent('Указать');
    expect(screen.queryByTestId('profile-row-curlType')).toBeNull();
  });

  it('не падает на профиле без новых полей', () => {
    open({ concerns: undefined, allergies: undefined, hairConcerns: undefined } as never);
    expect(row('concerns')).toHaveTextContent('Указать');
    expect(row('allergies')).toHaveTextContent('Нет');
  });

  it('ответ сохраняется и сразу виден в строке', () => {
    open({ personalized: false });
    fireEvent.click(row('skinType'));
    fireEvent.click(screen.getByTestId('profile-answer-dry'));
    fireEvent.click(screen.getByTestId('profile-question-save'));
    expect(screen.queryByTestId('profile-question')).toBeNull();
    expect(row('skinType')).toHaveTextContent('Сухая');
    expect(useAppStore.getState().profile).toMatchObject({ skinType: 'dry', personalized: true });
  });

  it('открывает нужный вопрос по ссылке из ухода', () => {
    open({ allergies: ['хлорка'] }, { edit: 'allergies' });
    expect(within(screen.getByTestId('profile-question')).getByText('хлорка')).toBeTruthy();
  });

  it('вместо советов вход в Premium, он открывает тарифы', () => {
    open({ skinType: 'oily' });
    expect(screen.queryByTestId('profile-advice')).toBeNull();
    const card = screen.getByTestId('profile-premium');
    expect(card).toHaveTextContent('Premium');
    fireEvent.click(card);
    expect(screen.getByTestId('subscription-plans')).toBeTruthy();
  });

  it('экспорта и очистки кэша в настройках больше нет', () => {
    open();
    expect(screen.queryByText(/Экспорт данных/)).toBeNull();
    expect(screen.queryByText(/Очистить кэш/)).toBeNull();
  });

  it('строгий режим и тема меняются на месте', () => {
    open({ strictMode: false, theme: 'light' });
    fireEvent.click(screen.getByRole('switch', { name: 'Строгий режим' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Тёмная' }));
    expect(useAppStore.getState().profile).toMatchObject({ strictMode: true, theme: 'dark' });
  });

  it('гостю не предлагает выйти и удалить то, чего у него нет', () => {
    open();
    expect(screen.getByText('Вы не вошли')).toBeTruthy();
    expect(screen.queryByText('Выйти из аккаунта')).toBeNull();
    expect(screen.queryByText('Удалить аккаунт')).toBeNull();
  });

  it('выход открывает подтверждение выхода, а не удаления', () => {
    useAppStore.setState({ account });
    const onLogout = vi.fn();
    useAppStore.setState({ onLogout });
    open();
    fireEvent.click(screen.getByText('Выйти из аккаунта'));
    expect(screen.getByText('Выйти из аккаунта?')).toBeTruthy();
    expect(screen.queryByText('Удалить аккаунт?')).toBeNull();
    expect(onLogout).not.toHaveBeenCalled();
  });

  it('«Хочу купить» ведёт в раздел ухода', () => {
    open();
    fireEvent.click(screen.getByTestId('profile-wishlist-entry'));
    expect(screen.getByTestId('where')).toHaveTextContent('/cosmeticbag?tab=wishlist');
  });
});
