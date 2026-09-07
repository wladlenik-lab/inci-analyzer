/**
 * Тесты байт-сохраняющего codemod (Wave D0).
 * Критично: codemod обязан оставлять нетронутые записи БАЙТ-В-БАЙТ, давать
 * валидный JSON и быть идемпотентным — иначе массовое пополнение overlay сломает данные.
 */
import { describe, it, expect } from 'vitest';
import {
  matchBracket,
  findRecordSpan,
  serializeField,
  applyPackToText,
} from './apply-knowledge-pack';

// Фикстура в стиле реального файла: 2-space ключи, 4-space поля, один inline-объект.
const FIXTURE = `{
  "niacinamide": {
    "descriptionRu": "Витамин B3.",
    "workingConcentrations": { "min": 2, "max": 10, "typical": "2-5%" },
    "comedogenic": 0,
    "pregnancySafe": true
  },
  "glycol distearate": {
    "descriptionRu": "Перламутровый агент.",
    "comedogenic": 0
  }
}
`;

describe('matchBracket', () => {
  it('находит парную скобку с учётом вложенности и строк', () => {
    const s = '{"a": {"b": "}"}, "c": 1}';
    expect(matchBracket(s, 0)).toBe(s.length - 1);
  });
  it('игнорирует скобки внутри строк и экранирование', () => {
    const s = '{"a": "}{"}';
    expect(matchBracket(s, 0)).toBe(s.length - 1);
  });
});

describe('findRecordSpan', () => {
  it('находит запись по ключу', () => {
    const span = findRecordSpan(FIXTURE, 'glycol distearate');
    expect(span).not.toBeNull();
    const body = FIXTURE.slice(span!.openBrace, span!.closeBrace + 1);
    expect(body.startsWith('{')).toBe(true);
    expect(body.includes('Перламутровый')).toBe(true);
  });
  it('возвращает null для несуществующего ключа', () => {
    expect(findRecordSpan(FIXTURE, 'nope')).toBeNull();
  });
});

describe('serializeField', () => {
  it('скаляр — в одну строку с отступом', () => {
    expect(serializeField('source', 'X', 4, true)).toBe('    "source": "X"');
  });
  it('padFirst=false — без ведущего отступа (для замены)', () => {
    expect(serializeField('comedogenic', 3, 4, false)).toBe('"comedogenic": 3');
  });
  it('объект — развёрнуто с отступом продолжения', () => {
    const out = serializeField('workingConcentrations', { min: 1, max: 2, typical: '1-2%' }, 4, true);
    expect(out.split('\n')[0]).toBe('    "workingConcentrations": {');
    expect(out).toContain('      "min": 1,');
    expect(out.trimEnd().endsWith('}')).toBe(true);
  });
});

describe('applyPackToText', () => {
  it('вставляет отсутствующие scalar-поля, сохраняя валидный JSON', () => {
    const { text } = applyPackToText(FIXTURE, {
      'glycol distearate': { source: 'INCI curation', evidenceGrade: 'B', lastReviewed: '2026-09' },
    });
    const parsed = JSON.parse(text);
    expect(parsed['glycol distearate'].source).toBe('INCI curation');
    expect(parsed['glycol distearate'].evidenceGrade).toBe('B');
    expect(parsed['glycol distearate'].lastReviewed).toBe('2026-09');
    // существующие поля не потеряны
    expect(parsed['glycol distearate'].comedogenic).toBe(0);
  });

  it('нетронутая запись остаётся БАЙТ-В-БАЙТ', () => {
    const { text } = applyPackToText(FIXTURE, {
      'glycol distearate': { source: 'X' },
    });
    const beforeSpan = findRecordSpan(FIXTURE, 'niacinamide')!;
    const afterSpan = findRecordSpan(text, 'niacinamide')!;
    const beforeBody = FIXTURE.slice(beforeSpan.lineStart, beforeSpan.closeBrace + 1);
    const afterBody = text.slice(afterSpan.lineStart, afterSpan.closeBrace + 1);
    expect(afterBody).toBe(beforeBody);
  });

  it('заменяет существующее поле (без дублирования отступа)', () => {
    const { text } = applyPackToText(FIXTURE, { niacinamide: { comedogenic: 4 } });
    const parsed = JSON.parse(text);
    expect(parsed.niacinamide.comedogenic).toBe(4);
    expect(text).not.toContain('        "comedogenic"'); // нет лишнего отступа
    // inline-объект и прочие поля сохранены
    expect(parsed.niacinamide.workingConcentrations.typical).toBe('2-5%');
    expect(parsed.niacinamide.pregnancySafe).toBe(true);
  });

  it('вставляет массив (bestFor) развёрнуто и валидно', () => {
    const { text } = applyPackToText(FIXTURE, {
      niacinamide: { bestFor: ['acne-prone', 'aging'] },
    });
    const parsed = JSON.parse(text);
    expect(parsed.niacinamide.bestFor).toEqual(['acne-prone', 'aging']);
  });

  it('вставляет объект (workingConcentrations) в запись без него', () => {
    const { text } = applyPackToText(FIXTURE, {
      'glycol distearate': { workingConcentrations: { min: 0.5, max: 2, typical: '1-2%' } },
    });
    const parsed = JSON.parse(text);
    expect(parsed['glycol distearate'].workingConcentrations.min).toBe(0.5);
  });

  it('идемпотентен: повторное применение не меняет текст', () => {
    const pack = { 'glycol distearate': { source: 'S', evidenceGrade: 'B', lastReviewed: '2026-09' } };
    const once = applyPackToText(FIXTURE, pack).text;
    const twice = applyPackToText(once, pack).text;
    expect(twice).toBe(once);
    expect(JSON.parse(twice)['glycol distearate'].source).toBe('S');
  });

  it('отсутствующий ключ попадает в missingKeys, текст не меняется', () => {
    const { text, missingKeys } = applyPackToText(FIXTURE, { 'not-here': { source: 'X' } });
    expect(missingKeys).toContain('not-here');
    expect(text).toBe(FIXTURE);
  });

  it('число записей сохраняется (нет слияний/потерь)', () => {
    const { text } = applyPackToText(FIXTURE, {
      niacinamide: { source: 'A' },
      'glycol distearate': { source: 'B' },
    });
    expect(Object.keys(JSON.parse(text)).length).toBe(Object.keys(JSON.parse(FIXTURE)).length);
  });
});
