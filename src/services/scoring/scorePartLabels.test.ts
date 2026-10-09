/**
 * Подписи разбора балла: каждый ключ обязан иметь перевод на оба языка и не
 * должен быть внутренним жаргоном.
 *
 * `allScorePartLabelKeys()` экспортируется в scoreParts.ts с комментарием «для
 * теста полноты переводов», но самого теста не было (проверено 09.10.2026):
 * reconciliation держит арифметику, а не подписи. Значит шаг скорера,
 * добавленный без перевода, напечатал бы в UI сырой ключ — `t()` при промахе
 * возвращает сам ключ.
 *
 * Вторая половина — не цензура, а факт: в UI нет причин показывать «бонусы» и
 * «компрессию», это словарь движка. Замер текстов 08.10.2026: человек читал
 * «Сжатие накопленных бонусов» там, где происходит обрезка суммы плюсов сверх
 * порога (BONUS_COMPRESSION_THRESHOLD в universalScore.ts).
 */
import { describe, expect, it } from 'vitest';
import { allScorePartLabelKeys } from './scoreParts';
import { translations } from '../../i18n';

const ru = (translations as Record<string, any>).ru;
const en = (translations as Record<string, any>).en;

function dig(obj: Record<string, unknown>, dotted: string): unknown {
  return dotted.split('.').reduce<unknown>((acc, k) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[k];
    return undefined;
  }, obj);
}

describe('подписи разбора балла', () => {
  it('каждая подпись есть в ru и в en и она непустая', () => {
    const keys = allScorePartLabelKeys();
    expect(keys.length, 'список подписей пуст — API потерял связи').toBeGreaterThan(10);
    const missing: string[] = [];
    for (const key of keys) {
      for (const [lang, dict] of [
        ['ru', ru],
        ['en', en],
      ] as const) {
        const value = dig(dict, key);
        if (typeof value !== 'string' || !value.trim()) missing.push(`${key} (${lang})`);
      }
    }
    expect(missing, 'нет перевода — в UI протекут сырые ключи').toEqual([]);
  });

  it('ни одна подпись не совпадает со своим ключом', () => {
    for (const key of allScorePartLabelKeys()) {
      expect(dig(ru, key), `ru: ${key}`).not.toBe(key);
      expect(dig(en, key), `en: ${key}`).not.toBe(key);
    }
  });

  it('в подписях нет внутреннего словаря скорера', () => {
    // Слова, которые описывают реализацию, а не средство. Проверка по всему
    // разделу scorePart, а не по трём исправленным строкам: иначе следующий
    // добавленный шаг вернёт жаргон обратно.
    // «Потолок» сюда не входит: это обычное русское слово для читателя,
    // жаргон — «бонус», «компрессия», «накопленный», то есть словарь движка.
    const INTERNAL = /бонус|компресси|накоплен|скоринг|фолбэк|кэп/i;
    const section = (ru as Record<string, unknown>).scorePart as Record<string, string>;
    const offenders = Object.entries(section)
      .filter(([, v]) => typeof v === 'string' && INTERNAL.test(v))
      .map(([k, v]) => `${k}: ${v}`);
    expect(offenders).toEqual([]);
  });

  it('переименованные подписи называют процесс своими словами', () => {
    const section = (ru as Record<string, unknown>).scorePart as Record<string, string>;
    // «Потолок суммы плюсов» — потому что скорер действительно обрезает сумму
    // бонусов выше порога; формулировка обязана совпадать с механизмом.
    expect(section.bonusCompression).toBe('Потолок суммы плюсов');
    expect(section.ceiling).toContain('максимум');
    expect(section.support).not.toMatch(/эмолент/i);
  });
});
