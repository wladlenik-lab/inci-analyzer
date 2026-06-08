import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AnalysisDetailSheet } from './AnalysisDetailSheet';

vi.mock('../../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru' },
  }),
}));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const analysis = {
  health: 'green' as const,
  healthLabel: 'Good',
  conflicts: [],
  synergies: [],
  missingSteps: [],
  duplicateActives: [],
};

const onClose = vi.fn();

describe('AnalysisDetailSheet', () => {
  it('renders sheet with analysis title', () => {
    render(<AnalysisDetailSheet analysis={analysis} onClose={onClose} />);
    expect(screen.getByText('Good')).toBeTruthy();
  });
});
