/**
 * Тест плотности чтения: боковая кнопка появляется ТОЛЬКО когда на экране есть
 * что сворачивать, и одним тапом сворачивает все длинные абзацы разом.
 *
 * Проверено тестом, а не глазами: в браузере на реальном разборе кнопка не
 * появилась (замер 08.10.2026: 0 кнопок на всех экранах), и без этого теста
 * можно было бы закоммитить невидимую фичу как готовую.
 */
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CollapsibleProse } from './CollapsibleProse';
import { ReadingDensityProvider } from './ReadingDensity';

const LONG =
  'Это рабочий инструмент: девять активов в рабочих дозах, и база им не мешает. ' +
  'Для цели «восстановление барьера» это один из лучших раскладов в категории, ' +
  'поскольку универсальная категория оценивается без категорийных допущений.';
const SHORT = 'Короткая строка, которую сворачивать нечего.';

describe('плотность чтения', () => {
  it('без длинных абзацев боковой кнопки нет', () => {
    render(
      <ReadingDensityProvider>
        <CollapsibleProse text={SHORT} testid="p-short" />
      </ReadingDensityProvider>,
    );
    expect(screen.queryByTestId('reading-collapse')).toBeNull();
    // Короткий текст рендерится как есть — без обещания «свернуть».
    expect(screen.queryByText('Свернуть')).toBeNull();
  });

  it('один длинный абзац даёт и локальную кнопку, и боковую', () => {
    render(
      <ReadingDensityProvider>
        <CollapsibleProse text={LONG} testid="p-long" />
      </ReadingDensityProvider>,
    );
    expect(screen.getByTestId('reading-collapse')).toBeInTheDocument();
    expect(screen.getByTestId('p-long')).toHaveTextContent(/рабочих дозах/);
  });

  it('боковая кнопка сворачивает ВСЕ абзацы экрана одним тапом', () => {
    render(
      <ReadingDensityProvider>
        <CollapsibleProse text={LONG} testid="a" />
        <CollapsibleProse text={LONG} testid="b" />
      </ReadingDensityProvider>,
    );
    const toggle = screen.getByTestId('reading-collapse');
    expect(screen.getByTestId('a')).not.toHaveClass(/line-clamp-4/);

    fireEvent.click(toggle);

    // Оба блока зажаты одновременно — в этом весь смысл боковой кнопки.
    expect(screen.getByTestId('a')).toHaveClass(/line-clamp-4/);
    expect(screen.getByTestId('b')).toHaveClass(/line-clamp-4/);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    // Второй тап возвращает всё обратно.
    fireEvent.click(toggle);
    expect(screen.getByTestId('a')).not.toHaveClass(/line-clamp-4/);
    expect(screen.getByTestId('b')).not.toHaveClass(/line-clamp-4/);
  });

  it('локальное решение человека важнее общей плотности', () => {
    render(
      <ReadingDensityProvider>
        <CollapsibleProse text={LONG} testid="a" />
        <CollapsibleProse text={LONG} testid="b" />
      </ReadingDensityProvider>,
    );
    // Человек свернул один абзац сам…
    fireEvent.click(screen.getByTestId('a-toggle'));
    expect(screen.getByTestId('a')).toHaveClass(/line-clamp-4/);
    expect(screen.getByTestId('b')).not.toHaveClass(/line-clamp-4/);

    // …а потом нажал «свернуть всё»: второй блок закрылся следом, а первый
    // остался таким, каким его сделал сам человек.
    fireEvent.click(screen.getByTestId('reading-collapse'));
    expect(screen.getByTestId('b')).toHaveClass(/line-clamp-4/);
    expect(screen.getByTestId('a')).toHaveClass(/line-clamp-4/);

    // Общий разворот не отменяет локального выбора: человек сворачивал этот
    // абзац осознанно, и «развернуть всё» не имеет права решать за него.
    fireEvent.click(screen.getByTestId('reading-collapse'));
    expect(screen.getByTestId('a')).toHaveClass(/line-clamp-4/);
    expect(screen.getByTestId('b')).not.toHaveClass(/line-clamp-4/);

    // Локальное решение снимается только своей же кнопкой под абзацем.
    fireEvent.click(screen.getByTestId('a-toggle'));
    expect(screen.getByTestId('a')).not.toHaveClass(/line-clamp-4/);
  });

  it('кнопка достаточно крупная для пальца', () => {
    render(
      <ReadingDensityProvider>
        <CollapsibleProse text={LONG} />
      </ReadingDensityProvider>,
    );
    // 44px = min-h-11 по шкале Tailwind (в репо конвенция — токен, а не
    // произвольное min-h-[44px]). Проверяем класс, а не вычисленную высоту:
    // jsdom стили не считает, поэтому getBoundingClientRect тут всегда 0.
    expect(screen.getByTestId('reading-collapse').className).toMatch(/min-h-11/);
  });
});
