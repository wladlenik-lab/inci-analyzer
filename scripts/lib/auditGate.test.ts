/**
 * auditGate.test.ts — гейт обязан уметь падать.
 *
 * Аудит-скрипты годами завершались нулём независимо от находок, поэтому их
 * можно было вставить в CI и получить иллюзию защиты. Этот тест фиксирует обе
 * ветки решения: провал на нарушении инварианта и проход на наблюдениях.
 */
import { describe, expect, it } from 'vitest';
import { auditGate, formatGateSummary, parseIssue } from './auditGate';

describe('parseIssue', () => {
  it('разбирает три разделителя, которые реально встречаются в отчётах', () => {
    expect(parseIssue('MANIFEST_DRIFT: не показано=[x]')).toEqual({
      code: 'MANIFEST_DRIFT',
      detail: 'не показано=[x]',
    });
    expect(parseIssue('COMEDO_ON_HAIR=1.7')).toEqual({ code: 'COMEDO_ON_HAIR', detail: '1.7' });
    expect(parseIssue('PARTS_SUM sum=7 shown=8')).toEqual({
      code: 'PARTS_SUM',
      detail: 'sum=7 shown=8',
    });
  });

  it('строку без кода не теряет, а помечает UNPARSED', () => {
    expect(parseIssue('что-то пошло не так')).toEqual({
      code: 'UNPARSED',
      detail: 'что-то пошло не так',
    });
  });
});

describe('auditGate', () => {
  it('чистый прогон — exit 0', () => {
    const result = auditGate([]);
    expect(result.exitCode).toBe(0);
    expect(result.failing).toEqual([]);
    expect(result.counts).toEqual([]);
  });

  it('нарушение инварианта — exit 1 и находка в списке провалов', () => {
    const result = auditGate(['PARTS_SUM sum=7 shown=8', 'CRASH: TypeError']);
    expect(result.exitCode).toBe(1);
    expect(result.failing.map((f) => f.code)).toEqual(['PARTS_SUM', 'CRASH']);
  });

  it('наблюдения считаются, но гейт не роняют', () => {
    const result = auditGate(['COMEDO_ON_HAIR=1.7', 'PROFILE_VS_SCORE bars=1.8 final=7'], {
      observations: ['COMEDO_ON_HAIR', 'PROFILE_VS_SCORE'],
    });
    expect(result.exitCode).toBe(0);
    expect(result.failing).toEqual([]);
    expect(result.counts).toEqual([
      ['COMEDO_ON_HAIR', 1],
      ['PROFILE_VS_SCORE', 1],
    ]);
  });

  it('наблюдение не маскирует настоящий провал рядом с ним', () => {
    const result = auditGate(['COMEDO_ON_HAIR=1.7', 'UNFILLABLE pads/pad-sooth'], {
      observations: ['COMEDO_ON_HAIR'],
    });
    expect(result.exitCode).toBe(1);
    expect(result.failing.map((f) => f.code)).toEqual(['UNFILLABLE']);
  });

  it('сводка показывает и коды, и вердикт', () => {
    const lines = formatGateSummary(
      'demo',
      auditGate(['SAME_ANSWER cream: a = b', 'PARTS_SUM sum=1 shown=2'], {
        observations: ['SAME_ANSWER'],
      }),
    );
    expect(lines.join('\n')).toContain('AUDIT_GATE demo: FAIL (1)');
    expect(lines.join('\n')).toContain('COUNT SAME_ANSWER = 1');
    expect(lines.join('\n')).toContain('FAIL PARTS_SUM :: sum=1 shown=2');
  });
});
