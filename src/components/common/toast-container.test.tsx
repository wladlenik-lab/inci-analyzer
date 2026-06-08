/**
 * ToastContainer Tests
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const mockRemoveToast = vi.fn();

vi.mock('../../store', () => ({
  useAppStore: vi.fn(() => ({
    toasts: [
      { id: '1', message: 'First toast', type: 'success' as const, duration: 3000 },
      { id: '2', message: 'Second toast', type: 'error' as const, duration: 3000 },
    ],
    removeToast: mockRemoveToast,
  })),
}));

import { useAppStore } from '../../store';
import { ToastContainer } from './ToastContainer';

describe('ToastContainer', () => {
  it('renders all toasts', () => {
    render(<ToastContainer />);
    expect(screen.getByText('First toast')).toBeTruthy();
    expect(screen.getByText('Second toast')).toBeTruthy();
  });

  it('renders nothing when no toasts', () => {
    vi.mocked(useAppStore).mockReturnValue({
      toasts: [],
      removeToast: mockRemoveToast,
    } as any);
    const { container } = render(<ToastContainer />);
    expect(container.firstChild?.childNodes.length).toBe(0);
  });
});
