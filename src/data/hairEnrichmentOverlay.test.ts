import { describe, it, expect } from 'vitest';
import { applyHairEnrichment } from './hairEnrichmentOverlay';
import type { IngredientDBEntry } from './ingredientsDatabase';

function entry(name: string, aliases: string[] = []): IngredientDBEntry {
  return { name, aliases } as IngredientDBEntry;
}

describe('applyHairEnrichment (Волна 2 — матчинг по алиасам и пунктуации)', () => {
  it('матчит «Alcohol Denat.» с точкой через нормализацию пунктуации', () => {
    const e = entry('Alcohol Denat.');
    applyHairEnrichment([e]);
    expect(e.scalpIrritant).toBe(true);
    expect(e.hairFunctions).toContain('solvent');
  });

  it('матчит каноническое INCI-имя castor oil (Ricinus Communis Seed Oil)', () => {
    const e = entry('Ricinus Communis Seed Oil');
    applyHairEnrichment([e]);
    expect(e.hairFunctions).toContain('sealing_oil');
    expect(e.dhtBlocker).toBe(false);
  });

  it('матчит по алиасу, а не только по каноническому имени (Saw Palmetto)', () => {
    const e = entry('Serenoa Serrulata Fruit Extract', ['Saw Palmetto']);
    applyHairEnrichment([e]);
    expect(e.dhtBlocker).toBe(true);
    expect(e.hairFunctions).toContain('dht_blocking');
  });

  it('матчит канонический дефисный ключ Sodium Coco-Sulfate', () => {
    const e = entry('Sodium Coco-Sulfate');
    applyHairEnrichment([e]);
    expect(e.sulfateFree).toBe(false);
    expect(e.scalpIrritant).toBe(true);
  });

  it('не обогащает ингредиент вне overlay', () => {
    const e = entry('Water');
    applyHairEnrichment([e]);
    expect(e.hairFunctions).toBeUndefined();
  });
});
