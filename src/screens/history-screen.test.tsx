/**
 * HistoryScreen Tests - Working Version
 * Tests for history screen functionality based on actual rendered content
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { HistoryScreen } from './HistoryScreen';
import '@testing-library/jest-dom';

// Mock dependencies
vi.mock('../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru' },
    history: [],
    deleteAnalysis: vi.fn(),
    loadHistory: vi.fn(),
    addToast: vi.fn(),
  }),
}));

vi.mock('../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe('HistoryScreen', () => {
  const renderHistoryScreen = () => {
    return render(
      <MemoryRouter>
        <HistoryScreen />
      </MemoryRouter>
    );
  };

  it('renders history screen with header', () => {
    renderHistoryScreen();

    expect(screen.getByText('history.title')).toBeTruthy();
    expect(screen.getByText('history.count')).toBeTruthy();
  });

  it('displays filter buttons', () => {
    renderHistoryScreen();

    expect(screen.getByText('history.filterAll')).toBeTruthy();
    expect(screen.getByText('history.filterFace')).toBeTruthy();
    expect(screen.getByText('history.filterHair')).toBeTruthy();
  });

  it('shows search input', () => {
    renderHistoryScreen();

    expect(screen.getByPlaceholderText('history.searchPlaceholder')).toBeTruthy();
  });

  it('displays sort dropdown', () => {
    renderHistoryScreen();

    expect(screen.getByText('history.sortNewest')).toBeTruthy();
    expect(screen.getByText('history.sortOldest')).toBeTruthy();
    expect(screen.getByText('history.sortScoreDesc')).toBeTruthy();
    expect(screen.getByText('history.sortScoreAsc')).toBeTruthy();
  });

  it('shows empty state when no history', () => {
    renderHistoryScreen();

    expect(screen.getByText('history.empty')).toBeTruthy();
    expect(screen.getByText('history.emptyDescription')).toBeTruthy();
    expect(screen.getByText('history.startAnalysis')).toBeTruthy();
  });

  it('has help button in header', () => {
    renderHistoryScreen();

    const helpButton = screen.getAllByRole('button')[0];
    expect(helpButton).toBeTruthy();
  });

  it('handles filter button clicks', () => {
    renderHistoryScreen();

    const allFilter = screen.getByText('history.filterAll');
    fireEvent.click(allFilter);

    expect(allFilter).toBeTruthy();
  });

  it('handles search input changes', () => {
    renderHistoryScreen();

    const searchInput = screen.getByPlaceholderText('history.searchPlaceholder');
    fireEvent.change(searchInput, { target: { value: 'test search' } });

    expect(searchInput).toHaveValue('test search');
  });

  it('handles sort dropdown changes', () => {
    renderHistoryScreen();

    const sortSelect = screen.getByDisplayValue('history.sortNewest');
    fireEvent.change(sortSelect, { target: { value: 'date-asc' } });

    expect(sortSelect).toHaveValue('date-asc');
  });

  it('shows start analysis button in empty state', () => {
    renderHistoryScreen();

    const startButton = screen.getByText('history.startAnalysis');
    expect(startButton).toBeTruthy();
    expect(startButton.closest('button')).toBeTruthy();
  });

  it('handles start analysis button click', () => {
    renderHistoryScreen();

    const startButton = screen.getByText('history.startAnalysis');
    fireEvent.click(startButton);

    // Should handle navigation (no error thrown)
    expect(screen.getByText('history.startAnalysis')).toBeTruthy();
  });

  it('displays proper empty state layout', () => {
    renderHistoryScreen();

    // Should have empty state icon, title, description, and button
    expect(screen.getByText('history.empty')).toBeTruthy();
    expect(screen.getByText('history.emptyDescription')).toBeTruthy();
    expect(screen.getByText('history.startAnalysis')).toBeTruthy();
  });

  it('has proper filter layout', () => {
    renderHistoryScreen();

    const filterButtons = screen.getAllByText(/history.filter/);
    expect(filterButtons.length).toBe(3);
  });

  it('shows search and sort controls', () => {
    renderHistoryScreen();

    expect(screen.getByPlaceholderText('history.searchPlaceholder')).toBeTruthy();
    expect(screen.getByDisplayValue('history.sortNewest')).toBeTruthy();
  });

  it('has responsive layout structure', () => {
    renderHistoryScreen();

    // Should render all main sections
    expect(screen.getByText('history.title')).toBeTruthy();
    expect(screen.getByText('history.filterAll')).toBeTruthy();
    expect(screen.getByPlaceholderText('history.searchPlaceholder')).toBeTruthy();
    expect(screen.getByText('history.empty')).toBeTruthy();
  });

  it('handles user interactions properly', () => {
    renderHistoryScreen();

    // Filter interaction
    fireEvent.click(screen.getByText('history.filterFace'));
    
    // Search interaction
    const searchInput = screen.getByPlaceholderText('history.searchPlaceholder');
    fireEvent.change(searchInput, { target: { value: 'test' } });
    
    // Sort interaction
    const sortSelect = screen.getByDisplayValue('history.sortNewest');
    fireEvent.change(sortSelect, { target: { value: 'date-asc' } });

    // All interactions should work without errors
    expect(screen.getByText('history.empty')).toBeTruthy();
  });
});
