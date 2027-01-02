/**
 * Тесты scheduleEngine — ядро «Косметичка-наставник».
 *
 * Ключевой сценарий — ТОЧНЫЙ из ТЗ:
 * инвентарь = сыворотки (витамин C, ретинол, ниацинамид, чайное дерево),
 * увлажняющий тонер, энзимная пудра, гель для умывания, гидрофильное масло;
 * SPF НЕТ; uv={value:5,estimated:false}; цели [antiaging, even_tone].
 */

import { describe, it, expect } from 'vitest';
import type { CosmeticBagItem, Ingredient } from '../../types';
import { buildRoutinePlan, getWeekNightKinds } from './scheduleEngine';
import { EXFOLIANT_TAGS, PREGNANCY_UNSAFE_TAGS } from './ingredientTags';
import type { MentorProfile, RoutinePlan, UvInput } from './types';

// ---------------------------------------------------------------------------
// Фикстуры
// ---------------------------------------------------------------------------

function ing(name: string, position: number): Ingredient {
  return {
    name,
    rating: 'neutral',
    functions: [],
    concentration: '',
    isMarketing: false,
    position,
  };
}

function makeItem(
  id: string,
  name: string,
  productType: CosmeticBagItem['productType'],
  ingredientNames: string[],
  timeOfDay: CosmeticBagItem['timeOfDay'] = 'both',
): CosmeticBagItem {
  return {
    id,
    name,
    productType,
    ingredients: ingredientNames.map((n, i) => ing(n, i + 1)),
    rawComposition: ingredientNames.join(', '),
    addedAt: '2026-01-01T00:00:00.000Z',
    timeOfDay,
  };
}

/** Инвентарь из ТЗ: всё есть, кроме SPF (и крема). */
function tzBag(): CosmeticBagItem[] {
  return [
    makeItem('vitc', 'Сыворотка Vitamin C 15%', 'serum', ['Ascorbic Acid', 'Glycerin'], 'both'),
    makeItem('retinol', 'Сыворотка Retinol 0.5%', 'serum', ['Retinol', 'Squalane'], 'pm'),
    makeItem(
      'niacinamide',
      'Сыворотка Niacinamide 10%',
      'serum',
      ['Niacinamide', 'Glycerin'],
      'both',
    ),
    makeItem(
      'teatree',
      'Сыворотка Tea Tree',
      'serum',
      ['Melaleuca Alternifolia Leaf Oil', 'Glycerin'],
      'both',
    ),
    makeItem(
      'toner',
      'Увлажняющий тонер',
      'toner',
      ['Water', 'Glycerin', 'Sodium Hyaluronate'],
      'both',
    ),
    makeItem('enzyme', 'Энзимная пудра', 'cleanser', ['Papain', 'Zea Mays Starch'], 'both'),
    makeItem('gel', 'Гель для умывания', 'cleanser', ['Coco-Glucoside', 'Glycerin'], 'both'),
    makeItem(
      'oil',
      'Гидрофильное масло',
      'cleanser',
      ['PEG-7 Glyceryl Cocoate', 'Helianthus Annuus Seed Oil'],
      'pm',
    ),
  ];
}

const tzProfile: MentorProfile = {
  pregnancy: false,
  sensitivity: 'medium',
  skinType: 'normal',
  allergies: [],
};

const tzUv: UvInput = { value: 5, estimated: false };

function runTzScenario(overrides?: Record<string, string>): RoutinePlan {
  return buildRoutinePlan({
    goals: ['antiaging', 'even_tone'],
    bag: tzBag(),
    profile: tzProfile,
    uv: tzUv,
    overrides,
  });
}

function itemIds(slots: Array<{ item?: CosmeticBagItem }>): string[] {
  return slots.filter((s) => s.item).map((s) => s.item!.id);
}

// ---------------------------------------------------------------------------
// ТОЧНЫЙ сценарий ТЗ
// ---------------------------------------------------------------------------

describe('buildRoutinePlan — сценарий ТЗ [antiaging, even_tone]', () => {
  const plan = runTzScenario();

  it('витамин C — в AM (ежедневно)', () => {
    const vitcSlot = plan.am.find((s) => s.slotKey === 'am:serum:vitamin_c');
    expect(vitcSlot?.item?.id).toBe('vitc');

    for (const day of plan.weekly) {
      expect(day.am).toContain('vitc');
    }
  });

  it('ретинол — только PM, ≤3 вечеров в неделю', () => {
    // В утро ретинол никогда не попадает
    for (const day of plan.weekly) {
      expect(day.am).not.toContain('retinol');
    }

    const retinolNights = plan.weekly.filter((d) => d.pm.includes('retinol'));
    expect(retinolNights.length).toBeGreaterThan(0);
    expect(retinolNights.length).toBeLessThanOrEqual(3);
    expect(retinolNights.every((d) => d.eveningKind === 'retinoid')).toBe(true);
  });

  it('энзимная пудра — 2–3 р/нед и НЕ в один вечер с ретинолом', () => {
    const enzymeNights = plan.weekly.filter((d) => d.pm.includes('enzyme'));
    expect(enzymeNights.length).toBeGreaterThanOrEqual(2);
    expect(enzymeNights.length).toBeLessThanOrEqual(3);

    for (const day of plan.weekly) {
      const tags = day.pm.flatMap((id) =>
        id === 'retinol' ? ['retinoid'] : id === 'enzyme' ? EXFOLIANT_TAGS : [],
      );
      if (day.pm.includes('retinol')) {
        expect(day.pm).not.toContain('enzyme');
      }
      // ни один вечер не совмещает ретинол и эксфолиант
      const hasRetinoid = day.pm.includes('retinol');
      const hasExfoliant = day.pm.includes('enzyme');
      expect(hasRetinoid && hasExfoliant).toBe(false);
      void tags;
    }
  });

  it('гидрофильное масло — ПЕРВЫЙ шаг PM-очищения каждый вечер', () => {
    for (const day of plan.weekly) {
      expect(day.pm.length).toBeGreaterThan(0);
      expect(day.pm[0]).toBe('oil');
    }

    const oilSlot = plan.pm.find((s) => s.slotKey === 'pm:cleansing_oil');
    expect(oilSlot?.item?.id).toBe('oil');
    expect(oilSlot?.order).toBe(0);
  });

  it('нет SPF в инвентаре + UV 5 → critical SPF-предупреждение', () => {
    const spfWarning = plan.warnings.find((w) => w.key === 'cosmeticBag.mentor.spfMissingCritical');
    expect(spfWarning).toBeDefined();
    expect(spfWarning!.severity).toBe('critical');
    expect(spfWarning!.params?.uv).toBe(5);
  });

  it('ниацинамид размещён и НЕ конфликтует с витамином C в одном слоте/фазе', () => {
    // Ниацинамид присутствует в плане (вечерние поддерживающие дни)
    const niacinamideNights = plan.weekly.filter((d) => d.pm.includes('niacinamide'));
    expect(niacinamideNights.length).toBeGreaterThan(0);

    // Ни в один день ниацинамид не стоит в AM рядом с витамином C
    for (const day of plan.weekly) {
      if (day.am.includes('vitc')) {
        expect(day.am).not.toContain('niacinamide');
      }
    }

    // Базовые AM-слоты не содержат ниацинамид
    expect(itemIds(plan.am)).not.toContain('niacinamide');
  });

  it('missingSlot генерируется для отсутствующих типов (крем, SPF)', () => {
    const missingTypes = [...plan.am, ...plan.pm]
      .filter((s) => s.missingSlot)
      .map((s) => s.missingSlot!.type);
    expect(missingTypes).toContain('cream');
    expect(missingTypes).toContain('spf');

    const spfSlot = plan.am.find((s) => s.slotKey === 'am:spf');
    expect(spfSlot?.item).toBeUndefined();
    expect(spfSlot?.missingSlot?.type).toBe('spf');
    // у missing-слотов есть объяснение «что докупить» (с активами или без)
    expect(
      spfSlot?.reasons.some(
        (r) =>
          r.key === 'cosmeticBag.mentor.reasonMissing' ||
          r.key === 'cosmeticBag.mentor.reasonMissingPlain',
      ),
    ).toBe(true);
  });

  it('выбранные средства сопровождаются reasons (цель/актив/частота)', () => {
    const retSlot = plan.pm.find((s) => s.slotKey === 'pm:serum:retinoid');
    expect(retSlot?.item?.id).toBe('retinol');
    expect(retSlot!.reasons.some((r) => r.key === 'cosmeticBag.mentor.reasonChosen')).toBe(true);
    expect(retSlot!.reasons.some((r) => r.key === 'cosmeticBag.mentor.reasonActive')).toBe(true);
    const freq = retSlot!.reasons.find((r) => r.key === 'cosmeticBag.mentor.reasonFrequency');
    expect(freq).toBeDefined();
    expect(Number(freq!.params?.timesPerWeek)).toBeLessThanOrEqual(3);
  });

  it('неделя детерминирована: повторный вызов даёт идентичный план', () => {
    const second = runTzScenario();
    expect(JSON.stringify(second)).toBe(JSON.stringify(plan));
  });
});

// ---------------------------------------------------------------------------
// Active requirements and owned product forms
// ---------------------------------------------------------------------------

describe('active requirement semantics', () => {
  it('anyOf accepts one alternative without creating duplicate serum steps', () => {
    const plan = buildRoutinePlan({
      goals: ['brightening'],
      bag: [makeItem('nia', 'Niacinamide serum', 'serum', ['Niacinamide'], 'pm')],
      profile: tzProfile,
      uv: tzUv,
    });
    const serumSlots = plan.pm.filter((slot) => slot.slotKey.startsWith('pm:serum:'));
    expect(serumSlots).toHaveLength(1);
    expect(serumSlots[0].item?.id).toBe('nia');
    expect(serumSlots[0].missingSlot).toBeUndefined();
  });

  it('allOf requires every active in the same product', () => {
    const incomplete = buildRoutinePlan({
      goals: ['hydration'],
      bag: [makeItem('ha', 'Hyaluronic serum', 'serum', ['Hyaluronic Acid'], 'am')],
      profile: tzProfile,
      uv: tzUv,
    });
    const missing = incomplete.am.find((slot) => slot.slotKey === 'am:serum:hyaluronic');
    expect(missing?.item).toBeUndefined();
    expect(missing?.missingSlot?.wantedActives).toEqual(
      expect.arrayContaining(['hyaluronic', 'panthenol']),
    );

    const complete = buildRoutinePlan({
      goals: ['hydration'],
      bag: [makeItem('ha-b5', 'HA + B5 serum', 'serum', ['Hyaluronic Acid', 'Panthenol'], 'am')],
      profile: tzProfile,
      uv: tzUv,
    });
    const filled = complete.am.find((slot) => slot.slotKey === 'am:serum:hyaluronic');
    expect(filled?.item?.id).toBe('ha-b5');
    expect(filled?.missingSlot).toBeUndefined();
  });
});

describe('owned special product forms', () => {
  it.each([
    ['exfoliant', 'Glycolic Acid', 'antiaging'],
    ['pads', 'Salicylic Acid', 'antiaging'],
    ['retinol', 'Retinol', 'antiaging'],
    ['spot_treatment', 'Benzoyl Peroxide', 'acne'],
    ['face_oil', 'Squalane', 'hydration'],
  ] as const)(
    '%s remains eligible for an appropriate plan slot',
    (productType, ingredient, goal) => {
      const plan = buildRoutinePlan({
        goals: [goal],
        bag: [makeItem('owned', `Owned ${productType}`, productType, [ingredient], 'pm')],
        profile: tzProfile,
        uv: tzUv,
      });
      expect(itemIds(plan.pm)).toContain('owned');
    },
  );

  it('places face oil after cream in the weekly routine', () => {
    const plan = buildRoutinePlan({
      goals: ['hydration'],
      bag: [
        makeItem('cream', 'Barrier cream', 'cream', ['Ceramide NP'], 'pm'),
        makeItem('oil', 'Face oil', 'face_oil', ['Squalane'], 'pm'),
      ],
      profile: tzProfile,
      uv: tzUv,
    });
    for (const day of plan.weekly) {
      if (day.pm.includes('oil')) expect(day.pm[day.pm.length - 1]).toBe('oil');
    }
  });
});

// ---------------------------------------------------------------------------
// Беременность
// ---------------------------------------------------------------------------

describe('беременность исключает ретинол', () => {
  const plan = buildRoutinePlan({
    goals: ['antiaging', 'even_tone'],
    bag: tzBag(),
    profile: { ...tzProfile, pregnancy: true },
    uv: tzUv,
  });

  it('ретинол не попадает ни в слоты, ни в недельную матрицу', () => {
    expect(itemIds(plan.pm)).not.toContain('retinol');
    expect(itemIds(plan.am)).not.toContain('retinol');
    for (const day of plan.weekly) {
      expect(day.pm).not.toContain('retinol');
      expect(day.am).not.toContain('retinol');
    }
  });

  it('выдаётся критическое сообщение об исключении', () => {
    const warning = plan.warnings.find((w) => w.key === 'cosmeticBag.mentor.pregnancyExcluded');
    expect(warning).toBeDefined();
    expect(warning!.severity).toBe('critical');
    expect(warning!.params?.product).toBe('Сыворотка Retinol 0.5%');
  });

  it('слот ретиноида становится missingSlot («что докупить» — безопасную альтернативу)', () => {
    const retSlot = plan.pm.find((s) => s.slotKey === 'pm:serum:retinoid');
    expect(retSlot?.item).toBeUndefined();
    // Раньше здесь просили сам ретиноид: «докупите» то, что движок тут же исключил бы.
    const wanted = retSlot!.missingSlot!.wantedActives;
    expect(wanted.length).toBeGreaterThan(0);
    for (const tag of PREGNANCY_UNSAFE_TAGS) expect(wanted).not.toContain(tag);
  });
});

// ---------------------------------------------------------------------------
// Overrides
// ---------------------------------------------------------------------------

describe('overrides имеют приоритет', () => {
  it('ручное назначение перекрывает автоматический матчинг', () => {
    const plan = runTzScenario({ 'pm:serum:retinoid': 'niacinamide' });

    const retSlot = plan.pm.find((s) => s.slotKey === 'pm:serum:retinoid');
    expect(retSlot?.item?.id).toBe('niacinamide');
    expect(retSlot!.reasons.some((r) => r.key === 'cosmeticBag.mentor.reasonOverride')).toBe(true);
  });

  it('override на несуществующее средство игнорируется с предупреждением', () => {
    const plan = runTzScenario({ 'pm:cleanser': 'no-such-item' });

    const cleanserSlot = plan.pm.find((s) => s.slotKey === 'pm:cleanser');
    expect(cleanserSlot?.item?.id).toBe('gel');
    expect(plan.warnings.some((w) => w.key === 'cosmeticBag.mentor.overrideIgnored')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Недельная матрица и конфликты
// ---------------------------------------------------------------------------

describe('недельная частотная матрица', () => {
  it('разводит конфликты ретинол↔кислоты по разным вечерам', () => {
    const bag = [
      ...tzBag(),
      makeItem('aha', 'Тонер с гликолевой кислотой', 'toner', ['Glycolic Acid', 'Water'], 'pm'),
    ];
    const plan = buildRoutinePlan({ goals: ['antiaging'], bag, profile: tzProfile, uv: tzUv });

    for (const day of plan.weekly) {
      const hasRetinol = day.pm.includes('retinol');
      const hasAha = day.pm.includes('aha');
      expect(hasRetinol && hasAha).toBe(false);
    }
    expect(
      plan.warnings.some((w) => w.key === 'cosmeticBag.mentor.conflictRetinoidExfoliant'),
    ).toBe(false);
  });

  it('sensitivity=high даёт дополнительные дни отдыха', () => {
    const high = buildRoutinePlan({
      goals: ['antiaging', 'even_tone'],
      bag: tzBag(),
      profile: { ...tzProfile, sensitivity: 'high' },
      uv: tzUv,
    });
    const medium = runTzScenario();

    const highRest = high.weekly.filter((d) => d.restDay).length;
    const mediumRest = medium.weekly.filter((d) => d.restDay).length;
    expect(highRest).toBeGreaterThanOrEqual(mediumRest + 1);
    expect(highRest).toBeGreaterThanOrEqual(2);

    // В день отдыха активный слот пуст: ни ретинола, ни энзимов, ни сывороток-активов
    for (const day of high.weekly.filter((d) => d.restDay)) {
      expect(day.restDay).toBe(true);
      expect(day.pm).not.toContain('retinol');
      expect(day.pm).not.toContain('enzyme');
      expect(day.pm).not.toContain('niacinamide');
      expect(day.note?.key).toBe('cosmeticBag.mentor.restDayNote');
    }

    // Ретинол при high вводится лесенкой — реже, чем ≤3
    const retinolNights = high.weekly.filter((d) => d.pm.includes('retinol')).length;
    expect(retinolNights).toBeLessThanOrEqual(3);
    expect(high.tips.some((t) => t.key === 'cosmeticBag.mentor.retinoidLadderTip')).toBe(true);
  });

  it('неделя без ретинола/кислот подписывается по реальным активам (фидбек 11.08.2026)', () => {
    const bag = [
      makeItem('nia', 'Сыворотка Niacinamide 10%', 'serum', ['Niacinamide', 'Glycerin'], 'pm'),
      makeItem('ha', 'Увлажняющий тонер', 'toner', ['Hyaluronic Acid', 'Panthenol'], 'both'),
    ];
    const plan = buildRoutinePlan({
      goals: ['even_tone'],
      bag,
      profile: tzProfile,
      uv: tzUv,
    });
    const kinds = plan.weekly.map((d) => d.eveningKind);
    // Нет владения ретиноидами/эксфолиантами — таких вечеров быть не должно.
    expect(kinds).not.toContain('retinoid');
    expect(kinds).not.toContain('exfoliant');
    // Подписи строятся из реальных активов: осветление/увлажнение.
    expect(kinds.some((k) => k === 'brightening')).toBe(true);
    expect(kinds.filter((k) => k === 'rest').length).toBeGreaterThanOrEqual(1);
  });

  it('dismissedSlotKeys и slotEdits управляют рекомендациями (фидбек 11.08.2026)', () => {
    const base = buildRoutinePlan({ goals: ['even_tone'], bag: [], profile: tzProfile, uv: tzUv });
    const missing = [...base.am, ...base.pm].find((s) => s.missingSlot);
    expect(missing).toBeTruthy();
    const key = missing!.slotKey;

    // Скрытый слот полностью исчезает из плана.
    const dismissed = buildRoutinePlan({
      goals: ['even_tone'],
      bag: [],
      profile: tzProfile,
      uv: tzUv,
      dismissedSlotKeys: [key],
    });
    expect([...dismissed.am, ...dismissed.pm].some((s) => s.slotKey === key)).toBe(false);

    // Правка меняет желаемый тип и активы рекомендации.
    const edited = buildRoutinePlan({
      goals: ['even_tone'],
      bag: [],
      profile: tzProfile,
      uv: tzUv,
      slotEdits: { [key]: { productType: 'cream', wantedTags: ['peptide'] } },
    });
    const editedSlot = [...edited.am, ...edited.pm].find((s) => s.slotKey === key);
    expect(editedSlot?.missingSlot?.type).toBe('cream');
    expect(editedSlot?.missingSlot?.wantedActives).toEqual(['peptide']);
  });

  it('getWeekNightKinds детерминирована и соответствует правилам', () => {
    const normal = getWeekNightKinds('medium');
    expect(normal).toHaveLength(7);
    expect(normal.filter((k) => k === 'retinoid').length).toBeLessThanOrEqual(3);
    // эксфолиант никогда не в один индекс с ретинолом
    normal.forEach((kind, idx) => {
      if (kind === 'retinoid') expect(normal[idx]).not.toBe('exfoliant');
    });

    const high = getWeekNightKinds('high');
    expect(high.filter((k) => k === 'rest').length).toBeGreaterThan(
      normal.filter((k) => k === 'rest').length,
    );
  });

  it('SPF есть в инвентаре → critical не выдаётся', () => {
    const bag = [...tzBag(), makeItem('sun', 'SPF 50', 'spf', ['Titanium Dioxide'], 'am')];
    const plan = buildRoutinePlan({
      goals: ['antiaging', 'even_tone'],
      bag,
      profile: tzProfile,
      uv: tzUv,
    });

    expect(plan.warnings.some((w) => w.key === 'cosmeticBag.mentor.spfMissingCritical')).toBe(
      false,
    );
    const spfSlot = plan.am.find((s) => s.slotKey === 'am:spf');
    expect(spfSlot?.item?.id).toBe('sun');
  });
});

// ---------------------------------------------------------------------------
// Пустые и граничные входы
// ---------------------------------------------------------------------------

describe('граничные случаи', () => {
  it('пустая косметичка → все слоты missing, без падений', () => {
    const plan = buildRoutinePlan({
      goals: ['hydration'],
      bag: [],
      profile: tzProfile,
      uv: null,
    });
    expect(plan.am.length + plan.pm.length).toBeGreaterThan(0);
    expect(plan.am.every((s) => !s.item)).toBe(true);
    expect(plan.weekly).toHaveLength(7);
  });

  it('архивные средства и заглушки не участвуют в плане', () => {
    const bag = [
      { ...makeItem('gel', 'Гель', 'cleanser', ['Coco-Glucoside'], 'both'), archived: true },
      { ...makeItem('ph', 'Заглушка крема', 'cream', [], 'both'), isPlaceholder: true },
    ];
    const plan = buildRoutinePlan({ goals: ['hydration'], bag, profile: tzProfile, uv: null });
    expect(itemIds(plan.am)).not.toContain('gel');
    expect(itemIds(plan.pm)).not.toContain('ph');
  });

  it('аллергия исключает средство с критическим сообщением', () => {
    const plan = buildRoutinePlan({
      goals: ['hydration'],
      bag: [
        makeItem(
          'gel',
          'Гель с ромашкой',
          'cleanser',
          ['Coco-Glucoside', 'Chamomilla Recutita Extract'],
          'both',
        ),
      ],
      profile: { ...tzProfile, allergies: ['chamomile', 'chamomilla'] },
      uv: null,
    });
    expect(itemIds(plan.am)).not.toContain('gel');
    const warning = plan.warnings.find((w) => w.key === 'cosmeticBag.mentor.allergyExcluded');
    expect(warning?.severity).toBe('critical');
  });

  it.each(['Fragrance', 'отдушка'])(
    'аллергия %s исключает Parfum с указанием фактического ингредиента',
    (allergy) => {
      const plan = buildRoutinePlan({
        goals: ['hydration'],
        bag: [makeItem('gel', 'Парфюмированный гель', 'cleanser', ['Parfum'], 'both')],
        profile: { ...tzProfile, allergies: [allergy] },
        uv: null,
      });
      expect(itemIds(plan.am)).not.toContain('gel');
      expect(itemIds(plan.pm)).not.toContain('gel');
      const warning = plan.warnings.find((w) => w.key === 'cosmeticBag.mentor.allergyExcluded');
      expect(warning).toMatchObject({
        severity: 'critical',
        params: { ingredient: 'Parfum', allergy },
      });
    },
  );

  it('за средство без полного состава не ручается перед аллергиком и беременной', () => {
    const gone = {
      ...makeItem('cream', 'Ушедший крем', 'cream', ['Aqua', 'Glycerin'], 'both'),
      compositionComplete: false,
    };
    const planFor = (patch: object) =>
      buildRoutinePlan({
        goals: ['hydration'],
        bag: [gone],
        profile: { ...tzProfile, ...patch },
        uv: null,
      });
    for (const patch of [{ allergies: ['Fragrance'] }, { pregnancy: true }]) {
      const plan = planFor(patch);
      expect([...itemIds(plan.am), ...itemIds(plan.pm)]).not.toContain('cream');
      expect(plan.warnings.some((w) => w.key === 'cosmeticBag.mentor.goneExcluded')).toBe(true);
    }
    // Остальным неполный список не мешает, и предупреждать не о чем.
    const calm = planFor({ allergies: [], pregnancy: false });
    expect([...itemIds(calm.am), ...itemIds(calm.pm)]).toContain('cream');
    expect(calm.warnings.some((w) => w.key === 'cosmeticBag.mentor.goneExcluded')).toBe(false);
  });

  it('применяет к нераспознанной аллергии ту же осторожную политику, что и Мэтч', () => {
    const plan = buildRoutinePlan({
      goals: ['hydration'],
      bag: [makeItem('gel', 'Гель', 'cleanser', ['Aqua', 'Glycerin'], 'both')],
      profile: { ...tzProfile, allergies: ['непонятный аллерген'] },
      uv: null,
    });
    expect(itemIds(plan.am)).not.toContain('gel');
    expect(itemIds(plan.pm)).not.toContain('gel');
    expect(
      plan.warnings.find((w) => w.key === 'cosmeticBag.mentor.allergyUnknownExcluded'),
    ).toMatchObject({
      severity: 'warning',
      params: { product: 'Гель', allergy: 'непонятный аллерген' },
    });
  });
});

// ---------------------------------------------------------------------------
// Конфликты целей карточки с добавленными средствами
// ---------------------------------------------------------------------------

describe('goal conflict warnings — цели карточки vs добавленное средство', () => {
  function retinolItem(concentration: string): CosmeticBagItem {
    const item = makeItem('ret', 'Сыворотка Retinol', 'serum', ['Retinol', 'Squalane'], 'pm');
    item.ingredients![0].concentration = concentration;
    return item;
  }

  it('ретинол 1% в карточке «успокоение + барьер» → critical goalConflictRetinoid', () => {
    const plan = buildRoutinePlan({
      goals: ['soothing', 'barrier_repair'],
      bag: [
        retinolItem('1%'),
        makeItem('gel', 'Гель для умывания', 'cleanser', ['Coco-Glucoside'], 'both'),
      ],
      profile: tzProfile,
      uv: null,
    });
    const warning = plan.warnings.find((w) => w.key === 'cosmeticBag.mentor.goalConflictRetinoid');
    expect(warning).toBeTruthy();
    expect(warning!.severity).toBe('critical');
    expect(warning!.params?.product).toBe('Сыворотка Retinol');
  });

  it('ретинол 0.1% — конфликт, но обычное предупреждение, не critical', () => {
    const plan = buildRoutinePlan({
      goals: ['soothing'],
      bag: [retinolItem('0.1%')],
      profile: tzProfile,
      uv: null,
    });
    const warning = plan.warnings.find((w) => w.key === 'cosmeticBag.mentor.goalConflictRetinoid');
    expect(warning).toBeTruthy();
    expect(warning!.severity).toBe('warning');
  });

  it('кислотный эксфолиант в успокаивающей карточке → goalConflictExfoliant', () => {
    const plan = buildRoutinePlan({
      goals: ['barrier_repair'],
      bag: [makeItem('bha', 'Лосьон с BHA', 'serum', ['Salicylic Acid', 'Glycerin'], 'pm')],
      profile: tzProfile,
      uv: null,
    });
    const warning = plan.warnings.find((w) => w.key === 'cosmeticBag.mentor.goalConflictExfoliant');
    expect(warning).toBeTruthy();
    expect(warning!.severity).toBe('warning');
    expect(warning!.params?.product).toBe('Лосьон с BHA');
  });

  it('без успокаивающих целей конфликты не выдаются', () => {
    const plan = buildRoutinePlan({
      goals: ['hydration'],
      bag: [
        retinolItem('1%'),
        makeItem('bha', 'Лосьон с BHA', 'serum', ['Salicylic Acid', 'Glycerin'], 'pm'),
      ],
      profile: tzProfile,
      uv: null,
    });
    expect(plan.warnings.some((w) => w.key.startsWith('cosmeticBag.mentor.goalConflict'))).toBe(
      false,
    );
  });
});

describe('buildWeekly — ручная тема вечера пересобирает шаги под себя', () => {
  it('override дня в retinoid: ретиноид входит, эксфолиант уходит (нет рассинхрона метки и шагов)', () => {
    const edited = buildRoutinePlan({
      goals: ['antiaging', 'even_tone'],
      bag: tzBag(),
      profile: tzProfile,
      uv: tzUv,
      // Принудительно делаем день 0 «ретиноловым», какой бы он ни был у генератора.
      dayEdits: { 0: { eveningKind: 'retinoid' } },
    });
    const day = edited.weekly[0];
    expect(day.eveningKind).toBe('retinoid');
    // На ретиноловом вечере кислотные/энзимные активы не разрешены…
    expect(day.pm).not.toContain('enzyme');
    // …а ретиноид — обязан появиться, иначе пользователь видит «0 шагов».
    expect(day.pm).toContain('retinol');
  });

  it('override дня в rest: активы полностью пусты (только база/крем)', () => {
    const edited = buildRoutinePlan({
      goals: ['antiaging', 'even_tone'],
      bag: tzBag(),
      profile: tzProfile,
      uv: tzUv,
      dayEdits: { 0: { eveningKind: 'rest' } },
    });
    const day = edited.weekly[0];
    expect(day.restDay).toBe(true);
    expect(day.pm).not.toContain('retinol');
    expect(day.pm).not.toContain('enzyme');
  });
});
