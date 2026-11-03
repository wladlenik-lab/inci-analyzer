/**
 * matchTokenLabel.test.ts — подписи токенов, которыми Match объясняет карточку.
 *
 * Регрессия, которую эти тесты держат: внутренние id каталога доезжали до
 * пользователя («Активы под цель: no-fragrance», «Под ваши задачи: lines»).
 * Правило — показываем только то, что умеем назвать; неизвестный токен
 * отбрасывается, а не гуманизируется в английское слово посреди русского UI.
 */
import '@testing-library/jest-dom';
import { describe, it, expect } from 'vitest';
import { getTranslator } from '../../i18n';
import {
  matchTokenLabel,
  matchTokenLabels,
  matchedTokenLabel,
  matchedTokenLabels,
} from './matchTokenLabel';

const ru = getTranslator('ru').t;
const en = getTranslator('en').t;
const identity = (inci: string) => inci;

describe('matchTokenLabel', () => {
  it('называет цель подбора по-человечески, а не ключом', () => {
    expect(matchTokenLabel(ru, 'ru', 'lines')).toBe('Первые морщинки');
    expect(matchTokenLabel(en, 'en', 'lines')).toBe('Fine lines');
  });

  it('называет трейт каталога', () => {
    expect(matchTokenLabel(ru, 'ru', 'no-fragrance')).toBe('Без отдушек');
    expect(matchTokenLabel(en, 'en', 'no-fragrance')).toBe('Fragrance-free');
  });

  it('называет дескрипторы соответствия из cf, включая добавленные', () => {
    expect(matchTokenLabel(ru, 'ru', 'dark spots')).toBe('тёмные пятна');
    expect(matchTokenLabel(ru, 'ru', 'damaged barrier')).toBe('повреждённый барьер');
    // Этих подписей раньше не было вовсе — токен протекал в UI сырым.
    // С 15.10.2026 `shine` — ещё и настоящая цель подбора (FACE_GOALS), а
    // словарь целей опрашивается первым, поэтому и подпись — с заглавной, как у
    // цели: «Жирный блеск», а не строчный дескриптор.
    expect(matchTokenLabel(ru, 'ru', 'shine')).toBe('Жирный блеск');
    expect(matchTokenLabel(ru, 'ru', 'post-acne')).toBe('постакне');
    expect(matchTokenLabel(en, 'en', 'shine')).toBe('Shine & sebum control');
  });

  it('неизвестный токен отдаёт null, а не английское слово', () => {
    expect(matchTokenLabel(ru, 'ru', 'zzz-unknown-token')).toBeNull();
    expect(matchTokenLabel(ru, 'ru', '')).toBeNull();
  });

  it('список: без повторов, без мусора, с ограничением длины', () => {
    expect(matchTokenLabels(ru, 'ru', ['lines', 'no-fragrance', 'zzz', 'lines'])).toEqual([
      'Первые морщинки',
      'Без отдушек',
    ]);
    expect(matchTokenLabels(ru, 'ru', ['zzz', 'qqq'])).toEqual([]);
    expect(
      matchTokenLabels(
        ru,
        'ru',
        ['a', 'b', 'c', 'd'].map(() => 'lines'),
        2,
      ),
    ).toHaveLength(1);
  });
});

describe('matchedTokenLabel', () => {
  it('шаг не дублируется в строке активов: его рисует отдельный чип карточки', () => {
    expect(matchedTokenLabel(ru, 'ru', 'hc:hair_mask', identity)).toBeNull();
    expect(matchedTokenLabel(ru, 'ru', 'hc:zzz', identity)).toBeNull();
  });

  it('трейт называется, а INCI уходит в отображаемое имя', () => {
    expect(matchedTokenLabel(ru, 'ru', 'no-alcohol', identity)).toBe('Без спирта');
    expect(matchedTokenLabel(ru, 'ru', 'niacinamide', (i) => `RU:${i}`)).toBe('RU:niacinamide');
  });

  it('смешанный список даёт только понятные подписи', () => {
    expect(matchedTokenLabels(ru, 'ru', ['hc:shampoo', 'no-fragrance', 'aqua'], identity)).toEqual([
      'Без отдушек',
      'aqua',
    ]);
  });
});
