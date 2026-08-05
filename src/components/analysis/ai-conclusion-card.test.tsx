/**
 * AIConclusionCard Tests
 * Tests for AIConclusionCard component
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AIConclusionCard } from './AIConclusionCard';
import { useAppStore } from '../../store';

// Mock dependencies
vi.mock('../../store', () => ({
  useAppStore: vi.fn(),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const mockUseAppStore = vi.mocked(useAppStore);

const mockProfile = {
  language: 'ru',
  skinType: 'normal' as const,
  sensitivity: 'low' as const,
  concerns: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: false,
  concentrationUnit: 'percent' as const,
  showConflicts: false,
  theme: 'light' as const,
};

describe('AIConclusionCard', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: null,
      profile: mockProfile,
    });
  });

  it('returns null when no currentAnalysis', () => {
    const { container } = render(<AIConclusionCard />);
    expect(container.firstChild).toBeNull();
  });

  it('renders with AI analysis text', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        aiConclusion: 'This is an AI-generated analysis text with detailed insights.',
        analysisConfidence: { level: 'medium', source: 'database', score: 68, reason: 'Test confidence' },
      },
      profile: mockProfile,
    });

    render(<AIConclusionCard />);
    
    expect(screen.getByText('result.expertAnalysis')).toBeTruthy();
    expect(screen.getByText(/This is an AI-generated analysis text with detailed insights/)).toBeTruthy();
    expect(screen.getByText(/68\/100/)).toBeTruthy();
  });

  it('renders fallback when no AI conclusion', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        aiConclusion: null,
      },
      profile: mockProfile,
    });

    render(<AIConclusionCard />);
    
    expect(screen.getByText('result.expertAnalysis')).toBeTruthy();
    expect(screen.getByText('result.basicAnalysis')).toBeTruthy();
  });

  it('renders with empty AI conclusion', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        aiConclusion: '',
      },
      profile: mockProfile,
    });

    render(<AIConclusionCard />);
    
    expect(screen.getByText('result.expertAnalysis')).toBeTruthy();
    expect(screen.getByText('result.basicAnalysis')).toBeTruthy();
  });

  it('applies correct styling for AI badge', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        aiConclusion: 'AI analysis text',
      },
      profile: mockProfile,
    });

    const { container } = render(<AIConclusionCard />);
    
    // The previous implementation used an AI badge with .bg-primary
    // But now we just use a stylized card, so we test for card classes instead.
    const card = container.querySelector('.rounded-2xl');
    expect(card).toBeTruthy();
  });

  it('applies correct styling for fallback badge', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        aiConclusion: null,
      },
      profile: mockProfile,
    });

    const { container } = render(<AIConclusionCard />);
    
    const fallbackBadge = container.querySelector('.bg-border-main');
    expect(fallbackBadge).toBeTruthy();
    expect(fallbackBadge?.classList.contains('text-text-secondary')).toBe(true);
  });

  it('handles multiline AI text correctly', () => {
    const multilineText = 'Line 1\nLine 2\nLine 3';
    
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        aiConclusion: multilineText,
      },
      profile: mockProfile,
    });

    const { container } = render(<AIConclusionCard />);
    
    // Check the container has the text with line breaks preserved
    const textElement = container.querySelector('.italic');
    expect(textElement).toBeTruthy();
    
    // Check the text content contains all lines
    expect(textElement?.textContent).toContain('Line 1');
    expect(textElement?.textContent).toContain('Line 2');
    expect(textElement?.textContent).toContain('Line 3');
  });

  it('has proper component structure', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        aiConclusion: 'Test analysis',
      },
      profile: mockProfile,
    });

    const { container } = render(<AIConclusionCard />);
    
    // Main card container
    const card = container.querySelector('.rounded-2xl');
    expect(card).toBeTruthy();
    // Verify it has the dynamic background class based on score (e.g. bg-rose-50 for score 0)
    expect(card?.className).toMatch(/bg-(emerald|amber|rose)-50/);
    
    // Header section
    const header = container.querySelector('.flex.justify-between');
    expect(header).toBeTruthy();
    
    // Title
    expect(screen.getByText('result.expertAnalysis')).toBeTruthy();
  });

  it('never shows loading state (isAiLoading is always false)', () => {
    mockUseAppStore.mockReturnValue({
      currentAnalysis: {
        aiConclusion: 'Test analysis',
      },
      profile: mockProfile,
    });

    const { container } = render(<AIConclusionCard />);
    
    // Should not show loading skeleton (Sparkles icon has animate-pulse but not the skeleton)
    expect(container.querySelector('.space-y-2.animate-pulse')).toBeNull();
    
    // Should show the actual text
    expect(screen.getByText(/Test analysis/)).toBeTruthy();
  });
});
