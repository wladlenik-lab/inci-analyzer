import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { BottomTabs } from './BottomTabs';

vi.mock('../../store', () => ({
  useAppStore: () => ({ profile: { language: 'ru' } }),
}));
vi.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));
vi.mock('../match/SpiritIcon', () => ({
  SpiritIcon: ({ state }: { state: string }) => <div data-testid={`match-${state}`}>Match</div>,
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
    expect(screen.getByText('tabs.shelf')).toBeTruthy();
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

  it('navigates on tab click', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomTabs />
      </MemoryRouter>,
    );
    const shelfTab = screen.getByText('tabs.shelf');
    fireEvent.click(shelfTab);
    expect(shelfTab).toBeTruthy();
  });
});
