import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReportIssueButton } from './ReportIssueButton';
import {
  clearProductQueue,
  readProductQueue,
  reportProductIssue,
  resetIssueReportRateLimitForTests,
} from '../../services/productQueueService';

const addToast = vi.fn();

vi.mock('../../store', () => ({
  useAppStore: (selector?: (s: unknown) => unknown) => {
    const state = {
      profile: { language: 'ru' },
      isAuthenticated: false,
      addToast,
    };
    return selector ? selector(state) : state;
  },
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

describe('ReportIssueButton & reportProductIssue (9.2)', () => {
  beforeEach(() => {
    addToast.mockReset();
    clearProductQueue();
    resetIssueReportRateLimitForTests();
  });

  it('opens accessible modal, submits issue into product queue, and triggers toast', () => {
    render(<ReportIssueButton targetType="catalog" label="Celimax Toner Pads" brand="Celimax" />);

    fireEvent.click(screen.getByTestId('report-issue-trigger'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('report-issue-reason-outdated_formula'));
    fireEvent.change(screen.getByTestId('report-issue-details'), {
      target: { value: 'New 2026 formula' },
    });
    fireEvent.click(screen.getByTestId('report-issue-submit'));

    expect(addToast).toHaveBeenCalledWith('reportIssue.sent', 'success');
    const queued = Object.keys(readProductQueue());
    expect(queued.some((k) => k.startsWith('issue:outdated_formula:celimax toner pads'))).toBe(
      true,
    );
  });

  it('enforces duplicate cooldown and hourly rate-limit quota', () => {
    const t0 = 1_700_000_000_000;
    const first = reportProductIssue({
      targetType: 'formula',
      label: 'Serum A',
      reason: 'wrong_inci',
      now: t0,
    });
    expect(first.ok).toBe(true);

    const dup = reportProductIssue({
      targetType: 'formula',
      label: 'Serum A',
      reason: 'wrong_inci',
      now: t0 + 5_000,
    });
    expect(dup.ok).toBe(false);
    expect(dup.rateLimited).toBe(true);
    expect(dup.reason).toBe('duplicate');

    for (let i = 1; i <= 4; i++) {
      expect(
        reportProductIssue({
          targetType: 'formula',
          label: `Serum ${i}`,
          reason: 'wrong_inci',
          now: t0 + i * 60_000,
        }).ok,
      ).toBe(true);
    }

    const sixth = reportProductIssue({
      targetType: 'formula',
      label: 'Serum 6',
      reason: 'wrong_inci',
      now: t0 + 300_000,
    });
    expect(sixth.ok).toBe(false);
    expect(sixth.rateLimited).toBe(true);
    expect(sixth.reason).toBe('quota');
  });
});
