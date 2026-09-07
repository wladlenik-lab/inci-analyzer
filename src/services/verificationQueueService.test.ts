/**
 * Тесты verificationQueueService (шаг 12): нормализация, агрегация, eviction.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  reportUnknownIngredients,
  reportThinIngredients,
  readVerificationQueue,
  verificationQueueSize,
  clearVerificationQueue,
} from './verificationQueueService';

beforeEach(() => {
  clearVerificationQueue();
});

describe('verificationQueueService', () => {
  it('агрегирует счётчики и канонизирует имена', () => {
    reportUnknownIngredients(['Xanthophyll', 'xanthophyll']);
    const q = readVerificationQueue();
    expect(Object.keys(q)).toHaveLength(1);
    expect(q['xanthophyll'].count).toBe(2);
    expect(q['xanthophyll'].example).toBe('Xanthophyll');
  });

  it('слияние slash-синонимов в каноническое имя', () => {
    reportUnknownIngredients(['Aqua/Water/Eau']);
    const q = readVerificationQueue();
    expect(q['aqua']).toBeTruthy();
  });

  it('игнорирует короткие/пустые токены', () => {
    reportUnknownIngredients(['', 'ab', '   ']);
    expect(verificationQueueSize()).toBe(0);
  });

  it('eviction держит не более 500 записей', () => {
    const names = Array.from({ length: 520 }, (_, i) => `unknown ingredient ${i}`);
    reportUnknownIngredients(names);
    expect(verificationQueueSize()).toBeLessThanOrEqual(500);
  });

  it('clear очищает очередь', () => {
    reportUnknownIngredients(['Xanthophyll']);
    expect(verificationQueueSize()).toBe(1);
    clearVerificationQueue();
    expect(verificationQueueSize()).toBe(0);
  });

  it('reportThinIngredients использует ту же bounded-очередь курирования (Волна 1)', () => {
    reportThinIngredients(['Some Rare Extract', 'some rare extract']);
    reportUnknownIngredients(['Another Unknown']);
    const q = readVerificationQueue();
    // Тонкие и неизвестные агрегируются вместе, дубликаты канонизируются.
    expect(q['some rare extract'].count).toBe(2);
    expect(q['another unknown']).toBeTruthy();
    expect(verificationQueueSize()).toBe(2);
  });
});
