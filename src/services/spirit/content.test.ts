import { describe, expect, it } from 'vitest';
import {
  howToGuide,
  routineGuide,
  detectRoutineGoal,
  detectTopic,
  seasonalAdvice,
  generalSkincare,
  generalRoutineGuide,
  helpText,
  greetingText,
} from './content';

describe('spirit content — howto guides', () => {
  const allGuideIds = [
    'retinol',
    'aha_bha',
    'vitamin_c',
    'niacinamide',
    'hyaluronic_acid',
    'salicylic_acid',
    'azelaic_acid',
    'centella',
    'peptides',
    'ceramides',
    'spf_filters',
    'bakuchiol',
    'zinc',
    'panthenol',
    'squalane',
  ];

  it.each(allGuideIds)('has RU guide for %s', (id) => {
    const guide = howToGuide('ru', id);
    expect(guide).not.toBeNull();
    expect(guide!.length).toBeGreaterThan(50);
    // Should contain mechanism and concentration info
    expect(guide!).toMatch(/\*\*/); // markdown bold
  });

  it.each(allGuideIds)('has EN guide for %s', (id) => {
    const guide = howToGuide('en', id);
    expect(guide).not.toBeNull();
    expect(guide!.length).toBeGreaterThan(50);
    expect(guide!).toMatch(/\*\*/);
  });

  it('returns null for unknown guide id', () => {
    expect(howToGuide('ru', 'unknown_ingredient')).toBeNull();
    expect(howToGuide('en', 'unknown_ingredient')).toBeNull();
  });

  it('RU and EN guides have comparable length', () => {
    for (const id of allGuideIds) {
      const ru = howToGuide('ru', id)!;
      const en = howToGuide('en', id)!;
      // EN and RU should be within 2x of each other (not missing content)
      expect(ru.length).toBeGreaterThan(en.length * 0.4);
      expect(en.length).toBeGreaterThan(ru.length * 0.4);
    }
  });
});

describe('spirit content — routine guide', () => {
  it('detects brightening goal', () => {
    expect(detectRoutineGoal('рутина для осветления')).toBe('brightening');
    expect(detectRoutineGoal('brightening routine')).toBe('brightening');
    expect(detectRoutineGoal('routine for dark spots')).toBe('brightening');
    expect(detectRoutineGoal('ровный тон кожи')).toBe('brightening');
  });

  it('has brightening routine in both languages', () => {
    const ru = routineGuide('ru', 'brightening');
    const en = routineGuide('en', 'brightening');
    expect(ru.length).toBeGreaterThan(100);
    expect(en.length).toBeGreaterThan(100);
    expect(ru).toContain('SPF');
    expect(en).toContain('SPF');
    expect(en.toLowerCase()).toContain('vitamin c');
  });

  it('all routine goals produce content in both languages', () => {
    const goals = [
      'hydration',
      'anti_age',
      'sensitive_acne',
      'acne',
      'brightening',
      'generic',
    ] as const;
    for (const goal of goals) {
      const ru = routineGuide('ru', goal);
      const en = routineGuide('en', goal);
      expect(ru.length).toBeGreaterThan(30);
      expect(en.length).toBeGreaterThan(30);
    }
  });
});

describe('spirit content — seasonal advice', () => {
  it('produces monthly rotation suggestions for all seasons (RU)', () => {
    const months = [1, 4, 7, 10]; // winter, spring, summer, autumn
    for (const month of months) {
      const advice = seasonalAdvice('ru', month);
      expect(advice.length).toBeGreaterThan(100);
      expect(advice).toMatch(/ротация|Ротация/i);
    }
  });

  it('produces monthly rotation suggestions for all seasons (EN)', () => {
    const months = [1, 4, 7, 10];
    for (const month of months) {
      const advice = seasonalAdvice('en', month);
      expect(advice.length).toBeGreaterThan(100);
      expect(advice).toMatch(/rotation|Rotation/i);
    }
  });
});

describe('spirit content — topic detection & content', () => {
  it('detects all major topics', () => {
    expect(detectTopic('акне', [])).toBe('acne');
    expect(detectTopic('pigmentation', [])).toBe('hyperpigmentation');
    expect(detectTopic('anti aging', [])).toBe('aging');
    expect(detectTopic('чувствительная кожа', [])).toBe('sensitive');
    expect(detectTopic('spf', [])).toBe('spf');
    expect(detectTopic('беременность', [])).toBe('pregnancy');
    expect(detectTopic('жирная кожа', [])).toBe('oily');
    expect(detectTopic('увлажнение', [])).toBe('moisturization');
  });

  it('topic content includes product picks for key topics', () => {
    const topicsWithPicks = [
      'acne',
      'oily',
      'sensitive',
      'moisturization',
      'hyperpigmentation',
      'aging',
    ];
    for (const topic of topicsWithPicks) {
      const ru = generalSkincare('ru', topic === 'acne' ? 'акне' : topic, [topic], null);
      const en = generalSkincare('en', topic, [topic], null);
      // Should contain "Подбор продуктов" (RU) or "Product picks" (EN)
      expect(ru).toMatch(/подбор продуктов/i);
      expect(en).toMatch(/product picks/i);
    }
  });
});

describe('spirit content — general helpers', () => {
  it('generalRoutineGuide produces content in both languages', () => {
    expect(generalRoutineGuide('ru').length).toBeGreaterThan(50);
    expect(generalRoutineGuide('en').length).toBeGreaterThan(50);
  });

  it('helpText produces content in both languages', () => {
    expect(helpText('ru').length).toBeGreaterThan(100);
    expect(helpText('en').length).toBeGreaterThan(100);
  });

  it('greetingText produces content in both languages', () => {
    expect(greetingText('ru').length).toBeGreaterThan(20);
    expect(greetingText('en').length).toBeGreaterThan(20);
  });
});
