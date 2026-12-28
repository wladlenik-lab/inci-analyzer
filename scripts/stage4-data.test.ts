import { describe, expect, it } from 'vitest';
import compiled from '../src/data/cosing-compiled.json';
import regulation from '../src/data/eu-cosmetic-regulation.json';
import allergens from '../src/data/fragrance-allergens.json';
import { isProhibitedName } from '../src/data/prohibitedSubstances';
import { isUvFilterIdentity } from '../src/data/uvRegistry';

type CompactEntry = {
  n: string;
  a?: string[];
  c: string;
  ca?: string[];
  ec?: string[];
  v?: Array<{ a: string; r: string; m: string; p: string; c: string }>;
  g: boolean | null;
};
type RegulatoryRecord = {
  annex: string;
  referenceNumber: string;
  chemicalName: string;
  commonIngredientName: string;
  identifiedIngredients: string[];
  casNumbers: string[];
  ecNumbers: string[];
  maximumConcentration: string;
  productTypes: string;
};

const entries = compiled as CompactEntry[];
const records = (regulation as { records: RegulatoryRecord[] }).records;
const allergenData = allergens as {
  records: Array<{ labelNames: string[]; casNumbers: string[]; annexReference: string }>;
  legacyRecords: Array<{ legacyName: string; currentInciName: string; status: string; annex: string; annexReference: string }>;
};

const targetRows: Array<{ name: string; annex: string; reference: string }> = [
  { name: 'Atranol', annex: 'II', reference: '1381' },
  { name: 'Chloroatranol', annex: 'II', reference: '1382' },
  { name: 'Benzylparaben', annex: 'II', reference: '1377' },
  { name: 'Cyclotetrasiloxane', annex: 'II', reference: '1388' },
  { name: 'Hydroquinone', annex: 'II', reference: '1339' },
  { name: 'Butylphenyl Methylpropional', annex: 'II', reference: '1666' },
  { name: 'Hydroxyisohexyl 3-Cyclohexene Carboxaldehyde', annex: 'II', reference: '1380' },
  { name: 'Benzoyl Peroxide', annex: 'III', reference: '94' },
  { name: 'Retinol', annex: 'III', reference: '376' },
  { name: 'Retinyl Acetate', annex: 'III', reference: '376' },
  { name: 'Retinyl Palmitate', annex: 'III', reference: '376' },
  { name: 'Kojic Acid', annex: 'III', reference: '375' },
  { name: 'Salicylic Acid', annex: 'III', reference: '98' },
  { name: 'Homosalate', annex: 'VI', reference: '3' },
  { name: 'Benzophenone-3', annex: 'VI', reference: '4' },
  { name: 'Octocrylene', annex: 'VI', reference: '10' },
  { name: 'Titanium Dioxide', annex: 'VI', reference: '27' },
  { name: 'Zinc Oxide', annex: 'VI', reference: '30' },
  { name: 'Phenoxyethanol', annex: 'V', reference: '29' },
  { name: 'Methylisothiazolinone', annex: 'V', reference: '57' },
  { name: 'Methylchloroisothiazolinone', annex: 'V', reference: '39' },
  { name: 'Methylparaben', annex: 'V', reference: '12' },
];

function normalizedName(value: string): string {
  return value.trim().toLowerCase().replace(/\.+$/, '');
}

describe('Stage 4 compiled regulatory data', () => {
  it('contains all 22 named official regulatory targets', () => {
    expect(targetRows).toHaveLength(22);
    for (const target of targetRows) {
      const source = records.find(
        (record) => record.annex === target.annex && record.referenceNumber === target.reference,
      );
      expect(source, `${target.name} Annex ${target.annex} entry ${target.reference}`).toBeDefined();
      expect(
        [source?.chemicalName, source?.commonIngredientName, ...(source?.identifiedIngredients ?? [])]
          .join(' ')
          .toLowerCase(),
        target.name,
      ).toContain(normalizedName(target.name));

      const compiledEntry = entries.find(
        (entry) =>
          normalizedName(entry.n) === normalizedName(target.name) ||
          (entry.a ?? []).some((alias) => normalizedName(alias) === normalizedName(target.name)),
      );
      if (compiledEntry) {
        expect(
          compiledEntry.v?.some((restriction) => restriction.a === target.annex && restriction.r === target.reference),
          `${target.name} restriction was retained in the compiled entry`,
        ).toBe(true);
      } else if (target.annex === 'II') {
        expect(isProhibitedName(target.name), `${target.name} has an exact Annex II artifact match`).toBe(true);
      } else {
        throw new Error(`${target.name} is absent from both Inventory and compiled regulations`);
      }
    }
  });

  it('has no duplicate normalized INCI rows after compilation', () => {
    const names = entries.map((entry) => normalizedName(entry.n));
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps botanical and UV categories aligned with ingredient identity', () => {
    const animalOrMicrobialOrigin = /\b(?:homo sapiens|human|animal|equine|equus|porcine|sus|bovine|bos|ovine|ovis|cervus|capra hircus|gallus|fish|salmon|gadus|silk|milk|egg|honey|beeswax|royal jelly|abalone|sulculus|haliotis|mollusc|mollusk|caviar|sponge|pearl|conchiolin|placenta|snail|saccharomyces|yeast|lactobacillus|bifida)\b/i;
    expect(entries.filter((entry) => entry.c === 'botanical' && animalOrMicrobialOrigin.test(entry.n))).toEqual([]);
    for (const entry of entries.filter((item) => item.c === 'uv_filter')) {
      expect(isUvFilterIdentity(entry.n, entry.ca), entry.n).toBe(true);
      const hasCurrentAnnexVI = entry.v?.some((restriction) => restriction.a === 'VI');
      expect(hasCurrentAnnexVI || isProhibitedName(entry.n, entry.ca), entry.n).toBe(true);
    }
  });

  it('ships 80+ fragrance-allergen label rows and restores 3 legacy names', () => {
    const distinctNames = new Set(allergenData.records.flatMap((record) => record.labelNames.map(normalizedName)));
    expect(allergenData.records.length).toBeGreaterThanOrEqual(80);
    expect(distinctNames.size).toBeGreaterThanOrEqual(80);
    expect(allergenData.legacyRecords).toHaveLength(3);
    expect(allergenData.legacyRecords.map((record) => record.legacyName)).toEqual([
      'OAK MOSS EXTRACT',
      'TREE MOSS EXTRACT',
      'BUTYLPHENYL METHYLPROPIONAL',
    ]);
    const knownNames = new Set([
      ...allergenData.records.flatMap((record) => record.labelNames.map(normalizedName)),
      ...allergenData.legacyRecords.map((record) => normalizedName(record.legacyName)),
    ]);
    const knownCas = new Set([
      ...allergenData.records.flatMap((record) => record.casNumbers),
      ...allergenData.legacyRecords.flatMap((record) => {
        const source = records.find(
          (item) => item.annex === record.annex && item.referenceNumber === record.annexReference,
        );
        return source?.casNumbers ?? [];
      }),
    ]);
    for (const entry of entries.filter((item) => item.g)) {
      expect(
        knownNames.has(normalizedName(entry.n)) ||
          (entry.a ?? []).some((alias) => knownNames.has(normalizedName(alias))) ||
          (entry.ca ?? []).some((cas) => knownCas.has(cas)),
        entry.n,
      ).toBe(true);
    }
  });

  it('preserves numeric and CAS/EC restriction data from official exports', () => {
    const homosalate = entries.find((entry) => normalizedName(entry.n) === 'homosalate');
    const limit = homosalate?.v?.find((restriction) => restriction.a === 'VI' && restriction.r === '3');
    expect(homosalate?.ca).toContain('118-56-9');
    expect(homosalate?.ec).toContain('204-260-8');
    expect(limit?.m).toBe('7,34 %');
    expect(limit?.p).toContain('Face products');
    expect(limit?.p).toContain('propellent spray');
  });
});
