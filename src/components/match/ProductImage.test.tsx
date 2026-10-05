/**
 * ProductImage — два разных состояния, которые нельзя путать.
 *
 * «Фото нет в каталоге» (40 из 71 seed-карточек) и «фото не загрузилось»
 * раньше рисовались одинаковым глифом ImageOff — то есть приложение врало
 * пользователю о поломке там, где данных просто нет.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
// setupFiles в vitest нет, поэтому матчеры jest-dom подключаются в каждом файле.
import '@testing-library/jest-dom';
import { ProductImage } from './ProductImage';
import { brandInitials } from './brandInitials';

describe('brandInitials', () => {
  it('берёт первые буквы двух слов', () => {
    expect(brandInitials('Round Lab')).toBe('RL');
    expect(brandInitials('Skin & Moon')).toBe('SM');
    expect(brandInitials('Anua: Heartleaf')).toBe('AH');
  });

  it('для одного слова берёт две буквы', () => {
    expect(brandInitials('COSRX')).toBe('CO');
    expect(brandInitials('Сыворотка')).toBe('СЫ');
  });

  it('детерминирован и не падает на пустом вводе', () => {
    expect(brandInitials('Etude House')).toBe(brandInitials('Etude House'));
    expect(brandInitials('   ')).toBe('?');
    expect(brandInitials('’')).toBe('?');
  });
});

describe('ProductImage', () => {
  it('без фото показывает монограмму бренда, а не «битое изображение»', () => {
    render(<ProductImage src="" alt="SoonJung pH 6.5 Whip Cleanser" brand="Etude House" />);

    const tile = screen.getByTestId('product-image-missing');
    expect(tile).toHaveTextContent('EH');
    // Доступное имя остаётся прежним: скринридер читает название товара.
    expect(tile).toHaveAttribute('aria-label', 'SoonJung pH 6.5 Whip Cleanser');
    expect(document.querySelector('img')).toBeNull();
    expect(screen.queryByTestId('product-image-failed')).toBeNull();
  });

  it('без бренда инициалы берутся из названия', () => {
    render(<ProductImage src="" alt="Mizon Snail Cream" />);
    expect(screen.getByTestId('product-image-missing')).toHaveTextContent('MS');
  });

  it('при сбое загрузки честно говорит об ошибке загрузки', () => {
    render(
      <ProductImage src="https://images.example/a.jpg" alt="Round Lab Dokdo" brand="Round Lab" />,
    );

    const img = document.querySelector('img');
    expect(img).not.toBeNull();
    expect(screen.queryByTestId('product-image-missing')).toBeNull();

    fireEvent.error(img as HTMLImageElement);
    expect(screen.getByTestId('product-image-failed')).toBeInTheDocument();
    expect(screen.queryByTestId('product-image-missing')).toBeNull();
  });
});
