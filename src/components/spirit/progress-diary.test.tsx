import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProgressDiary } from './ProgressDiary';
import { useAppStore } from '../../store';

vi.mock('../../store', () => ({ useAppStore: vi.fn() }));
vi.mock('../../i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../services', () => {
  return {
    createProgressEntry: vi.fn(),
    fetchProgressEntries: vi.fn(),
    compressImage: vi.fn().mockResolvedValue('data:image/png;base64,xxx')
  };
});
vi.mock('../common', () => ({ EmptyState: ({ title }: any) => <div>{title}</div> }));

const mockUseAppStore = vi.mocked(useAppStore);
// Import mocked fns via ESM import to satisfy bundler
import * as Services from '../../services';
const createProgressEntry = Services.createProgressEntry as unknown as ReturnType<typeof vi.fn>;
const fetchProgressEntries = Services.fetchProgressEntries as unknown as ReturnType<typeof vi.fn>;

const baseProfile = { language: 'ru' } as any;
const baseStore = {
  addToast: vi.fn(),
  historyMeta: [
    { id: 'a1', productTypeRu: 'Крем', date: new Date().toISOString() },
  ],
  profile: baseProfile,
};

const entries = [
  { id: 'e1', moodScore: 6, symptomLevel: 3, note: 'Норм', createdAt: new Date().toISOString() },
  { id: 'e2', moodScore: 8, symptomLevel: 2, note: '', createdAt: new Date(Date.now() - 86400000).toISOString() },
];

describe('ProgressDiary', () => {
  beforeEach(() => {
    mockUseAppStore.mockReturnValue(baseStore as any);
    (fetchProgressEntries as any).mockResolvedValue(entries);
    (createProgressEntry as any).mockResolvedValue(undefined);
    baseStore.addToast.mockClear();
  });

  it('loads and renders entries', async () => {
    render(<ProgressDiary />);
    await waitFor(() => expect(screen.getByText('progress.entriesHistory')).toBeTruthy());
    expect(screen.getAllByText(/progress.symptomsBadge/).length).toBeGreaterThan(0);
  });

  it('prevents save when note is empty', async () => {
    render(<ProgressDiary />);
    await waitFor(() => screen.getByText('progress.saveEntry'));
    fireEvent.click(screen.getByText('progress.saveEntry'));
    expect(baseStore.addToast).toHaveBeenCalledWith('progress.noteRequired', 'warning');
  });

  it('saves entry when note is provided', async () => {
    render(<ProgressDiary />);
    await waitFor(() => screen.getByText('progress.saveEntry'));
    const textarea = screen.getByPlaceholderText('progress.notePlaceholder');
    fireEvent.change(textarea, { target: { value: 'Запись' } });
    fireEvent.click(screen.getByText('progress.saveEntry'));
    await waitFor(() => expect(createProgressEntry).toHaveBeenCalled());
  });

  it('handles photo add', async () => {
    render(<ProgressDiary />);
    await waitFor(() => screen.getByText('progress.addPhoto'));
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } } as any);
    await waitFor(() => expect(screen.getByText('progress.photoAdded')).toBeTruthy());
  });
});
