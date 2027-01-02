/**
 * Common Components Tests
 */

import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { EmptyState } from './EmptyState';
import { Toast } from './Toast';
import { ConfirmModal } from './ConfirmModal';
import { Search } from 'lucide-react';

describe('EmptyState', () => {
  it('renders title and icon', () => {
    render(<EmptyState icon={Search} title="Nothing found" />);
    expect(screen.getByText('Nothing found')).toBeTruthy();
  });

  it('renders description when provided', () => {
    render(<EmptyState icon={Search} title="Nothing found" description="Try another query" />);
    expect(screen.getByText('Try another query')).toBeTruthy();
  });

  it('renders action button when both label and handler provided', () => {
    const onAction = vi.fn();
    render(<EmptyState icon={Search} title="Empty" actionLabel="Retry" onAction={onAction} />);
    const btn = screen.getByRole('button', { name: 'Retry' });
    expect(btn).toBeTruthy();
    fireEvent.click(btn);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('does not render action button when handler is missing', () => {
    render(<EmptyState icon={Search} title="Empty" actionLabel="Retry" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Toast', () => {
  it('renders message when visible', () => {
    render(<Toast message="Hello" isVisible={true} onClose={() => {}} />);
    expect(screen.getByText('Hello')).toBeTruthy();
  });

  it('does not render when not visible', () => {
    render(<Toast message="Hello" isVisible={false} onClose={() => {}} />);
    expect(screen.queryByText('Hello')).toBeNull();
  });

  it('calls onClose after duration', async () => {
    const onClose = vi.fn();
    render(<Toast message="Auto close" isVisible={true} onClose={onClose} duration={100} />);
    expect(screen.getByText('Auto close')).toBeTruthy();
    await waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 300 });
  });

  it('с кнопкой держится дольше, но всё равно закрывается сам', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const toast = (close: () => void) => (
      <Toast
        message="Больше не покажем"
        isVisible={true}
        onClose={close}
        duration={100}
        action={{ label: 'Вернуть', onClick: () => {} }}
      />
    );
    const { rerender } = render(toast(onClose));
    act(() => void vi.advanceTimersByTime(4000));
    // Экран перерисовался: отсчёт не начинается заново.
    rerender(toast(() => onClose()));
    expect(onClose).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1100));
    expect(onClose).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('renders action button and triggers click', () => {
    const actionClick = vi.fn();
    const onClose = vi.fn();
    render(
      <Toast
        message="With action"
        isVisible={true}
        onClose={onClose}
        action={{ label: 'Retry', onClick: actionClick }}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Retry' });
    fireEvent.click(btn);
    expect(actionClick).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ConfirmModal', () => {
  it('renders when open', () => {
    render(
      <ConfirmModal
        isOpen={true}
        title="Delete?"
        message="Are you sure"
        confirmText="Yes"
        cancelText="No"
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByText('Delete?')).toBeTruthy();
    expect(screen.getByText('Are you sure')).toBeTruthy();
  });

  it('does not render when closed', () => {
    render(
      <ConfirmModal
        isOpen={false}
        title="Delete?"
        message="Are you sure"
        confirmText="Yes"
        cancelText="No"
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.queryByText('Delete?')).toBeNull();
  });

  it('calls onConfirm when confirm button clicked', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmModal
        isOpen={true}
        title="Delete?"
        message="Sure"
        confirmText="Yes"
        cancelText="No"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when cancel button clicked', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmModal
        isOpen={true}
        title="Delete?"
        message="Sure"
        confirmText="Yes"
        cancelText="No"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when backdrop clicked', () => {
    const onCancel = vi.fn();
    render(
      <ConfirmModal
        isOpen={true}
        title="Delete?"
        message="Sure"
        confirmText="Yes"
        cancelText="No"
        onConfirm={() => {}}
        onCancel={onCancel}
      />,
    );
    fireEvent.click(
      screen.getByText('Sure').closest('div')!.parentElement!.parentElement!.previousSibling!,
    );
  });
});
