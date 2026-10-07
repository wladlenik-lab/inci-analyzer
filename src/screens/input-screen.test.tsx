/**
 * InputScreen Tests - Simplified Version
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { InputScreen } from './InputScreen';
import '@testing-library/jest-dom';

// Mock dependencies
const mocks = vi.hoisted(() => ({
  selectSubcategory: vi.fn(),
  addToast: vi.fn(),
  autoDetectProductType: vi.fn(() => 'spf'),
}));

vi.mock('../store', () => ({
  useAppStore: () => ({
    selectedSubcategory: { id: 'cleanser', title: 'Очищающее средство' },
    setCurrentAnalysis: vi.fn(),
    selectSubcategory: mocks.selectSubcategory,
    profile: { language: 'ru' },
    addToast: mocks.addToast,
  }),
}));

vi.mock('../services', () => ({
  analyzeTextThroughAPI: vi.fn(),
  analyzeProductLocally: vi.fn(),
  autoDetectProductType: mocks.autoDetectProductType,
}));

vi.mock('../utils/inciParser', () => ({
  extractInciList: vi.fn(),
  MAX_INCI_LENGTH: 10_000,
}));

vi.mock('../hooks', () => ({
  useIOSKeyboard: () => ({
    isIOS: false,
    isKeyboardVisible: false,
    scrollIntoView: vi.fn(),
  }),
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
      </MemoryRouter>,
    );

    expect(screen.getByText('Очищающее средство')).toBeTruthy();
    expect(screen.getByText('Вставить')).toBeTruthy();
    expect(screen.getByText('Очистить')).toBeTruthy();
  });

  it('shows character count', () => {
    render(
      <MemoryRouter>
        <InputScreen />
      </MemoryRouter>,
    );

    const textarea = screen.getByPlaceholderText(
      'Aqua, Glycerin, Niacinamide, Panthenol, Hyaluronic Acid...',
    ) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Aqua' } });

    expect(screen.getByText('4 символов')).toBeTruthy();
  });

  it('enables analyze button when text is present', () => {
    render(
      <MemoryRouter>
        <InputScreen />
      </MemoryRouter>,
    );

    const textarea = screen.getByPlaceholderText(
      'Aqua, Glycerin, Niacinamide, Panthenol, Hyaluronic Acid...',
    ) as HTMLTextAreaElement;
    const analyzeButton = screen.getByRole('button', { name: 'АНАЛИЗИРОВАТЬ СОСТАВ' });

    expect(analyzeButton).toBeDisabled();

    fireEvent.change(textarea, { target: { value: 'Some text' } });

    expect(analyzeButton).not.toBeDisabled();
  });

  /**
   * Тип выбирают до вставки состава, и по названию санскрина легко промахнуться
   * (фидбек 05.10.2026: SPF разобрали как сыворотку). Экран показывает, что
   * видно по самому списку INCI, и даёт исправить это в один тап.
   */
  describe('подсказка типа по составу', () => {
    const SPF_INCI =
      'Water, Dibutyl Adipate, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Ethylhexyl Triazone, Niacinamide';

    const typeArea = () =>
      screen.getByPlaceholderText(
        'Aqua, Glycerin, Niacinamide, Panthenol, Hyaluronic Acid...',
      ) as HTMLTextAreaElement;

    it('появляется, когда состав читается другим типом', () => {
      render(
        <MemoryRouter>
          <InputScreen />
        </MemoryRouter>,
      );
      fireEvent.change(typeArea(), { target: { value: SPF_INCI } });

      expect(screen.getByTestId('input-type-suggestion')).toBeTruthy();
    });

    it('её нет, когда тип уже совпадает с составом', () => {
      mocks.autoDetectProductType.mockReturnValueOnce('cleanser');
      render(
        <MemoryRouter>
          <InputScreen />
        </MemoryRouter>,
      );
      fireEvent.change(typeArea(), {
        target: { value: 'Aqua, Coco-Glucoside, Glycerin, Panthenol' },
      });

      expect(screen.queryByTestId('input-type-suggestion')).toBeNull();
    });

    it('переключение типа переносит вставленный состав, а не очищает поле', () => {
      render(
        <MemoryRouter>
          <InputScreen />
        </MemoryRouter>,
      );
      fireEvent.change(typeArea(), { target: { value: SPF_INCI } });
      fireEvent.click(screen.getByTestId('input-type-apply'));

      expect(mocks.selectSubcategory).toHaveBeenCalledWith(expect.objectContaining({ id: 'spf' }));
      // Черновик хранится под id типа: без переноса эффекта-загрузчик обнулил
      // бы textarea, и человек потерял бы состав ровно в момент исправления.
      expect(localStorageMock.setItem).toHaveBeenCalledWith('inci-input-draft:spf', SPF_INCI);
    });
  });
});
