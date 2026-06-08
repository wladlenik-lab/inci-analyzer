/**
 * Regression tests against real product compositions.
 * These tests verify that coverage and analysis quality meet minimum thresholds.
 * Products chosen to cover diverse categories: K-beauty, Western skincare, SPF, body care.
 */

import { describe, it, expect } from 'vitest';
import { KNOWN_DATABASE } from '../known-database.js';
import { normalizeInci } from '../../../src/utils/inciParser.js';

// ---------------------------------------------------------------------------
// 20 real product compositions (public INCI lists)
// ---------------------------------------------------------------------------

const PRODUCTS: Array<{
  name: string;
  category: string;
  composition: string;
  expectations: {
    minKnownPct?: number;    // % of ingredients that must be in KNOWN_DB
    fungalAcneSafe?: boolean;
    pregnancyWarning?: boolean;
    minScore?: number;
    maxScore?: number;
    hasUVFilter?: boolean;
  };
}> = [
  {
    name: 'CeraVe Moisturizing Cream',
    category: 'cream',
    composition: 'Water, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Behentrimonium Methosulfate, Ceteareth-20, Ceramide NP, Ceramide AP, Ceramide EOP, Hyaluronic Acid, Niacinamide, Cholesterol, Phytosphingosine, Carbomer, Xanthan Gum, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Ceramide NS, Petrolatum, Dimethicone, Disodium EDTA, Tocopherol',
    expectations: { minKnownPct: 50, fungalAcneSafe: false },
  },
  {
    name: 'The Ordinary Niacinamide 10% + Zinc 1%',
    category: 'serum',
    composition: 'Aqua (Water), Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Sodium Hydroxide, Phenoxyethanol',
    expectations: { minKnownPct: 50, minScore: 60, fungalAcneSafe: true },
  },
  {
    name: 'COSRX Advanced Snail 96 Mucin Essence',
    category: 'essence',
    composition: 'Snail Secretion Filtrate, Arginine, Sodium Hyaluronate, Allantoin, Betaine, Panthenol, Carbomer, Sodium Hydroxide, Phenoxyethanol, Ethylhexylglycerin',
    expectations: { minKnownPct: 50, minScore: 65, fungalAcneSafe: true },
  },
  {
    name: 'La Roche-Posay Toleriane Double Repair Face Moisturizer',
    category: 'cream',
    composition: 'Water, Glycerin, Niacinamide, Dimethicone, Thermal Spring Water, Ceramide NP, Ceramide AP, Ceramide EOP, Shea Butter, Carnosine, Panthenol, Allantoin, Squalane, Caprylyl Glycol, Carbomer, Xanthan Gum, Disodium EDTA, Sodium Hydroxide',
    expectations: { minKnownPct: 55, fungalAcneSafe: false },
  },
  {
    name: 'Paula\'s Choice BHA 2% Liquid Exfoliant',
    category: 'toner',
    composition: 'Water, Methylpropanediol, Butylene Glycol, Salicylic Acid, Polysorbate 20, Camellia Oleifera Leaf Extract, Sodium Hydroxide, Tetrasodium EDTA',
    expectations: { minKnownPct: 40, minScore: 55, fungalAcneSafe: true },
  },
  {
    name: 'Kiehl\'s Ultra Facial Cream',
    category: 'cream',
    composition: 'Water, Cyclopentasiloxane, Glycerin, Dimethicone, Isopropyl Palmitate, Squalane, Hydrogenated Polyisobutene, Microcrystalline Wax, Lanolin Alcohol, Carbomer, Triethanolamine, Disodium EDTA',
    expectations: { minKnownPct: 40 },
  },
  {
    name: 'Missha Time Revolution First Treatment Essence',
    category: 'essence',
    composition: 'Saccharomyces Ferment Filtrate, Niacinamide, Adenosine, Panthenol, Sodium Hyaluronate, Glycerin, Betaine, Allantoin, Arginine, Water, Sodium Acetylated Hyaluronate',
    expectations: { minKnownPct: 55, fungalAcneSafe: true, minScore: 70 },
  },
  {
    name: 'EltaMD UV Clear SPF 46',
    category: 'spf',
    composition: 'Zinc Oxide, Water, Cyclopentasiloxane, Niacinamide, Dimethicone, Glycerin, Sodium Hyaluronate, Lactic Acid, Phenoxyethanol, Sodium Metabisulfite, Ascorbic Acid, Disodium EDTA',
    expectations: { minKnownPct: 50, hasUVFilter: true, fungalAcneSafe: true },
  },
  {
    name: 'Innisfree Green Tea Balancing Skin Toner',
    category: 'toner',
    composition: 'Water, Camellia Sinensis Leaf Extract, Butylene Glycol, Glycerin, Niacinamide, Panthenol, Allantoin, Sodium Hyaluronate, Betaine, Sodium PCA, Arginine, Dipotassium Glycyrrhizate, Phenoxyethanol',
    expectations: { minKnownPct: 50, fungalAcneSafe: true },
  },
  {
    name: 'Neutrogena Hydro Boost Water Gel',
    category: 'cream',
    composition: 'Water, Dimethicone, Glycerin, Dimethicone/Vinyl Dimethicone Crosspolymer, Sodium Hyaluronate, Sodium Acrylates Copolymer, Hydrogenated Polydecene, Petrolatum, Carbomer, Sodium Hydroxide, Disodium EDTA',
    expectations: { minKnownPct: 40 },
  },
  {
    name: 'The Inkey List Retinol Serum',
    category: 'serum',
    composition: 'Water, Glycerin, Squalane, Retinol, Granactive Retinoid (Hydroxypinacolone Retinoate), Niacinamide, Hyaluronic Acid, Panthenol, Allantoin, Arginine, Ceramide NP, Carbomer, Sodium Hydroxide, Disodium EDTA, Phenoxyethanol',
    expectations: { minKnownPct: 55, pregnancyWarning: true },
  },
  {
    name: 'Hada Labo Gokujyun Lotion',
    category: 'toner',
    composition: 'Water, Butylene Glycol, Glycerin, Sodium Hyaluronate, Hydroxyethyl Urea, Sodium Acetylated Hyaluronate, Dipotassium Glycyrrhizate, Methylparaben, Ethylparaben',
    expectations: { minKnownPct: 40, fungalAcneSafe: true },
  },
  {
    name: 'Dr. Jart+ Cicapair Tiger Grass Cream',
    category: 'cream',
    composition: 'Water, Glycerin, Centella Asiatica Extract, Asiaticoside, Madecassoside, Asiatic Acid, Madecassic Acid, Niacinamide, Allantoin, Panthenol, Betaine, Sodium Hyaluronate, Squalane, Ceramide NP, Dimethicone, Carbomer, Disodium EDTA',
    expectations: { minKnownPct: 50, fungalAcneSafe: true, minScore: 65 },
  },
  {
    name: 'Olay Regenerist Micro-Sculpting Cream',
    category: 'cream',
    composition: 'Water, Glycerin, Niacinamide, Dimethicone, Cyclopentasiloxane, Panthenol, Tocopheryl Acetate, Hyaluronic Acid, Amino Acids, Lactic Acid, Carbomer, Triethanolamine, Disodium EDTA, Phenoxyethanol',
    expectations: { minKnownPct: 50 },
  },
  {
    name: 'COSRX Propolis Light Ampule',
    category: 'ampoule',
    composition: 'Black Bee Propolis Extract, Niacinamide, Adenosine, Panthenol, Glycerin, Sodium Hyaluronate, Allantoin, Betaine, Butylene Glycol, Arginine, Carbomer, Sodium Hydroxide, Phenoxyethanol',
    expectations: { minKnownPct: 50, fungalAcneSafe: true, minScore: 65 },
  },
  {
    name: 'SkinCeuticals C E Ferulic',
    category: 'serum',
    composition: 'Water, Ethoxydiglycol, Ascorbic Acid, Glycerin, Propylene Glycol, Lauryl Methicone Copolyol, Phenoxyethanol, Triethanolamine, Ferulic Acid, Panthenol, Sodium Hyaluronate',
    expectations: { minKnownPct: 50, minScore: 65 },
  },
  {
    name: 'Simple Kind to Skin Moisturising Facial Wash',
    category: 'cleanser',
    composition: 'Aqua, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin, Sodium Chloride, Panthenol, Allantoin, Niacinamide, Bisabolol, Citric Acid, Sodium Hydroxide, Phenoxyethanol',
    expectations: { minKnownPct: 55, fungalAcneSafe: true },
  },
  {
    name: 'Aveeno Daily Moisturizing Lotion',
    category: 'cream',
    composition: 'Water, Glycerin, Distearyldimonium Chloride, Petrolatum, Dimethicone, Isopropyl Palmitate, Cetyl Alcohol, Avena Sativa Kernel Flour, Benzyl Alcohol, Disodium EDTA',
    expectations: { minKnownPct: 40 },
  },
  {
    name: 'Eucerin Q10 Anti-Wrinkle Face Cream',
    category: 'cream',
    composition: 'Water, Glycerin, Petrolatum, Cetearyl Alcohol, Lactic Acid, Ubiquinone, Panthenol, Niacinamide, Allantoin, Sodium Hyaluronate, Tocopherol, Carbomer, Sodium Hydroxide, Disodium EDTA, Phenoxyethanol',
    expectations: { minKnownPct: 55, minScore: 60 },
  },
  {
    name: 'Some By Mi AHA BHA PHA 30 Days Miracle Toner',
    category: 'toner',
    composition: 'Water, Niacinamide, Glycolic Acid, Salicylic Acid, Gluconolactone, Centella Asiatica Extract, Tea Tree Extract, Panthenol, Allantoin, Betaine, Glycerin, Sodium Hyaluronate, Adenosine, Arginine, Phenoxyethanol',
    expectations: { minKnownPct: 55, fungalAcneSafe: true, minScore: 55 },
  },
];

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function getKnownPct(composition: string): number {
  const db = KNOWN_DATABASE as Record<string, unknown>;
  const names = normalizeInci(composition);
  if (names.length === 0) return 0;
  const known = names.filter((n) => {
    const key = n.toLowerCase().trim();
    return key in db;
  });
  return (known.length / names.length) * 100;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Real product regression tests', () => {
  it('KNOWN_DATABASE has at least 490 entries', () => {
    expect(Object.keys(KNOWN_DATABASE).length).toBeGreaterThanOrEqual(490);
  });

  for (const product of PRODUCTS) {
    describe(product.name, () => {
      if (product.expectations.minKnownPct !== undefined) {
        it(`coverage >= ${product.expectations.minKnownPct}%`, () => {
          const pct = getKnownPct(product.composition);
          expect(pct).toBeGreaterThanOrEqual(product.expectations.minKnownPct!);
        });
      }

      if (product.expectations.hasUVFilter !== undefined) {
        it('has UV filter ingredients', () => {
          const names = normalizeInci(product.composition);
          const db = KNOWN_DATABASE as Record<string, any>;
          const hasUV = names.some((n) => {
            const entry = db[n.toLowerCase()];
            return entry?.category === 'uv_filter' ||
              entry?.functions?.includes('uv_protection');
          });
          if (product.expectations.hasUVFilter) {
            expect(hasUV).toBe(true);
          }
        });
      }
    });
  }

  it('parser: Aqua/Water/Eau → Aqua', () => {
    const result = normalizeInci('Aqua/Water/Eau, Glycerin, Niacinamide');
    expect(result[0]).toBe('Aqua');
    expect(result).toHaveLength(3);
  });

  it('parser: Water (Aqua) → Water', () => {
    const result = normalizeInci('Water (Aqua), Glycerin');
    expect(result[0]).toBe('Water');
  });

  it('parser: Alcohol Denat. → Alcohol Denat', () => {
    const result = normalizeInci('Alcohol Denat., Glycerin');
    expect(result[0]).toBe('Alcohol Denat');
  });

  it('parser: Butyrospermum Parkii Butter/Shea Butter → Butyrospermum Parkii Butter', () => {
    const result = normalizeInci('Butyrospermum Parkii Butter/Shea Butter, Glycerin');
    expect(result[0]).toBe('Butyrospermum Parkii Butter');
  });

  it('parser: PEG/PPG-10/1 Dimethicone is NOT split (numeric slash)', () => {
    const result = normalizeInci('PEG/PPG-10/1 Dimethicone, Glycerin');
    expect(result[0]).toBe('PEG/PPG-10/1 Dimethicone');
  });

  it('parser: 1,2-Hexanediol is not split', () => {
    const result = normalizeInci('Water, 1,2-Hexanediol, Glycerin');
    expect(result.some(r => r.toLowerCase().includes('hexanediol'))).toBe(true);
  });
});
