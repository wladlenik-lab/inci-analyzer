import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SynergiesConflictsSection } from './SynergiesConflictsSection';
import { useAppStore } from '../../store';

vi.mock('../../store', () => ({ useAppStore: vi.fn() }));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const mockUseAppStore = vi.mocked(useAppStore);

describe('SynergiesConflictsSection', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: { synergies: ['Niacinamide + Zinc'], conflicts: ['Retinol + AHA'] },
      profile: { language: 'ru', showConflicts: true },
    } as any);
  });

  it('returns null when no analysis', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: null,
      profile: { language: 'ru', showConflicts: true },
    } as any);
    const { container } = render(<SynergiesConflictsSection />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null when no synergies or conflicts', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: { synergies: [], conflicts: [] },
      profile: { language: 'ru', showConflicts: true },
    } as any);
    const { container } = render(<SynergiesConflictsSection />);
    expect(container.firstChild).toBeNull();
  });

  it('renders synergies section', () => {
    render(<SynergiesConflictsSection />);
    expect(screen.getByText('result.synergy')).toBeTruthy();
    expect(screen.getByText('Niacinamide + Zinc')).toBeTruthy();
  });

  it('renders conflicts section when showConflicts is true', () => {
    render(<SynergiesConflictsSection />);
    expect(screen.getByText('result.conflict')).toBeTruthy();
    expect(screen.getByText('Retinol + AHA')).toBeTruthy();
  });

  it('hides conflicts when showConflicts is false', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: { synergies: ['Niacinamide + Zinc'], conflicts: ['Retinol + AHA'] },
      profile: { language: 'ru', showConflicts: false },
    } as any);
    render(<SynergiesConflictsSection />);
    expect(screen.getByText('result.synergy')).toBeTruthy();
    expect(screen.queryByText('result.conflict')).toBeNull();
    expect(screen.queryByText('Retinol + AHA')).toBeNull();
  });

  it('renders only conflicts when no synergies', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: { synergies: [], conflicts: ['A + B conflict'] },
      profile: { language: 'ru', showConflicts: true },
    } as any);
    render(<SynergiesConflictsSection />);
    expect(screen.queryByText('result.synergy')).toBeNull();
    expect(screen.getByText('result.conflict')).toBeTruthy();
    expect(screen.getByText('A + B conflict')).toBeTruthy();
  });
});
