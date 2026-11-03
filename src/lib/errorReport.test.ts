import { describe, it, expect } from 'vitest';
import { ERROR_FIELD_LIMITS, buildErrorLogRow, clampField } from './errorReport';

/**
 * Границы строки журнала ошибок. Пробег 15.10.2026 показал, что база принимала
 * анонимную строку по 50 000 символов в каждое поле; после миграции 016 такие
 * строки отклоняет CHECK, поэтому клиент обязан усекать сам — иначе настоящие
 * падения перестанут записываться.
 */
describe('clampField', () => {
  it('не трогает короткие значения', () => {
    expect(clampField('message', 'Cannot read properties of undefined')).toBe(
      'Cannot read properties of undefined',
    );
    expect(clampField('stack', null)).toBe('');
    expect(clampField('stack', undefined)).toBe('');
  });

  it('усекает длинное значение ровно в лимит и помечает обрезку', () => {
    const out = clampField('stack', 'x'.repeat(20000));
    expect(out.length).toBe(ERROR_FIELD_LIMITS.stack);
    expect(out.endsWith('[clipped]')).toBe(true);
  });

  it('срезает пробелы по краям', () => {
    expect(clampField('message', '   boom   ')).toBe('boom');
  });

  it('каждое поле знает свой предел (числа совпадают с миграцией 016)', () => {
    expect(ERROR_FIELD_LIMITS).toEqual({
      message: 2000,
      stack: 4000,
      component_stack: 2000,
      url: 500,
      user_agent: 300,
    });
    for (const [field, limit] of Object.entries(ERROR_FIELD_LIMITS)) {
      const key = field as keyof typeof ERROR_FIELD_LIMITS;
      expect(clampField(key, 'y'.repeat(limit * 3)).length).toBeLessThanOrEqual(limit);
    }
  });
});

describe('buildErrorLogRow', () => {
  it('собирает строку со всеми полями error_logs', () => {
    const row = buildErrorLogRow({
      message: 'boom',
      stack: 'at App',
      componentStack: 'in ErrorBoundary',
      url: 'https://app/result',
      userAgent: 'Mozilla/5.0',
    });
    expect(row).toEqual({
      message: 'boom',
      stack: 'at App',
      component_stack: 'in ErrorBoundary',
      url: 'https://app/result',
      user_agent: 'Mozilla/5.0',
    });
  });

  it('пустое message — не запись (база её тоже отвергает)', () => {
    expect(buildErrorLogRow({ message: '   ' })).toBeNull();
    expect(buildErrorLogRow({ message: '' })).toBeNull();
  });
});
