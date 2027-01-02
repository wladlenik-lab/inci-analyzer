/**
 * HistoryScreen Tests — Stage 5 simplified cards, retention disclosure and
 * reliable delete/undo behaviour.
 */
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HistoryScreen } from './HistoryScreen';
import '@testing-library/jest-dom';

const h = vi.hoisted(() => ({
  historyMeta: [] as any[],
  currentAnalysis: null as any,
  loadAnalysis: vi.fn(),
  deleteAnalysis: vi.fn(),
  saveAnalysis: vi.fn(),
  clearHistory: vi.fn(),
  addToCosmeticBag: vi.fn(),
  addToast: vi.fn(),
}));

vi.mock('../store', () => {
  const state = () => ({
    profile: { language: 'ru' },
    historyMeta: h.historyMeta,
    currentAnalysis: h.currentAnalysis,
    loadAnalysis: h.loadAnalysis,
    deleteAnalysis: h.deleteAnalysis,
    saveAnalysis: h.saveAnalysis,
    clearHistory: h.clearHistory,
    addToCosmeticBag: h.addToCosmeticBag,
    addToast: h.addToast,
  });
  return {
    useAppStore: Object.assign(
      (select: (s: ReturnType<typeof state>) => unknown) => select(state()),
      { getState: state },
    ),
  };
});

vi.mock('../i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({
      children,
      initial: _initial,
      animate: _animate,
      exit: _exit,
      layout: _layout,
      transition: _transition,
      ...rest
    }: any) => <div {...rest}>{children}</div>,
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const record = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  date: '2026-11-20T10:00:00.000Z',
  productType: 'serum',
  productTypeRu: 'Сыворотка',
  name: `Serum ${id}`,
  overallScore: 8,
  algorithmVerdict: 'good',
  rawComposition: 'water, glycerin, niacinamide',
  ...over,
});

function renderHistory() {
  return render(
    <MemoryRouter>
      <HistoryScreen />
    </MemoryRouter>,
  );
}

describe('HistoryScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.historyMeta = [record('a'), record('b', { name: 'Cream B', productType: 'cream' })];
    h.currentAnalysis = null;
    h.loadAnalysis.mockImplementation(async (id: string) => {
      const found = h.historyMeta.find((m) => m.id === id) ?? null;
      h.currentAnalysis = found;
      return found;
    });
    h.deleteAnalysis.mockResolvedValue(true);
    h.saveAnalysis.mockResolvedValue(true);
    h.clearHistory.mockResolvedValue(true);
  });

  it('discloses the local retention policy', () => {
    renderHistory();
    expect(screen.getByTestId('history-retention-policy')).toHaveTextContent(
      'history.storagePolicy',
    );
  });

  it('shows a simplified card: identity, verdict, score and primary actions', () => {
    renderHistory();
    expect(screen.getByText('Serum a')).toBeInTheDocument();
    expect(screen.getByTestId('history-score-a')).toHaveTextContent('8/10');
    expect(screen.getByTestId('history-open-a')).toBeInTheDocument();
    expect(screen.getByTestId('history-more-a')).toBeInTheDocument();
    // Raw INCI is no longer dumped on the card (search still uses it).
    expect(screen.queryByText(/water, glycerin/)).not.toBeInTheDocument();
  });

  it('does not reveal a score when ingredient recognition is below the threshold', () => {
    h.historyMeta = [record('uncertain', { overallScore: 5, scoreWithheld: true })];
    renderHistory();
    expect(screen.getByTestId('history-score-uncertain')).toHaveTextContent('—');
    expect(screen.queryByText('5')).not.toBeInTheDocument();
  });

  it('opens a record through loadAnalysis', async () => {
    renderHistory();
    fireEvent.click(screen.getByTestId('history-open-a'));
    await waitFor(() => expect(h.loadAnalysis).toHaveBeenCalledWith('a'));
  });

  it('keeps secondary actions behind the More menu', () => {
    renderHistory();
    expect(screen.queryByText('history.delete')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('history-more-a'));
    expect(screen.getByText('history.delete')).toBeInTheDocument();
    expect(screen.getAllByText(/history.addToBag/).length).toBeGreaterThan(0);
  });

  it('shows undo only after a successful delete', async () => {
    renderHistory();
    fireEvent.click(screen.getByTestId('history-more-a'));
    fireEvent.click(screen.getByText('history.delete'));
    await waitFor(() => expect(h.deleteAnalysis).toHaveBeenCalledWith('a'));
    expect(await screen.findByTestId('history-undo-bar')).toBeInTheDocument();
  });

  it('does not show undo when the device delete fails', async () => {
    h.deleteAnalysis.mockResolvedValue(false);
    renderHistory();
    fireEvent.click(screen.getByTestId('history-more-a'));
    fireEvent.click(screen.getByText('history.delete'));
    await waitFor(() => expect(h.deleteAnalysis).toHaveBeenCalled());
    expect(screen.queryByTestId('history-undo-bar')).not.toBeInTheDocument();
  });

  it('undo restores the record through saveAnalysis', async () => {
    renderHistory();
    fireEvent.click(screen.getByTestId('history-more-a'));
    fireEvent.click(screen.getByText('history.delete'));
    const undo = await screen.findByTestId('history-undo-bar');
    fireEvent.click(within(undo).getByText('history.undoBtn'));
    await waitFor(() => expect(h.saveAnalysis).toHaveBeenCalled());
  });

  it('search still matches the raw composition even though cards hide it', () => {
    renderHistory();
    fireEvent.change(screen.getByPlaceholderText('history.searchPlaceholder'), {
      target: { value: 'niacinamide' },
    });
    expect(screen.getByText('Serum a')).toBeInTheDocument();
    expect(screen.getByText('Cream B')).toBeInTheDocument();
  });

  it('итог появляется с трёх разборов и считает только те, где есть балл', () => {
    const { unmount } = renderHistory();
    expect(screen.queryByTestId('history-summary')).not.toBeInTheDocument();
    unmount();
    h.historyMeta = [
      record('a'),
      record('b'),
      record('c', { overallScore: 3 }),
      record('d', { scoreWithheld: true }),
    ];
    renderHistory();
    const summary = screen.getByTestId('history-summary');
    expect(summary).toHaveTextContent('history.summaryPart.good');
    expect(summary).toHaveTextContent('history.summaryPart.danger');
    expect(summary).not.toHaveTextContent('history.summaryPart.warning');
  });
});
