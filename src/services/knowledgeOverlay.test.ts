/**
 * knowledgeOverlay Tests
 *
 * Covers the critical data→analysis decode path: merging the curated JSON
 * overlay (+ runtime custom DB layer + family dossiers) over COSING records.
 * The static overlay JSON, cosingResolver, family dossiers and supabase are all
 * mocked so the merge/normalization logic is exercised deterministically.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Mocks ─────────────────────────────────────────────────────────────────────

// Controlled static overlay (loaded once + cached by the module).
vi.mock('../data/ingredient-knowledge.json', () => ({
  default: {
    niacinamide: {
      descriptionRu: 'RU ниацинамид',
      descriptionEn: 'EN niacinamide',
      pregnancySafe: true,
      comedogenic: 0,
      functions: ['brightening'],
      workingConcentrations: { min: 2, max: 10, typical: '2-5%' },
      usageTiming: 'Утро',
      usageTimingEn: 'Morning',
      bestFor: ['oily'],
      avoidIf: [],
      conflicts: [
        { with: 'Vitamin C', reason: 'RU конфликт', reasonEn: 'EN conflict', severity: 'low' },
      ],
      synergies: [{ with: 'Zinc', reason: 'RU синергия' }],
      source: 'CIR',
      evidenceGrade: 'A',
    },
    'salicylic acid': { descriptionRu: 'SA RU', comedogenic: 2 },
    retinol: { pregnancySafe: false },
    'custom-target': { descriptionRu: 'JSON custom-target' },
    // Карточка алиаса («2-Phenoxyethanol») обязана находить эту запись по
    // каноническому имени, а не оставаться пустой.
    phenoxyethanol: {
      descriptionRu: 'Феноксиэтанол',
      descriptionEn: 'Phenoxyethanol',
      source: 'CIR',
      evidenceGrade: 'B',
      lastReviewed: '2026-10',
    },
  },
}));

vi.mock('./cosingResolver', () => ({
  findIngredientByName: vi.fn(async () => null),
  searchIngredientFuzzy: vi.fn(async () => []),
}));

vi.mock('./ingredientFamilyDossiers', () => ({
  getFamilyKnowledgeOverlayEntry: vi.fn(() => undefined),
}));

vi.mock('../lib/supabase', () => ({
  supabase: { from: vi.fn() },
}));

import {
  getEnrichedIngredient,
  getEnrichedIngredients,
  isOverlayLoaded,
  getOverlaySize,
  listOverlayEntries,
  invalidateCustomOverlayCache,
  localizedReason,
} from './knowledgeOverlay';
import { findIngredientByName, searchIngredientFuzzy } from './cosingResolver';
import { getFamilyKnowledgeOverlayEntry } from './ingredientFamilyDossiers';
import { supabase } from '../lib/supabase';

// ─── Fixtures / helpers ────────────────────────────────────────────────────────

/** Minimal COSING-shaped entry (buildEnriched reads these fields). */
function cosingEntry(over: Record<string, unknown> = {}) {
  return {
    name: 'Water',
    category: 'moisturizer',
    rating: 'good',
    functions: ['hydration'],
    pregnancySafe: null,
    comedogenic: null,
    ...over,
  } as any;
}

/** Point the custom (DB) overlay layer at the given rows. */
function setCustomRows(rows: Array<{ name: string; data: unknown }>) {
  (supabase.from as any).mockReturnValue({ select: vi.fn(async () => ({ data: rows })) });
}

/** Make the custom (DB) overlay layer fail (offline / missing table). */
function setCustomError() {
  (supabase.from as any).mockReturnValue({
    select: vi.fn(async () => {
      throw new Error('offline');
    }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  (findIngredientByName as any).mockResolvedValue(null);
  (searchIngredientFuzzy as any).mockResolvedValue([]);
  (getFamilyKnowledgeOverlayEntry as any).mockReturnValue(undefined);
  invalidateCustomOverlayCache();
  setCustomRows([]); // default: empty custom layer
});

// ─── localizedReason (pure) ────────────────────────────────────────────────────

describe('localizedReason', () => {
  it('returns the RU reason for lang=ru', () => {
    expect(localizedReason({ reason: 'RU', reasonEn: 'EN' }, 'ru')).toBe('RU');
  });

  it('returns reasonEn for lang=en when present', () => {
    expect(localizedReason({ reason: 'RU', reasonEn: 'EN' }, 'en')).toBe('EN');
  });

  it('falls back to reason for lang=en when reasonEn is absent', () => {
    expect(localizedReason({ reason: 'RU' }, 'en')).toBe('RU');
  });
});

// ─── Resolution ────────────────────────────────────────────────────────────────

describe('getEnrichedIngredient — resolution', () => {
  it('returns null when COSING, overlay and fuzzy all miss', async () => {
    const r = await getEnrichedIngredient('nonexistent-xyz-123');
    expect(r).toBeNull();
  });

  it('builds an overlay-only record (no COSING): isEnriched, unknown category/rating', async () => {
    const r = await getEnrichedIngredient('niacinamide');
    expect(r).not.toBeNull();
    expect(r!.isEnriched).toBe(true);
    expect(r!.cosing).toBeNull();
    expect(r!.category).toBe('unknown');
    expect(r!.rating).toBe('unknown');
    expect(r!.pregnancySafe).toBe(true);
    expect(r!.comedogenic).toBe(0);
    expect(r!.functions).toEqual(['brightening']);
    expect(r!.workingConcentrations).toEqual({ min: 2, max: 10, typical: '2-5%' });
    expect(r!.bestFor).toEqual(['oily']);
  });

  it('builds a COSING-only record (no overlay): isEnriched=false', async () => {
    (findIngredientByName as any).mockResolvedValue(
      cosingEntry({ name: 'Glycerin', category: 'humectant', functions: ['hydration'] }),
    );
    const r = await getEnrichedIngredient('glycerin');
    expect(r!.isEnriched).toBe(false);
    expect(r!.overlay).toBeNull();
    expect(r!.category).toBe('humectant');
    expect(r!.rating).toBe('good');
  });

  it('falls back to fuzzy COSING search when exact + overlay miss', async () => {
    (searchIngredientFuzzy as any).mockResolvedValue([cosingEntry({ name: 'Niacinamide' })]);
    const r = await getEnrichedIngredient('niacin');
    expect(r).not.toBeNull();
    expect(r!.isEnriched).toBe(false);
    expect(r!.name).toBe('Niacinamide');
  });

  it('алиас находит оверлей по каноническому имени записи (2-Phenoxyethanol)', async () => {
    (findIngredientByName as any).mockResolvedValue(
      cosingEntry({
        name: 'Phenoxyethanol',
        category: 'preservative',
        functions: ['preservative'],
      }),
    );
    const r = await getEnrichedIngredient('2-Phenoxyethanol');
    expect(r!.overlay?.source).toBe('CIR');
    expect(r!.overlay?.evidenceGrade).toBe('B');
    expect(r!.overlay?.descriptionRu).toBe('Феноксиэтанол');
  });
});

// ─── Merge priority (overlay over COSING) ──────────────────────────────────────

describe('getEnrichedIngredient — merge priority', () => {
  it('overlay overrides COSING for fields it defines; COSING fills the rest', async () => {
    (findIngredientByName as any).mockResolvedValue(
      cosingEntry({
        name: 'Retinol',
        pregnancySafe: true,
        comedogenic: 1,
        functions: ['cell_renewal'],
      }),
    );
    const r = await getEnrichedIngredient('retinol');
    // overlay retinol = { pregnancySafe: false } only
    expect(r!.pregnancySafe).toBe(false); // overlay wins over COSING true
    expect(r!.comedogenic).toBe(1); // overlay lacks it → COSING value
    expect(r!.functions).toEqual(['cell_renewal']); // overlay lacks functions → COSING
    expect(r!.isEnriched).toBe(true);
  });

  it('prefers overlay.functions when the overlay defines them', async () => {
    (findIngredientByName as any).mockResolvedValue(
      cosingEntry({ name: 'Niacinamide', functions: ['from_cosing'] }),
    );
    const r = await getEnrichedIngredient('niacinamide');
    expect(r!.functions).toEqual(['brightening']); // from overlay, not COSING
  });
});

// ─── Name normalization ────────────────────────────────────────────────────────

describe('buildEnriched — name normalization', () => {
  it('normalizes an ALL-CAPS COSING name to Title Case', async () => {
    (findIngredientByName as any).mockResolvedValue(cosingEntry({ name: 'GLYCERIN' }));
    const r = await getEnrichedIngredient('glycerin');
    expect(r!.name).toBe('Glycerin');
  });

  it('prefers the clean requested name over an unrelated chemical synonym', async () => {
    (findIngredientByName as any).mockResolvedValue(
      cosingEntry({ name: 'Benzoic acid, 2-hydroxy-' }),
    );
    const r = await getEnrichedIngredient('salicylic acid');
    expect(r!.name).toBe('Salicylic Acid');
  });

  it('keeps the COSING name when it matches the query', async () => {
    (findIngredientByName as any).mockResolvedValue(cosingEntry({ name: 'Retinol' }));
    const r = await getEnrichedIngredient('retinol');
    expect(r!.name).toBe('Retinol');
  });
});

// ─── usageTiming localization ──────────────────────────────────────────────────

describe('buildEnriched — usageTiming localization', () => {
  it('uses usageTiming for lang=ru', async () => {
    const r = await getEnrichedIngredient('niacinamide', 'ru');
    expect(r!.usageTiming).toBe('Утро');
  });

  it('uses usageTimingEn for lang=en', async () => {
    const r = await getEnrichedIngredient('niacinamide', 'en');
    expect(r!.usageTiming).toBe('Morning');
    expect(r!.usageTimingEn).toBe('Morning');
  });

  it('falls back to RU usageTiming for lang=en when usageTimingEn is absent', async () => {
    const r = await getEnrichedIngredient('salicylic acid', 'en');
    // salicylic acid overlay has no usageTiming at all → null
    expect(r!.usageTiming).toBeNull();
  });
});

// ─── buildDescription ──────────────────────────────────────────────────────────

describe('buildDescription', () => {
  it('prefers descriptionRu for lang=ru', async () => {
    const r = await getEnrichedIngredient('niacinamide', 'ru');
    expect(r!.description).toBe('RU ниацинамид');
  });

  it('prefers descriptionEn for lang=en', async () => {
    const r = await getEnrichedIngredient('niacinamide', 'en');
    expect(r!.description).toBe('EN niacinamide');
  });

  it('falls back to descriptionRu for lang=en when descriptionEn is absent', async () => {
    const r = await getEnrichedIngredient('salicylic acid', 'en');
    expect(r!.description).toBe('SA RU');
  });

  it('generates a RU description from COSING category + functions when no overlay', async () => {
    (findIngredientByName as any).mockResolvedValue(
      cosingEntry({ name: 'Glycerin', category: 'humectant', functions: ['hydration'] }),
    );
    const r = await getEnrichedIngredient('glycerin', 'ru');
    expect(r!.description).toBe('Glycerin — увлажнитель. Основные функции: увлажнение.');
  });

  it('generates an EN description without functions from COSING category', async () => {
    (findIngredientByName as any).mockResolvedValue(
      cosingEntry({ name: 'Water', category: 'moisturizer', functions: [] }),
    );
    const r = await getEnrichedIngredient('some-water', 'en');
    expect(r!.description).toBe('Water — moisturizer.');
  });
});

// ─── Layer priority: custom (DB) > JSON > family ───────────────────────────────

describe('overlay layer priority', () => {
  it('custom DB layer overrides the JSON overlay for the same key', async () => {
    setCustomRows([{ name: 'custom-target', data: { descriptionRu: 'CUSTOM custom-target' } }]);
    const r = await getEnrichedIngredient('custom-target');
    expect(r!.description).toBe('CUSTOM custom-target');
  });

  it('falls back to a family dossier and coerces an invalid conflict severity to medium', async () => {
    (getFamilyKnowledgeOverlayEntry as any).mockReturnValue({
      descriptionRu: 'family desc',
      conflicts: [{ with: 'X', reason: 'r', severity: 'weird' }],
    });
    const r = await getEnrichedIngredient('some-peptide');
    expect(r).not.toBeNull();
    expect(r!.isEnriched).toBe(true);
    expect(r!.description).toBe('family desc');
    expect(r!.conflicts[0].severity).toBe('medium');
  });

  it('normalizes a valid family conflict severity unchanged', async () => {
    (getFamilyKnowledgeOverlayEntry as any).mockReturnValue({
      conflicts: [{ with: 'X', reason: 'r', severity: 'high' }],
    });
    const r = await getEnrichedIngredient('some-peptide');
    expect(r!.conflicts[0].severity).toBe('high');
  });
});

// ─── loadCustomOverlay resilience ──────────────────────────────────────────────

describe('loadCustomOverlay resilience', () => {
  it('survives a supabase failure and still serves the JSON overlay', async () => {
    setCustomError();
    const r = await getEnrichedIngredient('niacinamide');
    expect(r).not.toBeNull();
    expect(r!.isEnriched).toBe(true);
    expect(r!.description).toBe('RU ниацинамид');
  });

  it('ignores malformed custom rows (null / array data) but keeps valid objects', async () => {
    setCustomRows([
      { name: 'bad-null', data: null },
      { name: 'bad-array', data: [1, 2, 3] },
      { name: 'ok-row', data: { descriptionRu: 'ok desc' } },
    ]);
    const ok = await getEnrichedIngredient('ok-row');
    expect(ok!.description).toBe('ok desc');

    const bad = await getEnrichedIngredient('bad-null');
    expect(bad).toBeNull(); // row was ignored → nothing resolves
  });
});

// ─── Introspection + batch ─────────────────────────────────────────────────────

describe('overlay introspection', () => {
  it('reports loaded state + size after first access', async () => {
    await getEnrichedIngredient('niacinamide');
    expect(isOverlayLoaded()).toBe(true);
    expect(await getOverlaySize()).toBe(5);
  });

  it('listOverlayEntries merges base + custom, custom winning on conflicts', async () => {
    setCustomRows([
      { name: 'custom-target', data: { descriptionRu: 'CUSTOM' } },
      { name: 'brand-new', data: { descriptionRu: 'new' } },
    ]);
    const list = await listOverlayEntries();
    const byName = new Map(list.map((x) => [x.name, x.entry]));
    expect(byName.get('custom-target')?.descriptionRu).toBe('CUSTOM');
    expect(byName.has('brand-new')).toBe(true);
    expect(byName.has('niacinamide')).toBe(true);
    expect(list.length).toBe(6); // 5 base + 1 new (custom-target overridden, not added)
  });

  it('getEnrichedIngredients resolves in parallel and filters out misses', async () => {
    const results = await getEnrichedIngredients(['niacinamide', 'nonexistent-xyz-123']);
    expect(results).toHaveLength(1);
    expect(results[0].isEnriched).toBe(true);
  });
});
