import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ChatMessage } from './ChatMessage';

// Mock framer-motion
const MotionTag: any =
  (tag: string) =>
  ({ children, ...rest }: any) =>
    React.createElement(tag, rest, children);
vi.mock('framer-motion', () => ({
  motion: new Proxy({} as any, { get: (_t, prop: string) => MotionTag(prop) }),
}));

// Mock clipboard & share API
Object.assign(navigator, {
  clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  share: vi.fn().mockResolvedValue(undefined),
});

// Mock useAppStore
vi.mock('../../store', () => ({
  useAppStore: () => ({
    profile: { language: 'ru' },
  }),
}));

// Mock i18n
vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const userMsg = {
  id: '1',
  role: 'user' as const,
  content: 'Hello',
  createdAt: new Date().toISOString(),
};
const assistantMsg = {
  id: '2',
  role: 'assistant' as const,
  content: 'Действие: увлажнение\nСовет: тест',
  createdAt: new Date().toISOString(),
};

// Wrapper component with Router context
const renderWithRouter = (ui: React.ReactElement) => {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
};

describe('ChatMessage', () => {
  beforeEach(() => {
    (navigator.clipboard.writeText as any).mockClear?.();
    (navigator.share as any).mockClear?.();
  });

  it('renders user message bubble', () => {
    renderWithRouter(<ChatMessage message={userMsg} />);
    expect(screen.getByText('Hello')).toBeTruthy();
  });

  it('renders assistant message with actions', () => {
    renderWithRouter(<ChatMessage message={assistantMsg} />);
    // Content formatting may split nodes; ensure message container rendered by checking action buttons
    expect(screen.getByTitle('Сохранить')).toBeTruthy();
    expect(screen.getByTitle('Копировать')).toBeTruthy();
    expect(screen.getByTitle('Поделиться')).toBeTruthy();
  });

  it('copies on click', async () => {
    renderWithRouter(<ChatMessage message={assistantMsg} />);
    fireEvent.click(screen.getByTitle('Копировать'));
    expect(navigator.clipboard.writeText).toHaveBeenCalled();
  });

  it('bookmarks on click and calls handler', () => {
    const onBookmark = vi.fn();
    renderWithRouter(<ChatMessage message={assistantMsg} onBookmark={onBookmark} />);
    fireEvent.click(screen.getByTitle('Сохранить'));
    expect(onBookmark).toHaveBeenCalledWith(assistantMsg.content);
  });

  it('shows typing indicator', () => {
    renderWithRouter(<ChatMessage message={assistantMsg} isTyping />);
    // Content hidden during typing
    expect(screen.queryByText(/Действие:/)).toBeNull();
  });
});
