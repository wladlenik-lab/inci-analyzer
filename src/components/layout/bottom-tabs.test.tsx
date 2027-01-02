import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { useTabReselect } from '../../hooks/useTabReselect';
import { BottomTabs } from './BottomTabs';

vi.mock('../../store', () => ({
  useAppStore: (pick: (state: unknown) => unknown) => pick({ profile: { language: 'ru' } }),
}));
vi.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

describe('BottomTabs', () => {
  it('renders all 5 tabs', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomTabs />
      </MemoryRouter>,
    );
    expect(screen.getByText('tabs.analysis')).toBeTruthy();
    expect(screen.getByText('tabs.match')).toBeTruthy();
    expect(screen.getByText('tabs.tops')).toBeTruthy();
    expect(screen.getByText('tabs.history')).toBeTruthy();
    expect(screen.getByText('tabs.profile')).toBeTruthy();
  });

  it('marks active tab on current route', () => {
    render(
      <MemoryRouter initialEntries={['/match']}>
        <BottomTabs />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('nav-tab-match').getAttribute('aria-current')).toBe('page');
  });

  it('вложенный экран относится к вкладке, откуда пришли', () => {
    const Jump = () => {
      const navigate = useNavigate();
      return <button onClick={() => navigate('/product/x')}>product</button>;
    };
    render(
      <MemoryRouter initialEntries={['/match']}>
        <Jump />
        <BottomTabs />
      </MemoryRouter>,
    );
    const current = (id: string) => screen.getByTestId(id).getAttribute('aria-current');

    fireEvent.click(screen.getByText('tabs.tops'));
    expect(current('nav-tab-tops')).toBe('page');
    fireEvent.click(screen.getByText('product'));
    expect(current('nav-tab-tops')).toBe('page');
    expect(current('nav-tab-match')).toBeNull();
  });

  it('повторное нажатие на вкладку возвращает раздел в начало', () => {
    const onReselect = vi.fn();
    const Section = () => {
      useTabReselect('/match', onReselect);
      return null;
    };
    render(
      <MemoryRouter initialEntries={['/match']}>
        <Section />
        <BottomTabs />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('tabs.match'));
    expect(onReselect).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('tabs.tops'));
    expect(onReselect).toHaveBeenCalledTimes(1);
  });
});
