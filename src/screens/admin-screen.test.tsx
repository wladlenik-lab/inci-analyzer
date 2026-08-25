import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AdminScreen } from './AdminScreen';

const navigate = vi.fn();

vi.mock('../store', () => ({
  useAppStore: vi.fn(() => ({
    profile: { language: 'ru' },
    account: { isAdmin: true },
  })),
}));
vi.mock('../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-router', async (orig) => {
  const actual: any = await orig();
  return { ...actual, useNavigate: () => navigate };
});

// Supabase chainable mock
const mockSelect = vi.fn();
const mockOrder = vi.fn();
const mockLimit = vi.fn();
const mockFrom = vi.fn();
mockSelect.mockReturnValue({ order: mockOrder, limit: mockLimit });
mockOrder.mockReturnValue({ limit: mockLimit });
mockLimit.mockResolvedValue({ data: [], error: null });

const mockSelectCount = vi.fn().mockReturnValue({});
const mockHead = vi.fn().mockResolvedValue({ count: 0, error: null });

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
    from: (table: string) => ({
      select: (..._args: any[]) =>
        table === 'profiles'
          ? { order: () => ({ limit: async () => ({ data: [], error: null }) }) }
          : {
              head: async () => ({ count: 0, error: null }),
              select: () => ({ head: async () => ({ count: 0, error: null }) }),
            },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  },
}));

describe('AdminScreen', () => {
  beforeEach(() => {
    navigate.mockClear();
  });

  it('renders stats and users table', async () => {
    render(<AdminScreen />);
    await waitFor(() => {
      // Component uses i18n keys: admin.users, admin.analyses, admin.premium, admin.today
      const headers = screen.getAllByText(/admin\.(users|analyses|premium|today|title|subtitle)/);
      expect(headers.length).toBeGreaterThan(0);
    });
  });

  it('redirects non-admin to home', async () => {
    const { useAppStore } = await import('../store');
    (useAppStore as any).mockReturnValueOnce({
      profile: { language: 'ru' },
      account: { isAdmin: false },
    });
    render(<AdminScreen />);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/', { replace: true }));
  });
});
