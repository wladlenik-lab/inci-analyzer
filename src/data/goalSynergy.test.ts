import { describe, it, expect } from 'vitest';
import { translations } from '../i18n';
import {
  ALL_GOALS,
  GOAL_INFO,
  SYNERGY_MATRIX,
  RECOMMENDED_COMBOS,
  MAX_GOALS_PER_CARD,
  EXFOLIANT_DRIVEN_GOALS,
  I18N_PREFIX,
  getPairKey,
  getGoalCompatibility,
  validateGoalCombo,
  getGoalSlots,
  getAllGoalComboI18nKeys,
} from './goalSynergy';
import { GOAL_PLANS } from './wizardData';
import type { CosmeticGoal } from '../types';

/** Резолв ключа вида 'a.b.c' по словарю переводов */
function resolve(dict: Record<string, unknown>, key: string): unknown {
  let value: unknown = dict;
  for (const part of key.split('.')) {
    if (value === undefined || value === null || typeof value !== 'object') {
      return undefined;
    }
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return collectKeys(v as Record<string, unknown>, path);
    }
    return [path];
  });
}

describe('GOAL_INFO', () => {
  it('покрывает все 9 целей', () => {
    expect(ALL_GOALS).toHaveLength(9);
    for (const goal of ALL_GOALS) {
      expect(GOAL_INFO[goal]).toBeDefined();
      expect(GOAL_INFO[goal].descriptionKey).toContain('goalCombos.goals.');
      expect(GOAL_INFO[goal].benefitsKey).toContain('goalCombos.goals.');
    }
  });

  /**
   * Системная защита от сырых ключей в UI. Часть подписей собирается динамически
   * (`t(\`cosmeticBag.goalCombos.goals.${goal}.title\`)`), и i18n-key-coverage
   * такого не видит — а `t()` на отсутствующий ключ возвращает сам ключ, так что
   * «cosmeticBag.goalCombos.goals.hydration.title» доезжает до экрана. Прежний
   * тест проверял существование description/benefits, но не title — ровно в эту
   * дыру кнопка целей рутины и провалилась. Проверяем все три поля для каждой
   * цели и в ru, и в en.
   */
  it('у каждой цели есть title/description/benefits в ru и en', () => {
    for (const goal of ALL_GOALS) {
      for (const field of ['title', 'description', 'benefits'] as const) {
        const key = `cosmeticBag.goalCombos.goals.${goal}.${field}`;
        for (const lang of ['ru', 'en'] as const) {
          const value = resolve(translations[lang] as Record<string, unknown>, key);
          expect(typeof value === 'string' && value.trim().length > 0, `${lang}: ${key}`).toBe(
            true,
          );
        }
      }
    }
  });

  it('активы переиспользуют словарь GOAL_PLANS', () => {
    for (const goal of ALL_GOALS) {
      const expected = new Set<string>();
      [...GOAL_PLANS[goal].am, ...GOAL_PLANS[goal].pm].forEach((s) =>
        s.actives?.forEach((a) => expected.add(a)),
      );
      expect(new Set(GOAL_INFO[goal].actives)).toEqual(expected);
    }
  });
});

describe('SYNERGY_MATRIX', () => {
  it('ключи пар канонические (по алфавиту)', () => {
    for (const key of Object.keys(SYNERGY_MATRIX)) {
      const [a, b] = key.split('+') as [CosmeticGoal, CosmeticGoal];
      expect(getPairKey(a, b)).toBe(key);
      expect(a < b).toBe(true);
    }
  });

  it('примеры экспертных оценок', () => {
    expect(getGoalCompatibility('antiaging', 'barrier_repair').level).toBe('synergy');
    expect(getGoalCompatibility('hydration', 'soothing').level).toBe('synergy');
    expect(getGoalCompatibility('even_tone', 'antiaging').level).toBe('synergy');
    expect(getGoalCompatibility('acne', 'barrier_repair').level).toBe('caution');
    expect(getGoalCompatibility('acne', 'pore_minimizing').level).toBe('synergy');
    expect(getGoalCompatibility('brightening', 'acne').level).toBe('neutral');
  });

  it('симметричность: порядок целей не влияет', () => {
    expect(getGoalCompatibility('acne', 'hydration')).toEqual(
      getGoalCompatibility('hydration', 'acne'),
    );
  });

  it('неописанные пары — neutral', () => {
    expect(getGoalCompatibility('acne', 'firming').level).toBe('neutral');
  });
});

describe('validateGoalCombo', () => {
  it('synergy-комбо разрешено', () => {
    const res = validateGoalCombo(['antiaging', 'barrier_repair']);
    expect(res.valid).toBe(true);
    expect(res.level).toBe('synergy');
    expect(res.reasonKey).toContain('goalCombos.pairs.');
  });

  it('caution-комбо разрешено с предупреждением', () => {
    const res = validateGoalCombo(['acne', 'barrier_repair']);
    expect(res.valid).toBe(true);
    expect(res.level).toBe('caution');
  });

  it('одна цель всегда валидна', () => {
    const res = validateGoalCombo(['hydration']);
    expect(res.valid).toBe(true);
  });

  it('пустой набор отклоняется', () => {
    const res = validateGoalCombo([]);
    expect(res.valid).toBe(false);
    expect(res.level).toBe('blocked');
  });

  it('дубликаты отклоняются', () => {
    const res = validateGoalCombo(['acne', 'acne']);
    expect(res.valid).toBe(false);
  });

  it('больше MAX_GOALS_PER_CARD целей отклоняется (главное правило против каши)', () => {
    expect(MAX_GOALS_PER_CARD).toBe(2);
    const res = validateGoalCombo(['hydration', 'acne', 'firming']);
    expect(res.valid).toBe(false);
    expect(res.level).toBe('blocked');
    expect(res.reasonKey).toBe(`${I18N_PREFIX}.errorMaxGoals`);
  });

  it('три эксфолиант-зависимых цели — blocked с причиной перегрузки', () => {
    expect(EXFOLIANT_DRIVEN_GOALS).toEqual(
      expect.arrayContaining(['acne', 'even_tone', 'brightening']),
    );
    const res = validateGoalCombo(['acne', 'even_tone', 'brightening']);
    expect(res.valid).toBe(false);
    expect(res.level).toBe('blocked');
    expect(res.reasonKey).toBe(`${I18N_PREFIX}.exfoliantOverload`);
  });

  it('порядок целей не влияет на результат', () => {
    expect(validateGoalCombo(['even_tone', 'antiaging'])).toEqual(
      validateGoalCombo(['antiaging', 'even_tone']),
    );
  });
});

describe('RECOMMENDED_COMBOS', () => {
  it('готовые комбо покрывают популярные сочетания целей', () => {
    // Каталог расширен: база + анти-эйдж градация (старт/медиум/про) + профи-схемы.
    expect(RECOMMENDED_COMBOS.length).toBeGreaterThanOrEqual(14);
    expect(RECOMMENDED_COMBOS.length).toBeLessThanOrEqual(20);
  });

  it('все комбо валидны и не превышают лимит целей', () => {
    for (const combo of RECOMMENDED_COMBOS) {
      expect(combo.goals.length).toBeLessThanOrEqual(MAX_GOALS_PER_CARD);
      const res = validateGoalCombo(combo.goals);
      expect(res.valid).toBe(true);
      expect(['synergy', 'neutral', 'caution']).toContain(res.level);
    }
  });
});

describe('getGoalSlots', () => {
  it('базовые шаги обязательны', () => {
    const slots = getGoalSlots(['hydration']);
    const requiredTypes = slots.required.map((s) => `${s.timeOfDay}:${s.productType}`);
    for (const tod of ['am', 'pm']) {
      expect(requiredTypes).toContain(`${tod}:cleanser`);
      expect(requiredTypes).toContain(`${tod}:cream`);
      expect(requiredTypes).toContain(`${tod}:serum`);
    }
    expect(requiredTypes).toContain('am:spf');
  });

  it('опциональные шаги отделены от обязательных', () => {
    const slots = getGoalSlots(['barrier_repair']);
    const optionalTypes = slots.optional.map((s) => `${s.timeOfDay}:${s.productType}`);
    const requiredTypes = slots.required.map((s) => `${s.timeOfDay}:${s.productType}`);
    expect(optionalTypes).toContain('pm:ampoule');
    expect(optionalTypes.some((t) => requiredTypes.includes(t))).toBe(false);
  });

  it('одинаковые слоты двух целей схлопываются', () => {
    const slots = getGoalSlots(['antiaging', 'hydration']);
    const spfAm = slots.required.filter((s) => s.timeOfDay === 'am' && s.productType === 'spf');
    expect(spfAm).toHaveLength(1);
    expect(spfAm[0].goals).toEqual(expect.arrayContaining(['antiaging', 'hydration']));
  });

  it('сигнатуры активов объединяются из GOAL_PLANS', () => {
    const slots = getGoalSlots(['acne']);
    const serumPm = slots.required.find((s) => s.timeOfDay === 'pm' && s.productType === 'serum');
    expect(serumPm?.actives).toEqual(expect.arrayContaining(['azelaic acid', 'adapalene']));
  });

  it('explicitly distinguishes alternative actives from required combinations', () => {
    const brightening = getGoalSlots(['brightening']);
    const alternative = brightening.required.find(
      (s) => s.timeOfDay === 'pm' && s.productType === 'serum',
    );
    expect(alternative?.activeMode).toBe('anyOf');

    const hydration = getGoalSlots(['hydration']);
    const combination = hydration.required.find(
      (s) => s.timeOfDay === 'am' && s.productType === 'serum',
    );
    expect(combination?.activeMode).toBe('allOf');
    expect(combination?.actives).toEqual(['hyaluronic acid', 'panthenol']);
  });

  it('пустой набор целей — пустые слоты', () => {
    const slots = getGoalSlots([]);
    expect(slots.required).toHaveLength(0);
    expect(slots.optional).toHaveLength(0);
  });

  it('неизвестная цель (из серверного JSONB) не роняет и просто пропускается', () => {
    const unknown = ['glass_skin_2030'] as unknown as CosmeticGoal[];
    expect(() => getGoalSlots(unknown)).not.toThrow();
    const slots = getGoalSlots(unknown);
    expect(slots.required).toHaveLength(0);
    expect(slots.optional).toHaveLength(0);

    // В смеси с известной целью работают только известные
    const mixed = getGoalSlots(['hydration', ...unknown]);
    expect(mixed.required.length).toBeGreaterThan(0);
    const single = getGoalSlots(['hydration']);
    expect(mixed).toEqual(single);
  });
});

describe('i18n-паритет goalCombos', () => {
  const ru = translations.ru as Record<string, unknown>;
  const en = translations.en as Record<string, unknown>;

  it('у каждого ключа базы знаний есть перевод RU и EN', () => {
    const missing: string[] = [];
    for (const key of getAllGoalComboI18nKeys()) {
      const ruValue = resolve(ru, key);
      const enValue = resolve(en, key);
      if (typeof ruValue !== 'string' || ruValue.length === 0) missing.push(`ru: ${key}`);
      if (typeof enValue !== 'string' || enValue.length === 0) missing.push(`en: ${key}`);
    }
    expect(missing).toEqual([]);
  });

  it('структурный паритет: секции RU и EN содержат одинаковый набор ключей', () => {
    const ruSection = resolve(ru, 'cosmeticBag.goalCombos') as Record<string, unknown>;
    const enSection = resolve(en, 'cosmeticBag.goalCombos') as Record<string, unknown>;
    expect(ruSection).toBeDefined();
    expect(enSection).toBeDefined();
    const ruKeys = collectKeys(ruSection).sort();
    const enKeys = collectKeys(enSection).sort();
    expect(ruKeys).toEqual(enKeys);
  });

  it('переводы RU и EN не совпадают дословно (кроме коротких меток уровней)', () => {
    const goals = ALL_GOALS;
    for (const goal of goals) {
      const ruDesc = resolve(ru, `${I18N_PREFIX}.goals.${goal}.description`);
      const enDesc = resolve(en, `${I18N_PREFIX}.goals.${goal}.description`);
      expect(ruDesc).not.toBe(enDesc);
    }
  });
});
