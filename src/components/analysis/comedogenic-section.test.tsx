import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ComedogenicSection } from './ComedogenicSection';
import { useAppStore } from '../../store';

vi.mock('../../store', () => ({ useAppStore: vi.fn() }));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const mockUseAppStore = vi.mocked(useAppStore);

describe('ComedogenicSection', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        comedogenic: [{ name: 'Coconut Oil', rating: 4, description: 'Highly comedogenic' }],
      },
      profile: { language: 'ru' },
    } as any);
  });

  it('returns null when no comedogenic data', () => {
    mockUseAppStore.mockReturnValue({ currentAnalysis: {}, profile: { language: 'ru' } } as any);
    const { container } = render(<ComedogenicSection />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null when comedogenic array is empty', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: { comedogenic: [] },
      profile: { language: 'ru' },
    } as any);
    const { container } = render(<ComedogenicSection />);
    expect(container.firstChild).toBeNull();
  });

  it('renders section title', () => {
    render(<ComedogenicSection />);
    expect(screen.getByText('result.comedogenic')).toBeTruthy();
  });

  it('renders ingredient names and descriptions', () => {
    render(<ComedogenicSection />);
    expect(screen.getByText('Coconut Oil')).toBeTruthy();
    expect(screen.getByText('Highly comedogenic')).toBeTruthy();
  });

  it('renders multiple ingredients', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        comedogenic: [
          { name: 'A', rating: 3, description: 'desc A' },
          { name: 'B', rating: 4, description: 'desc B' },
        ],
      },
      profile: { language: 'ru' },
    } as any);
    render(<ComedogenicSection />);
    expect(screen.getByText('A')).toBeTruthy();
    expect(screen.getByText('B')).toBeTruthy();
    expect(screen.getByText('desc A')).toBeTruthy();
    expect(screen.getByText('desc B')).toBeTruthy();
  });
});
