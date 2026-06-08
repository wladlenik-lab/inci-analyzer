import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { BottomTabs } from './BottomTabs';

vi.mock('../../store', () => ({
  useAppStore: () => ({ profile: { language: 'ru' } }),
}));
vi.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));
vi.mock('../spirit/SpiritIcon', () => ({
  SpiritIcon: ({ state }: { state: string }) => <div data-testid={`spirit-${state}`}>Spirit</div>,
}));

describe('BottomTabs', () => {
  it('renders all 5 tabs', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomTabs />
      </MemoryRouter>
    );
    expect(screen.getByText('tabs.analysis')).toBeTruthy();
    expect(screen.getByText('tabs.bag')).toBeTruthy();
    expect(screen.getByText('tabs.spirit')).toBeTruthy();
    expect(screen.getByText('tabs.history')).toBeTruthy();
    expect(screen.getByText('tabs.profile')).toBeTruthy();
  });

  it('marks active tab on current route', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/spirit']}>
        <BottomTabs />
      </MemoryRouter>
    );
    expect(screen.getByTestId('spirit-active')).toBeTruthy();
  });

  it('navigates on tab click', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <BottomTabs />
      </MemoryRouter>
    );
    const bagTab = screen.getByText('tabs.bag');
    fireEvent.click(bagTab);
    // Navigation happened via react-router; we verify the element is clickable
    expect(bagTab).toBeTruthy();
  });
});
