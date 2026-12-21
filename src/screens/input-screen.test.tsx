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
  navigate: vi.fn(),
  // Тип средства меняют отдельные тесты: с типом кнопка анализирует, без типа
  // — обязана вести на выбор типа, а не молчать.
  state: { selectedSubcategory: { id: 'cleanser', title: 'Очищающее средство' } as unknown },
}));

vi.mock('react-router', async (orig) => {
  const actual: any = await orig();
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('../store', () => ({
  useAppStore: () => ({
    selectedSubcategory: mocks.state.selectedSubcategory,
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
    mocks.state.selectedSubcategory = { id: 'cleanser', title: 'Очищающее средство' };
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

  /**
   * Живая проверка 19.10.2026: при прямой ссылке на /input (или после F5, тип
   * не персистится) кнопка «АНАЛИЗИРОВАТЬ СОСТАВ» выглядела активной, но клик
   * молча ничего не делал — `handleAnalyze` выходил по `!selectedSubcategory`,
   * а заголовок экрана был пустым. Экран обязан сказать, чего не хватает, и
   * отвести человека туда, где это выбирается.
   */
  describe('без выбранного типа средства', () => {
    const area = () =>
      screen.getByPlaceholderText(
        'Aqua, Glycerin, Niacinamide, Panthenol, Hyaluronic Acid...',
      ) as HTMLTextAreaElement;

    it('заголовок говорит, что тип не выбран', () => {
      mocks.state.selectedSubcategory = null;
      render(
        <MemoryRouter>
          <InputScreen />
        </MemoryRouter>,
      );

      expect(screen.getByText('Выберите тип средства')).toBeTruthy();
    });

    it('кнопка ведёт на выбор типа, а не молчит', () => {
      mocks.state.selectedSubcategory = null;
      render(
        <MemoryRouter>
          <InputScreen />
        </MemoryRouter>,
      );
      fireEvent.change(area(), { target: { value: 'Aqua, Glycerin, Niacinamide' } });

      const button = screen.getByTestId('input-analyze');
      expect(button.textContent).toContain('СНАЧАЛА ВЫБЕРИТЕ ТИП СРЕДСТВА');
      expect(button).not.toBeDisabled();
      fireEvent.click(button);

      expect(mocks.navigate).toHaveBeenCalledWith('/subcategory');
    });

    it('FE-04: без текста кнопка выбора типа АКТИВНА — пустое поле не блокирует шаг', () => {
      // Прежний баг: disabled={!text.trim()} глушил кнопку «Сначала выберите
      // тип средства», и человек с пустым полем не мог даже дойти до выбора.
      mocks.state.selectedSubcategory = null;
      render(
        <MemoryRouter>
          <InputScreen />
        </MemoryRouter>,
      );

      const button = screen.getByTestId('input-analyze');
      expect(button).not.toBeDisabled();
      fireEvent.click(button);
      expect(mocks.navigate).toHaveBeenCalledWith('/subcategory');
    });
  });
});
