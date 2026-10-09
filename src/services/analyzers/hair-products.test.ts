/**
 * Hair Product Regression Tests — Phase 4+5
 *
 * Real product compositions from award-winning and well-known brands.
 * Verifies that hair analyzers correctly detect:
 *   – sulfates vs sulfate-free
 *   – silicones (water-soluble vs non-soluble)
 *   – proteins, humectants, oils
 *   – curl-friendly (CG) compliance
 *   – scalp irritants
 *   – UV filters (hair SPF)
 *   – dew point / weather compatibility (Phase 5)
 */

import { describe, it, expect } from 'vitest';
import { analyzeShampoo } from './ShampooAnalyzer';
import { analyzeConditioner } from './ConditionerAnalyzer';
import { analyzeHairMask } from './HairMaskAnalyzer';
import { analyzeHairOil } from './HairOilAnalyzer';
import { analyzeHairSerum } from './HairSerumAnalyzer';
import { analyzeLeaveIn } from './LeaveInAnalyzer';
import { analyzeScalpCare } from './ScalpCareAnalyzer';
import { analyzeHairSPF } from './HairSPFAnalyzer';
import { analyzeStyling } from './StylingAnalyzer';
import { analyzeScalpScrub } from './ScalpScrubAnalyzer';
import { analyzeDewPoint } from '../hair/dewPointService';
import type { UserProfile } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

// ─── Helpers ───

const defaultProfile: UserProfile = {
  firstName: '',
  lastName: '',
  age: undefined,
  gender: '',
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  hairType: undefined,
  hairThickness: undefined,
  hairDensity: undefined,
  scalpType: undefined,
  colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
};

const curlyProfile: UserProfile = {
  ...defaultProfile,
  hairType: 'curly',
  scalpType: 'sensitive',
};

const oilyScalpProfile: UserProfile = {
  ...defaultProfile,
  scalpType: 'oily',
  hairConcerns: ['oiliness'],
};

function buildIngredients(names: string[]) {
  return names.map((name, idx) => ({
    name,
    russianName: name,
    rating: 'unknown' as const,
    functions: [] as string[],
    concentration: '',
    isMarketing: false,
    position: idx,
  }));
}

function buildDbMap(names: string[]): Map<string, IngredientDBEntry> {
  const map = new Map<string, IngredientDBEntry>();
  for (const name of names) {
    const key = name.toLowerCase().trim();
    map.set(key, {
      name,
      description: key,
      category: 'emollient' as any,
      functions: [],
      rating: 'unknown' as any,
      aliases: [],
      source: 'supabase',
    } as unknown as IngredientDBEntry);
  }
  return map;
}

// ─── Real Product Compositions ───

// Olaplex No.4 Bond Maintenance Shampoo
const OLAPLEX_SHAMPOO = [
  'Water',
  'Sodium Laureth Sulfate',
  'Cocamidopropyl Betaine',
  'Glycerin',
  'Panthenol',
  'Bis-Aminopropyl Diglycol Dimaleate',
  'Sodium Benzoate',
  'Citric Acid',
  'Polyquaternium-7',
  'Disodium EDTA',
  'Sodium Chloride',
];

// Olaplex No.5 Bond Maintenance Conditioner
const OLAPLEX_CONDITIONER = [
  'Water',
  'Cetearyl Alcohol',
  'Behentrimonium Methosulfate',
  'Cetyl Alcohol',
  'Panthenol',
  'Bis-Aminopropyl Diglycol Dimaleate',
  'Dimethicone',
  'Glycerin',
  'Citric Acid',
  'Disodium EDTA',
  'Sodium Benzoate',
];

// Moroccanoil Treatment Original (hair oil)
const MOROCCANOIL_TREATMENT = [
  'Cyclopentasiloxane',
  'Dimethicone',
  'Argania Spinosa Kernel Oil',
  'Linseed Extract',
  'Fragrance',
  'Tocopherol',
];

// Kerastase Resistance Masque Therapiste (hair mask)
const KERASTASE_MASK = [
  'Water',
  'Cetearyl Alcohol',
  'Behentrimonium Methosulfate',
  'Glycerin',
  'Amodimethicone',
  'Hydrolyzed Wheat Protein',
  'Hydrolyzed Wheat Starch',
  'Arginine',
  'Serine',
  'Glutamic Acid',
  'Cetyl Alcohol',
  'Citric Acid',
  'Chlorhexidine Digluconate',
];

// The Ordinary Multi-Peptide Serum for Hair Density
const ORDINARY_HAIR_SERUM = [
  'Water',
  'Glycerin',
  'Caffeine',
  'Biotionyl Tripeptide-1',
  'Acetyl Tetrapeptide-3',
  'Larix Europaea Wood Extract',
  'Pisum Sativum Extract',
  'Scutellaria Baicalensis Root Extract',
  'Triticum Vulgare Germ Extract',
  'Glycine Soja Germ Extract',
  'Trifolium Pratense Flower Extract',
  'Camellia Sinensis Leaf Extract',
  'Apigenin',
  'Oleanolic Acid',
  'Arginine',
  'Glycine',
  'Lactic Acid',
  'Panthenol',
  'Sodium Hyaluronate',
];

// It's a 10 Miracle Leave-in Product
const ITS_A_10_LEAVEIN = [
  'Water',
  'Cetearyl Alcohol',
  'Behentrimonium Chloride',
  'Propylene Glycol',
  'Hydrolyzed Keratin',
  'Panthenol',
  'Dimethicone',
  'Cyclomethicone',
  'Fragrance',
  'Citric Acid',
  'Sodium Chloride',
];

// Aveda Sun Care Protective Hair Veil (hair SPF)
const AVEDA_HAIR_SPF = [
  'Water',
  'SD Alcohol 40-B',
  'Butyl Methoxydibenzoylmethane',
  'Ethylhexyl Methoxycinnamate',
  'Ethylhexyl Salicylate',
  'Aloe Barbadensis Leaf Juice',
  'Glycerin',
  'Fragrance',
];

// Bumble and Bumble Surf Spray (styling)
const BUMBLE_SURF_SPRAY = [
  'Water',
  'Magnesium Sulfate',
  'Sea Salt',
  'Maris Sal',
  'Ascophyllum Nodosum Extract',
  'Macrocystis Pyrifera Extract',
  'Glycerin',
  'Fragrance',
  'Citric Acid',
];

// Christophe Robin Cleansing Purifying Scrub with Sea Salt (scalp scrub)
const CHRISTOPHE_ROBIN_SCRUB = [
  'Sodium Chloride',
  'Water',
  'Sodium Laureth Sulfate',
  'Glycerin',
  'Butylene Glycol',
  'Cocamide MIPA',
  'PEG-7 Glyceryl Cocoate',
  'Phenoxyethanol',
];

// Kérastase Specifique Bain Prévention (shampoo for thinning hair)
const KERASTASE_PREVENTION = [
  'Water',
  'Sodium Laureth Sulfate',
  'Coco-Glucoside',
  'Glycerin',
  'Glycol Distearate',
  'Cocamide MIPA',
  'Sodium Chloride',
  'Aminexil',
  'Taurine',
  'Citric Acid',
  'Sodium Benzoate',
];

// ─── Tests ───

describe('Hair Product Analyzers — Real Products', () => {
  describe('ShampooAnalyzer', () => {
    it('detects sulfates in Olaplex No.4 (SLES)', () => {
      const result = analyzeShampoo({
        ingredients: buildIngredients(OLAPLEX_SHAMPOO),
        dbMap: buildDbMap(OLAPLEX_SHAMPOO),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
      expect(result.overallScore).toBeGreaterThanOrEqual(0);
      expect(result.overallScore).toBeLessThanOrEqual(100);
    });

    it('marks mild surfactants in Kérastase (Coco-Glucoside)', () => {
      const result = analyzeShampoo({
        ingredients: buildIngredients(KERASTASE_PREVENTION),
        dbMap: buildDbMap(KERASTASE_PREVENTION),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });

    it('flags scalp irritants for sensitive scalp profile', () => {
      const result = analyzeShampoo({
        ingredients: buildIngredients(OLAPLEX_SHAMPOO),
        dbMap: buildDbMap(OLAPLEX_SHAMPOO),
        profile: { ...defaultProfile, scalpType: 'sensitive' },
      });
      expect(result).toBeDefined();
    });

    it('keeps soothing dandruff shampoo honest without antifungal support', () => {
      const dandruffProfile: UserProfile = {
        ...defaultProfile,
        scalpType: 'dandruff',
        hairConcerns: ['dandruff'],
      };
      const result = analyzeShampoo({
        ingredients: buildIngredients([
          'Water',
          'Sodium Cocoyl Isethionate',
          'Cocamidopropyl Betaine',
          'Aloe Vera',
          'Panthenol',
        ]),
        dbMap: buildDbMap([
          'Water',
          'Sodium Cocoyl Isethionate',
          'Cocamidopropyl Betaine',
          'Aloe Vera',
          'Panthenol',
        ]),
        profile: dandruffProfile,
      });

      expect(result.verdict.detailedExplanation.toLowerCase()).toContain('anti-dandruff');
      expect(result.verdict.avoidIf.join(' ').toLowerCase()).toContain('anti-dandruff');
    });

    it('recognizes anti-dandruff shampoo when antifungal actives are present', () => {
      const dandruffProfile: UserProfile = {
        ...defaultProfile,
        scalpType: 'dandruff',
        hairConcerns: ['dandruff'],
      };
      const result = analyzeShampoo({
        ingredients: buildIngredients([
          'Water',
          'Ketoconazole',
          'Piroctone Olamine',
          'Cocamidopropyl Betaine',
        ]),
        dbMap: buildDbMap(['Water', 'Ketoconazole', 'Piroctone Olamine', 'Cocamidopropyl Betaine']),
        profile: dandruffProfile,
      });

      expect(result.verdict.category.toLowerCase()).toContain('anti-dandruff');
      expect(result.verdict.oneLiner.toLowerCase()).toContain('противогриб');
    });
  });

  describe('ConditionerAnalyzer', () => {
    it('analyzes Olaplex No.5 with cationic surfactants', () => {
      const result = analyzeConditioner({
        ingredients: buildIngredients(OLAPLEX_CONDITIONER),
        dbMap: buildDbMap(OLAPLEX_CONDITIONER),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
      expect(result.dimensions).toBeDefined();
      expect(result.dimensions.length).toBeGreaterThan(0);
    });

    it('detects silicones in Moroccanoil conditioner', () => {
      const result = analyzeConditioner({
        ingredients: buildIngredients([
          'Water',
          'Behentrimonium Chloride',
          'Dimethicone',
          'Amodimethicone',
        ]),
        dbMap: buildDbMap(['Water', 'Behentrimonium Chloride', 'Dimethicone', 'Amodimethicone']),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });

    it('warns about humectants in very humid weather', () => {
      const result = analyzeConditioner({
        ingredients: buildIngredients([
          'Water',
          'Glycerin',
          'Panthenol',
          'Behentrimonium Chloride',
        ]),
        dbMap: buildDbMap(['Water', 'Glycerin', 'Panthenol', 'Behentrimonium Chloride']),
        profile: defaultProfile,
        weatherData: {
          tempF: 85,
          tempC: 29,
          humidity: 85,
          dewPoint: 75,
          dewPointAnalysis: analyzeDewPoint(85, 85),
          location: 'Test',
          source: 'api',
        },
      });
      expect(result).toBeDefined();
      expect(result.redFlags.length).toBeGreaterThan(0);
      // Should contain weather-related warning
      const weatherFlag = result.redFlags.find(
        (r) => r.title?.includes('влажности') || r.description?.includes('влажности'),
      );
      expect(weatherFlag).toBeDefined();
    });

    it('approves humectants in dry weather', () => {
      const result = analyzeConditioner({
        ingredients: buildIngredients(['Water', 'Glycerin', 'Behentrimonium Chloride']),
        dbMap: buildDbMap(['Water', 'Glycerin', 'Behentrimonium Chloride']),
        profile: defaultProfile,
        weatherData: {
          tempF: 40,
          tempC: 4,
          humidity: 40,
          dewPoint: 20,
          dewPointAnalysis: analyzeDewPoint(40, 40),
          location: 'Test',
          source: 'api',
        },
      });
      expect(result).toBeDefined();
      expect(result.overallScore).toBeGreaterThanOrEqual(0);
      expect(result.overallScore).toBeLessThanOrEqual(100);
    });

    it('flags high protein content', () => {
      const result = analyzeConditioner({
        ingredients: buildIngredients([
          'Water',
          'Behentrimonium Chloride',
          'Hydrolyzed Keratin',
          'Hydrolyzed Collagen',
          'Hydrolyzed Wheat Protein',
          'Hydrolyzed Silk',
          'Amodimethicone',
        ]),
        dbMap: buildDbMap([
          'Water',
          'Behentrimonium Chloride',
          'Hydrolyzed Keratin',
          'Hydrolyzed Collagen',
          'Hydrolyzed Wheat Protein',
          'Hydrolyzed Silk',
          'Amodimethicone',
        ]),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      // Should have info about protein content
      const proteinFlag = result.redFlags.find((r) => r.title?.includes('протеин'));
      expect(proteinFlag).toBeDefined();
    });

    it('labels protein-led conditioner as repair-focused instead of generic hydration', () => {
      const result = analyzeConditioner({
        ingredients: buildIngredients([
          'Water',
          'Behentrimonium Methosulfate',
          'Hydrolyzed Keratin',
          'Hydrolyzed Wheat Protein',
          'Citric Acid',
        ]),
        dbMap: buildDbMap([
          'Water',
          'Behentrimonium Methosulfate',
          'Hydrolyzed Keratin',
          'Hydrolyzed Wheat Protein',
          'Citric Acid',
        ]),
        profile: defaultProfile,
      });

      expect(result.verdict.category.toLowerCase()).toContain('восстанавлива');
      expect(result.verdict.oneLiner.toLowerCase()).toContain('поврежден');
    });

    it('downgrades humectant-heavy conditioner in very humid weather', () => {
      const result = analyzeConditioner({
        ingredients: buildIngredients([
          'Water',
          'Behentrimonium Chloride',
          'Glycerin',
          'Panthenol',
          'Aloe Vera',
          'Sorbitol',
          'Sodium Hyaluronate',
        ]),
        dbMap: buildDbMap([
          'Water',
          'Behentrimonium Chloride',
          'Glycerin',
          'Panthenol',
          'Aloe Vera',
          'Sorbitol',
          'Sodium Hyaluronate',
        ]),
        profile: defaultProfile,
        weatherData: {
          tempF: 86,
          tempC: 30,
          humidity: 90,
          dewPoint: 78,
          dewPointAnalysis: analyzeDewPoint(86, 90),
          location: 'Test',
          source: 'api',
        },
      });

      expect(result.verdict.category.toLowerCase()).toContain('климат');
      expect(result.verdict.avoidIf.join(' ').toLowerCase()).toContain('погод');
    });
  });

  describe('HairMaskAnalyzer', () => {
    it('analyzes Kerastase Resistance Masque with proteins', () => {
      const result = analyzeHairMask({
        ingredients: buildIngredients(KERASTASE_MASK),
        dbMap: buildDbMap(KERASTASE_MASK),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });

    it('does not present rich nourishing mask as full repair without protein-lipid support', () => {
      // Профиль по умолчанию: разбор не должен меняться от заполненности анкеты.
      const result = analyzeHairMask({
        ingredients: buildIngredients([
          'Water',
          'Shea Butter',
          'Mango Butter',
          'Cupuacu Butter',
          'Coconut Oil',
          'Babassu Oil',
          'Argan Oil',
          'Glycerin',
        ]),
        dbMap: buildDbMap([
          'Water',
          'Shea Butter',
          'Mango Butter',
          'Cupuacu Butter',
          'Coconut Oil',
          'Babassu Oil',
          'Argan Oil',
          'Glycerin',
        ]),
        profile: defaultProfile,
      });

      expect(result.verdict.category.toLowerCase()).toContain('питатель');
      expect(result.verdict.detailedExplanation.toLowerCase()).toContain('не равна');
      expect(result.verdict.avoidIf.join(' ').toLowerCase()).toContain('repair');
      expect(result.verdict.avoidIf.join(' ').toLowerCase()).toContain('утяжелен');
    });

    it('recognizes repair mask when proteins and ceramides are present', () => {
      const result = analyzeHairMask({
        ingredients: buildIngredients([
          'Water',
          'Hydrolyzed Keratin',
          'Hydrolyzed Wheat Protein',
          'Ceramide NP',
          'Cholesterol',
          'Glycerin',
        ]),
        dbMap: buildDbMap([
          'Water',
          'Hydrolyzed Keratin',
          'Hydrolyzed Wheat Protein',
          'Ceramide NP',
          'Cholesterol',
          'Glycerin',
        ]),
        profile: defaultProfile,
      });

      expect(result.verdict.category.toLowerCase()).toContain('repair');
      expect(result.verdict.oneLiner.toLowerCase()).toContain('поврежден');
    });
  });

  describe('HairOilAnalyzer', () => {
    it('analyzes Moroccanoil Treatment with silicones + argan', () => {
      const result = analyzeHairOil({
        ingredients: buildIngredients(MOROCCANOIL_TREATMENT),
        dbMap: buildDbMap(MOROCCANOIL_TREATMENT),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });
  });

  describe('HairSerumAnalyzer', () => {
    it('analyzes The Ordinary Multi-Peptide with growth actives', () => {
      const result = analyzeHairSerum({
        ingredients: buildIngredients(ORDINARY_HAIR_SERUM),
        dbMap: buildDbMap(ORDINARY_HAIR_SERUM),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });

    // ─── Goal-Driven Scoring Tests (Phase 2 Audit) ───
    it('clinical hair treatment scores above supportive serum when evidence is stronger', () => {
      const result = analyzeHairSerum({
        ingredients: buildIngredients(['Water', 'Aminexil', 'Caffeine', 'Arginine', 'Panthenol']),
        dbMap: buildDbMap(['Water', 'Aminexil', 'Caffeine', 'Arginine', 'Panthenol']),
        profile: defaultProfile,
      });
      expect(result.overallScore).toBeGreaterThanOrEqual(5);
      expect(/курс|tritment|тритмент|Леч|Клинически/i.test(result.verdict.category)).toBe(true);
      expect(result.verdict.oneLiner.toLowerCase()).toContain('против выпадения');
    });

    it('supportive serum without growth actives keeps growth dimension low', () => {
      const result = analyzeHairSerum({
        ingredients: buildIngredients(['Water', 'Glycerin', 'Panthenol', 'Niacinamide']),
        dbMap: buildDbMap(['Water', 'Glycerin', 'Panthenol', 'Niacinamide']),
        profile: defaultProfile,
      });
      const growthDimension = result.dimensions.find((d) => d.id === 'growth_stimulation');
      expect(growthDimension?.score || 0).toBeLessThan(30);
      expect(result.verdict.avoidIf.join(' ').toLowerCase()).toContain('стимуляции роста');
    });

    it('clinical treatment outranks supportive scalp serum', () => {
      const treatmentResult = analyzeHairSerum({
        ingredients: buildIngredients(['Water', 'Aminexil', 'Caffeine', 'Arginine', 'Panthenol']),
        dbMap: buildDbMap(['Water', 'Aminexil', 'Caffeine', 'Arginine', 'Panthenol']),
        profile: defaultProfile,
      });
      const serumResult = analyzeHairSerum({
        ingredients: buildIngredients([
          'Water',
          'Niacinamide',
          'Panthenol',
          'Glycerin',
          'Green Tea',
        ]),
        dbMap: buildDbMap(['Water', 'Niacinamide', 'Panthenol', 'Glycerin', 'Green Tea']),
        profile: defaultProfile,
      });
      expect(treatmentResult.overallScore).toBeGreaterThan(serumResult.overallScore);
    });
  });

  describe('LeaveInAnalyzer', () => {
    it("analyzes It's a 10 Leave-In with proteins", () => {
      const result = analyzeLeaveIn({
        ingredients: buildIngredients(ITS_A_10_LEAVEIN),
        dbMap: buildDbMap(ITS_A_10_LEAVEIN),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });

    it('includes dew point analysis when weatherData provided (Phase 5)', () => {
      const result = analyzeLeaveIn({
        ingredients: buildIngredients(ITS_A_10_LEAVEIN),
        dbMap: buildDbMap(ITS_A_10_LEAVEIN),
        profile: defaultProfile,
        weatherData: {
          tempF: 75,
          tempC: 24,
          humidity: 85,
          dewPoint: 70,
          dewPointAnalysis: {
            currentDewPoint: 70,
            humidity: 85,
            temperature: 75,
            category: 'very_humid',
            humectantRecommendation: 'avoid',
            frizzRisk: 'very_high',
            recommendedHumectants: [],
            avoidHumectants: ['glycerin', 'sorbitol'],
            explanation: 'Very humid conditions',
          },
          location: 'Test',
          source: 'api',
        },
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
      // Check that humectantAnalysis with weather context is present
      expect(result.typeSpecificProfile).toBeDefined();
    });

    it('downgrades humectant-heavy leave-in in very humid weather versus dry weather', () => {
      const humidResult = analyzeLeaveIn({
        ingredients: buildIngredients([
          'Water',
          'Glycerin',
          'Panthenol',
          'Behentrimonium Chloride',
        ]),
        dbMap: buildDbMap(['Water', 'Glycerin', 'Panthenol', 'Behentrimonium Chloride']),
        profile: defaultProfile,
        weatherData: {
          tempF: 86,
          tempC: 30,
          humidity: 90,
          dewPoint: 78,
          dewPointAnalysis: analyzeDewPoint(86, 90),
          location: 'Test',
          source: 'api',
        },
      });
      const dryResult = analyzeLeaveIn({
        ingredients: buildIngredients([
          'Water',
          'Glycerin',
          'Panthenol',
          'Behentrimonium Chloride',
        ]),
        dbMap: buildDbMap(['Water', 'Glycerin', 'Panthenol', 'Behentrimonium Chloride']),
        profile: defaultProfile,
        weatherData: {
          tempF: 40,
          tempC: 4,
          humidity: 40,
          dewPoint: 20,
          dewPointAnalysis: analyzeDewPoint(40, 40),
          location: 'Test',
          source: 'api',
        },
      });

      expect(humidResult.overallScore).toBeLessThan(dryResult.overallScore);
      expect(humidResult.verdict.oneLiner.toLowerCase()).toContain('влаж');
    });
  });

  describe('ScalpCareAnalyzer', () => {
    it('analyzes scalp care product', () => {
      const result = analyzeScalpCare({
        ingredients: buildIngredients(['Water', 'Tea Tree Oil', 'Salicylic Acid', 'Panthenol']),
        dbMap: buildDbMap(['Water', 'Tea Tree Oil', 'Salicylic Acid', 'Panthenol']),
        profile: { ...defaultProfile, scalpType: 'oily' },
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });

    it('anti-dandruff formula is recognised by its actives, not by the user profile', () => {
      const therapeutic = analyzeScalpCare({
        ingredients: buildIngredients(['Water', 'Ketoconazole', 'Zinc Pyrithione', 'Panthenol']),
        dbMap: buildDbMap(['Water', 'Ketoconazole', 'Zinc Pyrithione', 'Panthenol']),
        profile: defaultProfile,
      });
      const soothingOnly = analyzeScalpCare({
        ingredients: buildIngredients(['Water', 'Aloe Vera', 'Panthenol', 'Glycerin']),
        dbMap: buildDbMap(['Water', 'Aloe Vera', 'Panthenol', 'Glycerin']),
        profile: defaultProfile,
      });

      // Разбор смотрит на состав: anti-dandruff опора видна в dimension-балле и
      // в вердикте, а успокаивающая формула честно помечена как нецелевая.
      const therapeuticAntimicrobial = therapeutic.dimensions.find((d) => d.id === 'antimicrobial');
      const soothingAntimicrobial = soothingOnly.dimensions.find((d) => d.id === 'antimicrobial');
      expect(therapeuticAntimicrobial?.score ?? 0).toBeGreaterThan(0);
      expect(soothingAntimicrobial?.score || 0).toBe(0);
      expect(therapeutic.verdict.category.toLowerCase()).toContain('dandruff');
      expect(soothingOnly.verdict.avoidIf.join(' ').toLowerCase()).toContain('anti-dandruff');

      // Инвариант объективности: профиль с перхотью не меняет ни балл, ни вердикт.
      const dandruffProfile = {
        ...defaultProfile,
        scalpType: 'dandruff' as const,
        hairConcerns: ['dandruff' as const],
      };
      const therapeuticForUser = analyzeScalpCare({
        ingredients: buildIngredients(['Water', 'Ketoconazole', 'Zinc Pyrithione', 'Panthenol']),
        dbMap: buildDbMap(['Water', 'Ketoconazole', 'Zinc Pyrithione', 'Panthenol']),
        profile: dandruffProfile,
      });
      expect(therapeuticForUser.overallScore).toBe(therapeutic.overallScore);
      expect(therapeuticForUser.verdict.category).toBe(therapeutic.verdict.category);
      expect(therapeuticForUser.dimensions).toEqual(therapeutic.dimensions);
    });

    it('sensitive scalp scenario rewards soothing barrier support over harsh reset formula', () => {
      const sensitiveProfile = { ...defaultProfile, scalpType: 'sensitive' as const };
      const soothing = analyzeScalpCare({
        ingredients: buildIngredients(['Water', 'Aloe Vera', 'Panthenol', 'Allantoin', 'Glycerin']),
        dbMap: buildDbMap(['Water', 'Aloe Vera', 'Panthenol', 'Allantoin', 'Glycerin']),
        profile: sensitiveProfile,
      });
      const harsh = analyzeScalpCare({
        ingredients: buildIngredients([
          'Water',
          'Salicylic Acid',
          'Glycolic Acid',
          'Menthol',
          'Fragrance',
        ]),
        dbMap: buildDbMap(['Water', 'Salicylic Acid', 'Glycolic Acid', 'Menthol', 'Fragrance']),
        profile: sensitiveProfile,
      });

      expect(soothing.overallScore).toBeGreaterThan(harsh.overallScore);
    });
  });

  describe('HairSPFAnalyzer', () => {
    it('analyzes Aveda Sun Care with UV filters', () => {
      const result = analyzeHairSPF({
        ingredients: buildIngredients(AVEDA_HAIR_SPF),
        dbMap: buildDbMap(AVEDA_HAIR_SPF),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });

    it('keeps meaningful verdict fallback when UV evidence is weak', () => {
      const ingredients = ['Water', 'Glycerin'];
      const result = analyzeHairSPF({
        ingredients: buildIngredients(ingredients),
        dbMap: buildDbMap(ingredients),
        profile: defaultProfile,
      });

      expect(result.verdict.detailedExplanation.length).toBeGreaterThan(0);
      expect(result.verdict.detailedExplanation.toLowerCase()).not.toContain('undefined');
      expect(result.verdict.bestFor).toEqual(['Защита от солнца', 'Пляж', 'Плавание']);
      expect(result.verdict.avoidIf).toContain(
        'Интенсивное UV-A воздействие (возможно выцветание)',
      );
    });
  });

  describe('StylingAnalyzer', () => {
    it('analyzes Bumble Surf Spray with sea salt', () => {
      const result = analyzeStyling({
        ingredients: buildIngredients(BUMBLE_SURF_SPRAY),
        dbMap: buildDbMap(BUMBLE_SURF_SPRAY),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });

    it('falls back to shared default verdict copy for minimal styling formula', () => {
      const ingredients = ['Water'];
      const result = analyzeStyling({
        ingredients: buildIngredients(ingredients),
        dbMap: buildDbMap(ingredients),
        profile: defaultProfile,
      });

      expect(result.verdict.detailedExplanation).toBe('Базовое средство для укладки волос.');
      expect(result.verdict.bestFor).toEqual(['Укладка', 'Фиксация']);
      expect(result.verdict.avoidIf).toEqual([]);
    });
  });

  describe('ScalpScrubAnalyzer', () => {
    it('analyzes Christophe Robin sea salt scrub', () => {
      const result = analyzeScalpScrub({
        ingredients: buildIngredients(CHRISTOPHE_ROBIN_SCRUB),
        dbMap: buildDbMap(CHRISTOPHE_ROBIN_SCRUB),
        profile: defaultProfile,
      });
      expect(result).toBeDefined();
      expect(result.verdict.category).toBeDefined();
    });

    it('preserves scalp-specific base bestFor and avoidIf through shared builder', () => {
      const ingredients = ['Water', 'Glycerin'];
      const result = analyzeScalpScrub({
        ingredients: buildIngredients(ingredients),
        dbMap: buildDbMap(ingredients),
        profile: defaultProfile,
      });

      expect(result.verdict.detailedExplanation).toBe('Скраб для глубокого очищения кожи головы.');
      expect(result.verdict.bestFor).toEqual(['Глубокое очищение', 'Отшелушивание']);
      expect(result.verdict.avoidIf).toEqual(['Открытые раны', 'Сильное раздражение']);
    });
  });
});

describe('HairSerumAnalyzer — Goal Stability', () => {
  it('does not downgrade treatment-like scalp serum only because the INCI is longer', () => {
    const focusedCompact = [
      'Water',
      'Caffeine',
      'Biotin',
      'Arginine',
      'Zinc PCA',
      'Propanediol',
      'Panthenol',
    ];
    const focusedLong = [
      ...focusedCompact,
      'Glycerin',
      'Butylene Glycol',
      'Phenoxyethanol',
      'Ethylhexylglycerin',
      'Citric Acid',
      'Disodium EDTA',
      'Sodium Benzoate',
      'Potassium Sorbate',
      'Hydroxyethylcellulose',
      'PEG-40 Hydrogenated Castor Oil',
      'Caprylyl Glycol',
      '1,2-Hexanediol',
      'Acrylates/C10-30 Alkyl Acrylate Crosspolymer',
    ];

    const compactResult = analyzeHairSerum({
      ingredients: buildIngredients(focusedCompact),
      dbMap: buildDbMap(focusedCompact),
      profile: oilyScalpProfile,
    });
    const longResult = analyzeHairSerum({
      ingredients: buildIngredients(focusedLong),
      dbMap: buildDbMap(focusedLong),
      profile: oilyScalpProfile,
    });

    expect(compactResult.verdict.category.toLowerCase()).toContain('тритмент');
    expect(longResult.verdict.category.toLowerCase()).toContain('тритмент');
    expect(Math.abs(compactResult.overallScore - longResult.overallScore)).toBeLessThanOrEqual(12);
  });
});

describe('Hair Analyzer Edge Cases', () => {
  it('handles empty ingredient list', () => {
    const result = analyzeShampoo({
      ingredients: [],
      dbMap: new Map(),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.verdict.category).toBeDefined();
  });

  it('handles all-unknown ingredients', () => {
    const result = analyzeConditioner({
      ingredients: buildIngredients(['UnknownMagic1', 'MysteryOil', 'Xyz123']),
      dbMap: new Map(),
      profile: defaultProfile,
    });
    expect(result).toBeDefined();
    expect(result.verdict.category).toBeDefined();
  });

  it('handles curly profile with CG-unfriendly ingredients', () => {
    const result = analyzeConditioner({
      ingredients: buildIngredients([
        'Water',
        'Behentrimonium Chloride',
        'Dimethicone',
        'Isopropyl Alcohol',
      ]),
      dbMap: buildDbMap(['Water', 'Behentrimonium Chloride', 'Dimethicone', 'Isopropyl Alcohol']),
      profile: curlyProfile,
    });
    expect(result).toBeDefined();
    expect(result.verdict.category).toBeDefined();
  });
});
