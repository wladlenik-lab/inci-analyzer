/**
 * InputScreen Tests - Simplified Version
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { InputScreen } from './InputScreen';
import '@testing-library/jest-dom';

// Mock dependencies
vi.mock('../store', () => ({
  useAppStore: () => ({
    selectedSubcategory: { id: 'cleanser', title: 'Очищающее средство' },
    setCurrentAnalysis: vi.fn(),
    profile: { language: 'ru' },
    addToast: vi.fn(),
  }),
}));

vi.mock('../services', () => ({
  analyzeTextThroughAPI: vi.fn(),
  analyzeProductLocally: vi.fn(),
  fetchBarcodeProduct: vi.fn(),
  resolveIngredientsByNames: vi.fn(),
}));

vi.mock('../utils/inciParser', () => ({
  extractInciList: vi.fn(),
  MAX_INCI_LENGTH: 10_000,
}));

vi.mock('tesseract.js', () => ({
  createWorker: vi.fn(),
}));

vi.mock('../hooks', () => ({
  useIOSKeyboard: () => ({
    isIOS: false,
    isKeyboardVisible: false,
    scrollIntoView: vi.fn(),
  }),
}));

vi.mock('../components/scanner', () => ({
  ScannerModal: () => null,
  PhotoScannerModal: () => null,
}));

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
};
Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Mock navigator
Object.defineProperty(navigator, 'onLine', { value: true });
Object.defineProperty(navigator, 'clipboard', {
  writable: true,
  value: {
    readText: vi.fn().mockResolvedValue('Aqua, Glycerin'),
  },
});

describe('InputScreen - Simple', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.getItem.mockReturnValue(null);
  });

  it('renders without crashing', () => {
    render(
      <MemoryRouter>
        <InputScreen />
      </MemoryRouter>
    );

    expect(screen.getByText('Очищающее средство')).toBeTruthy();
    expect(screen.getByText('Вставить')).toBeTruthy();
    expect(screen.getByText('Очистить')).toBeTruthy();
    expect(screen.getByText('Сканер')).toBeTruthy();
  });

  it('shows character count', () => {
    render(
      <MemoryRouter>
        <InputScreen />
      </MemoryRouter>
    );

    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Aqua' } });
    
    expect(screen.getByText('4 символов')).toBeTruthy();
  });

  it('enables analyze button when text is present', () => {
    render(
      <MemoryRouter>
        <InputScreen />
      </MemoryRouter>
    );

    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    const analyzeButton = screen.getByRole('button', { name: 'АНАЛИЗИРОВАТЬ СОСТАВ' });
    
    expect(analyzeButton).toBeDisabled();
    
    fireEvent.change(textarea, { target: { value: 'Some text' } });
    
    expect(analyzeButton).not.toBeDisabled();
  });
});
