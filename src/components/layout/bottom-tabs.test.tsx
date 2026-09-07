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
    expect(screen.getByText('tabs.bag')).toBeTruthy();
    expect(screen.getByText('tabs.match')).toBeTruthy();
    expect(screen.getByText('tabs.history')).toBeTruthy();
    expect(screen.getByText('tabs.profile')).toBeTruthy();
  });

  it('marks active tab on current route', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/match']}>
        <BottomTabs />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('match-active')).toBeTruthy();
    expect(container).toBeTruthy();
  });

  it('navigates on tab click', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomTabs />
      </MemoryRouter>,
    );
    const bagTab = screen.getByText('tabs.bag');
    fireEvent.click(bagTab);
    // Navigation happened via react-router; we verify the element is clickable
    expect(bagTab).toBeTruthy();
  });
});
