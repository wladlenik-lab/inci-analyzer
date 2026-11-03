/**
 * Тесты классификатора записей overlay (Wave D0).
 * Фиксируют поведение, от которого зависит объём полей D1-D5: активы получают
 * mechanism/bestFor/концентрации, excipients — только provenance+comedogenic.
 * Особо: активные эфиры (ascorbyl/retinyl palmitate) НЕ должны понижаться до excipient.
 */
import { describe, it, expect } from 'vitest';
import { classifyIngredient, canonicalTag, BEST_FOR_VOCAB, TAG_ALIASES } from './ingredientClass';

const c = (key: string, overlay: object = {}, decoded: object | null = null) =>
  classifyIngredient({ key, overlay: overlay as never, decoded: decoded as never });

describe('classifyIngredient', () => {
  it('красители (ci #####) → colorant', () => {
    expect(c('ci 77499')).toBe('colorant');
    expect(c('ci 15985')).toBe('colorant');
  });

  it('пропелленты → propellant', () => {
    expect(c('butane')).toBe('propellant');
    expect(c('propane')).toBe('propellant');
    expect(c('isobutane')).toBe('propellant');
  });

  it('фрагранс-аллергены EU → fragrance_allergen', () => {
    expect(c('linalool')).toBe('fragrance_allergen');
    expect(c('limonene')).toBe('fragrance_allergen');
    expect(c('parfum')).toBe('fragrance_allergen');
  });

  it('известные активы → active (по имени, без хинтов)', () => {
    for (const k of ['niacinamide', 'retinol', 'salicylic acid', 'glycolic acid', 'hyaluronic acid', 'azelaic acid', 'caffeine', 'arbutin', 'ceramide np', 'panthenol', 'allantoin', 'adenosine', 'green tea extract']) {
      expect(c(k), k).toBe('active');
    }
  });

  it('активные эфиры НЕ понижаются до excipient (ascorbyl/retinyl/tocopheryl)', () => {
    expect(c('ascorbyl palmitate')).toBe('active');
    expect(c('retinyl palmitate')).toBe('active');
    expect(c('tocopheryl linoleate')).toBe('active');
    expect(c('sodium ascorbyl phosphate')).toBe('active');
  });

  it('пептиды → active', () => {
    expect(c('acetyl hexapeptide-8')).toBe('active');
    expect(c('copper tripeptide-1')).toBe('active');
    expect(c('palmitoyl pentapeptide-4')).toBe('active');
  });

  it('структурные excipients НЕ active даже при workingConcentrations', () => {
    const wc = { workingConcentrations: { min: 0.5, max: 5, typical: '1-5%' } };
    expect(c('caprylic/capric triglyceride', wc)).toBe('excipient');
    expect(c('glyceryl stearate', wc)).toBe('excipient');
    expect(c('cetyl palmitate', wc)).toBe('excipient');
    expect(c('amodimethicone', wc)).toBe('excipient');
    expect(c('propylene glycol', wc)).toBe('excipient');
    expect(c('xanthan gum', wc)).toBe('excipient');
    expect(c('sodium lauryl sulfate', wc)).not.toBe('active');
  });

  it('растительные масла/баттеры → botanical (не active)', () => {
    expect(c('argania spinosa kernel oil')).toBe('botanical');
    expect(c('butyrospermum parkii butter')).toBe('botanical');
    expect(c('coconut oil')).toBe('botanical');
  });

  it('гидрозоли (leaf/flower water) → botanical, а не active по имени растения', () => {
    expect(c('camellia sinensis leaf water')).toBe('botanical');
    expect(c('centella asiatica leaf water')).toBe('botanical');
    expect(c('rosa damascena flower water')).toBe('botanical');
  });

  it('масло семян — эмолент, даже если род известен активным листом', () => {
    expect(c('camellia sinensis seed oil')).toBe('botanical');
    expect(c('nigella sativa seed oil')).toBe('botanical');
  });

  it('голое имя микроорганизма — биологический компонент, не performance-актив', () => {
    expect(c('monascus')).toBe('botanical');
    expect(c('saccharomyces')).toBe('botanical');
    expect(c('candida bombicola')).toBe('botanical');
    // Производные с уточнением остаются активами по сильному паттерну.
    expect(c('bifida ferment')).toBe('active');
  });

  it('минералы → mineral_inert', () => {
    expect(c('zinc oxide')).toBe('mineral_inert');
    expect(c('kaolin')).toBe('mineral_inert');
    expect(c('sodium phosphate')).toBe('mineral_inert');
  });

  it('weak-active по COSING-категории/функции (с хинтом)', () => {
    expect(c('some unknown active', {}, { category: 'active', functions: [] })).toBe('active');
    expect(c('some antioxidant', {}, { category: 'antioxidant', functions: [] })).toBe('active');
    expect(c('some soothing thing', {}, { category: 'soothing', functions: ['anti_inflammatory'] })).toBe('active');
  });

  it('не повышает по одному лишь workingConcentrations (без active-категории/функции/имени)', () => {
    // Эмолент с типичным % использования — не performance-актив.
    expect(c('some emollient ester', { workingConcentrations: { min: 1, max: 10, typical: '5%' } }, { category: 'emollient', functions: ['emollient'] })).not.toBe('active');
  });
});

describe('canonicalTag (controlled vocabulary)', () => {
  it('канонический тег проходит', () => {
    expect(canonicalTag('acne-prone', BEST_FOR_VOCAB)).toBe('acne-prone');
  });
  it('legacy-дубль маппится в канонический', () => {
    expect(canonicalTag('acne', BEST_FOR_VOCAB)).toBe('acne-prone');
    expect(TAG_ALIASES['dull skin']).toBe('dull');
  });
  it('неизвестный тег → null', () => {
    expect(canonicalTag('totally-unknown-tag', BEST_FOR_VOCAB)).toBeNull();
  });
  it('описание аллергии допускается как есть', () => {
    expect(canonicalTag('nut allergy', BEST_FOR_VOCAB)).toBe('nut allergy');
  });
});
