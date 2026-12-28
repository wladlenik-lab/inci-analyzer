import { describe, expect, it } from 'vitest';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import ingredientKnowledge from '../data/ingredient-knowledge.json';
import {
  classifyIngredientPregnancySafety,
  classifyProductPregnancySafety,
  resolvePregnancyUiState,
} from './pregnancySafety';

const cleanName = (name: string) => name.trim().toLowerCase();

const knowledge = ingredientKnowledge as Record<string, { pregnancySafe?: boolean }>;

/** dbMap из реального knowledge-оверлея (как после merge в cosingLoader). */
function knowledgeDbMap(names: string[]): Map<string, IngredientDBEntry> {
  return new Map(
    names
      .filter((name) => knowledge[cleanName(name)])
      .map((name) => [
        cleanName(name),
        makeDbEntry({ name, pregnancySafe: knowledge[cleanName(name)].pregnancySafe ?? null }),
      ]),
  );
}

function makeDbEntry(partial: Partial<IngredientDBEntry>): IngredientDBEntry {
  return {
    name: partial.name ?? 'Ingredient',
    aliases: partial.aliases ?? [],
    category: partial.category ?? 'other',
    description: partial.description ?? '',
    functions: partial.functions ?? [],
    rating: partial.rating ?? 'good',
    pregnancySafe: partial.pregnancySafe ?? null,
    pregnancyCaution: partial.pregnancyCaution ?? null,
    comedogenic: partial.comedogenic ?? 0,
    conflicts: partial.conflicts ?? [],
    synergies: partial.synergies ?? [],
    typicalConcentration: partial.typicalConcentration ?? '',
    notes: partial.notes ?? '',
    minEffectivePct: partial.minEffectivePct ?? null,
    skinTypeFit: partial.skinTypeFit ?? {
      oily: 0,
      dry: 0,
      sensitive: 0,
      acne: 0,
    },
    uvFilterGeneration: partial.uvFilterGeneration ?? null,
    maxSafePct: partial.maxSafePct ?? null,
    fungalAcneSafe: partial.fungalAcneSafe ?? null,
    endocrineDisruptor: partial.endocrineDisruptor ?? null,
    carcinogenFlag: partial.carcinogenFlag ?? null,
    allergenFlag: partial.allergenFlag ?? null,
    source: partial.source ?? 'test',
    tier: partial.tier ?? 1,
    verified: partial.verified ?? true,
    evidenceTier: partial.evidenceTier,
  };
}

describe('pregnancySafety', () => {
  it('uses DB-first safe classification for known-safe ingredients', () => {
    const dbEntry = makeDbEntry({
      name: 'Azelaic Acid',
      category: 'active',
      pregnancySafe: true,
    });

    expect(classifyIngredientPregnancySafety('Azelaic Acid', dbEntry)).toBe('safe');
  });

  it('keeps hydroquinone unsafe even without DB resolution', () => {
    expect(classifyIngredientPregnancySafety('Hydroquinone', null)).toBe('unsafe');
  });

  it('marks unresolved salicylic acid as unknown rather than unsafe', () => {
    expect(classifyIngredientPregnancySafety('Salicylic Acid', null)).toBe('unknown');
  });

  it('returns unknown at product level when no pregnancy evidence exists', () => {
    const dbMap = new Map<string, IngredientDBEntry>([
      ['water', makeDbEntry({ name: 'Water', pregnancySafe: true })],
    ]);

    const result = classifyProductPregnancySafety(
      [{ name: 'Water' }, { name: 'Mystery Complex' }],
      dbMap,
      cleanName,
    );

    expect(result.status).toBe('unknown');
    expect(result.unsafe).toEqual([]);
    expect(result.unknown).toContain('Mystery Complex');
  });

  it('classifies the reference soothing toner fully as safe (knowledge overlay)', () => {
    const names = [
      'Water',
      'Glycerin',
      'Butylene Glycol',
      'Centella Asiatica Extract',
      '1,2-Hexanediol',
      'Cellulose Gum',
      'Ethylhexylglycerin',
    ];

    // Данные: все 7 ключей обязаны быть pregnancySafe: true в knowledge-оверлее
    for (const name of names) {
      expect(knowledge[cleanName(name)]?.pregnancySafe, name).toBe(true);
    }

    const result = classifyProductPregnancySafety(
      names.map((name) => ({ name })),
      knowledgeDbMap(names),
      cleanName,
    );

    expect(result.status).toBe('safe');
    expect(result.unsafe).toEqual([]);
    expect(result.unknown).toEqual([]);
  });

  it('classifies retinol as unsafe', () => {
    expect(classifyIngredientPregnancySafety('Retinol', null)).toBe('unsafe');

    const result = classifyProductPregnancySafety(
      [{ name: 'Water' }, { name: 'Retinol' }],
      knowledgeDbMap(['Water', 'Retinol']),
      cleanName,
    );

    expect(result.status).toBe('unsafe');
    expect(result.unsafe).toContain('Retinol');
  });

  it('does not drop the status for unknown ingredients in the trace tail (position >= 10)', () => {
    const head = Array.from({ length: 9 }, (_, i) => ({ name: `Known Safe ${i}` }));
    const dbMap = new Map<string, IngredientDBEntry>(
      head.map((ing) => [
        cleanName(ing.name),
        makeDbEntry({ name: ing.name, pregnancySafe: true }),
      ]),
    );

    const result = classifyProductPregnancySafety(
      [...head, { name: 'Mystery Extract' }, { name: 'Another Mystery' }],
      dbMap,
      cleanName,
    );

    // Позиции 10 и 11 — следовой хвост: статус не падает в unknown,
    // но сами ингредиенты остаются в списке для UI.
    expect(result.status).toBe('safe');
    expect(result.unknown).toEqual(['Mystery Extract', 'Another Mystery']);
  });

  it('drops product status to unknown (never safe) when an explicit caution ingredient sits at position >= 10', () => {
    const head = Array.from({ length: 12 }, (_, i) => ({ name: `Known Safe ${i}` }));
    const dbMap = new Map<string, IngredientDBEntry>(
      head.map((ing) => [
        cleanName(ing.name),
        makeDbEntry({ name: ing.name, pregnancySafe: true }),
      ]),
    );
    dbMap.set(
      'propylparaben',
      makeDbEntry({ name: 'Propylparaben', pregnancySafe: null, pregnancyCaution: true }),
    );

    const result = classifyProductPregnancySafety(
      [...head, { name: 'Propylparaben' }],
      dbMap,
      cleanName,
    );

    expect(result.status).toBe('unknown');
    expect(result.caution).toEqual(['Propylparaben']);
  });

  it('classifies Acrylamide/Sodium Acryloyldimethyltaurate Copolymer as safe (not unsafe, not caution) even with stale dbEntry', () => {
    const copolymer = 'ACRYLAMIDE/SODIUM ACRYLOYLDIMETHYLTAURATE COPOLYMER';
    const staleEntry = makeDbEntry({ name: copolymer, pregnancySafe: false });

    expect(classifyIngredientPregnancySafety(copolymer, staleEntry)).toBe('safe');
    expect(resolvePregnancyUiState(copolymer, staleEntry)).toBe('safe');

    const dbMap = new Map<string, IngredientDBEntry>([
      ['water', makeDbEntry({ name: 'Water', pregnancySafe: true })],
      [cleanName(copolymer), staleEntry],
    ]);
    const result = classifyProductPregnancySafety(
      [{ name: 'Water' }, { name: copolymer }],
      dbMap,
      cleanName,
    );
    expect(result.status).toBe('safe');
    expect(result.unsafe).toEqual([]);
    expect(result.caution).toEqual([]);
  });

  it('keeps product status unknown when an unknown ingredient sits in the significant part', () => {
    const dbMap = new Map<string, IngredientDBEntry>([
      ['water', makeDbEntry({ name: 'Water', pregnancySafe: true })],
      ['glycerin', makeDbEntry({ name: 'Glycerin', pregnancySafe: true })],
    ]);

    const result = classifyProductPregnancySafety(
      [
        { name: 'Water' },
        { name: 'Mystery Active' }, // позиция 2 — значимая часть состава
        { name: 'Glycerin' },
      ],
      dbMap,
      cleanName,
    );

    expect(result.status).toBe('unknown');
    expect(result.unknown).toContain('Mystery Active');
  });
});

describe('pregnancySafety — уровни достоверности (Волна 0)', () => {
  it('class_inferred pregnancySafe:true НЕ считается авторитетным safe', () => {
    const peptide = makeDbEntry({
      name: 'Acetyl Hexapeptide-8',
      pregnancySafe: true,
      evidenceTier: 'class_inferred',
    });
    expect(classifyIngredientPregnancySafety('Acetyl Hexapeptide-8', peptide)).toBe('unknown');
  });

  it('expert pregnancySafe:true остаётся safe', () => {
    const curated = makeDbEntry({
      name: 'Glycerin',
      pregnancySafe: true,
      evidenceTier: 'expert',
    });
    expect(classifyIngredientPregnancySafety('Glycerin', curated)).toBe('safe');
  });

  it('ретиноид unsafe, даже если class_inferred заявляет pregnancySafe:true (паттерн первичен)', () => {
    const weird = makeDbEntry({
      name: 'Retinol',
      pregnancySafe: true,
      evidenceTier: 'class_inferred',
    });
    expect(classifyIngredientPregnancySafety('Retinol', weird)).toBe('unsafe');
  });

  it('продукт только из class_inferred пептидов не получает статус safe', () => {
    const dbMap = new Map<string, IngredientDBEntry>([
      [
        'acetyl hexapeptide-8',
        makeDbEntry({
          name: 'Acetyl Hexapeptide-8',
          pregnancySafe: true,
          evidenceTier: 'class_inferred',
        }),
      ],
      [
        'palmitoyl tripeptide-1',
        makeDbEntry({
          name: 'Palmitoyl Tripeptide-1',
          pregnancySafe: true,
          evidenceTier: 'class_inferred',
        }),
      ],
    ]);
    const result = classifyProductPregnancySafety(
      [{ name: 'Acetyl Hexapeptide-8' }, { name: 'Palmitoyl Tripeptide-1' }],
      dbMap,
      cleanName,
    );
    expect(result.status).toBe('unknown');
  });

  it('контракт: pregnancySafe:false делится на unsafe и «осторожно» (UV-фильтры/аллергены)', () => {
    const unsafeAll = Object.keys(knowledge).filter((k) => knowledge[k].pregnancySafe === false);
    // UV-фильтры и ароматические аллергены — «осторожно», а не «Стоп-лист»:
    // иначе беременная читательница отказывается от санскрина.
    const cautionKeys = unsafeAll.filter((k) =>
      /homosalate|oxybenzone|benzophenone-3|octocrylene|benzyl salicylate|methylisothiazolinone|methylchloroisothiazolinone/i.test(
        k,
      ),
    );
    const unsafeKeys = unsafeAll.filter((k) => !cautionKeys.includes(k));
    expect(unsafeKeys.length).toBeGreaterThanOrEqual(7);
    for (const key of unsafeKeys) {
      const dbEntry = makeDbEntry({ name: key, pregnancySafe: false });
      expect(classifyIngredientPregnancySafety(key, dbEntry), key).toBe('unsafe');
    }
    for (const key of cautionKeys) {
      const dbEntry = makeDbEntry({ name: key, pregnancySafe: false });
      expect(classifyIngredientPregnancySafety(key, dbEntry), key).toBe('unknown');
      expect(resolvePregnancyUiState(key, dbEntry), key).toBe('caution');
    }
  });
});

describe('resolvePregnancyUiState (Ступень 3 — единый 4-state для карточки и попапа)', () => {
  it('ретиноид → unsafe даже без записи БД (паттерн первичен)', () => {
    expect(resolvePregnancyUiState('Retinol', null)).toBe('unsafe');
  });

  it('салициловая кислота без БД → caution (не unsafe и не safe)', () => {
    const db = makeDbEntry({ name: 'Salicylic Acid', pregnancySafe: null });
    expect(resolvePregnancyUiState('Salicylic Acid', db)).toBe('caution');
  });

  it('pregnancySafe:false → unsafe (красный, а не «осторожность»)', () => {
    const db = makeDbEntry({ name: 'Some Chemical', pregnancySafe: false });
    expect(resolvePregnancyUiState('Some Chemical', db)).toBe('unsafe');
  });

  it('expert true → safe; class_inferred true → unknown', () => {
    expect(
      resolvePregnancyUiState(
        'Glycerin',
        makeDbEntry({ name: 'Glycerin', pregnancySafe: true, evidenceTier: 'expert' }),
      ),
    ).toBe('safe');
    expect(
      resolvePregnancyUiState(
        'Peptide X',
        makeDbEntry({ name: 'Peptide X', pregnancySafe: true, evidenceTier: 'class_inferred' }),
      ),
    ).toBe('unknown');
  });

  it('AHA/BHA/BPO → caution: pregnancySafe:false убран из данных, паттерн даёт «с осторожностью»', () => {
    // (b): эти кислоты не рекомендованы только в высоких пилингах, поэтому «осторожно»,
    // а не «избегать». Данные журнала больше не помечают их pregnancySafe:false.
    for (const key of [
      'salicylic acid',
      'glycolic acid',
      'lactic acid',
      'mandelic acid',
      'benzoyl peroxide',
    ]) {
      expect(knowledge[key]?.pregnancySafe, key).not.toBe(false);
    }
    for (const name of [
      'Salicylic Acid',
      'Glycolic Acid',
      'Lactic Acid',
      'Mandelic Acid',
      'Benzoyl Peroxide',
    ]) {
      expect(resolvePregnancyUiState(name, makeDbEntry({ name, pregnancySafe: null })), name).toBe(
        'caution',
      );
    }
  });

  it('UV-фильтры и спирт — «осторожно», а не «Стоп-лист»', () => {
    for (const name of [
      'Benzophenone-3',
      'Benzophenone-4',
      'Avobenzone',
      'Butyl Methoxydibenzoylmethane',
      'Ethylhexyl Methoxycinnamate',
      'Octinoxate',
      'Alcohol Denat.',
      'SD Alcohol 40-B',
    ]) {
      const entry = makeDbEntry({ name, pregnancySafe: false });
      expect(classifyIngredientPregnancySafety(name, entry), name).toBe('unknown');
      expect(resolvePregnancyUiState(name, entry), name).toBe('caution');
    }
  });
});
