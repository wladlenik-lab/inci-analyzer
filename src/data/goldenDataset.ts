import { Ingredient } from '../types';

export interface GoldenProduct {
  id: string;
  name: string;
  category:
    | 'serum'
    | 'cream'
    | 'cleanser'
    | 'toner'
    | 'mask'
    | 'spf'
    | 'shampoo'
    | 'conditioner'
    | 'hair_mask'
    | 'hair_oil'
    | 'hair_serum'
    | 'leave_in'
    | 'scalp_care'
    | 'hair_spf'
    | 'styling'
    | 'scalp_scrub'
    | 'retinol'
    | 'exfoliant'
    | 'eye_cream'
    | 'face_oil'
    | 'essence'
    | 'spot_treatment';
  ingredients: Partial<Ingredient>[];
  expected: {
    scoreRange: [number, number]; // e.g. [80, 90]
    safetyRange?: [number, number];
    efficacyRange?: [number, number];
    qualityRange?: [number, number];
    keyFindings?: string[]; // Things that MUST be detected (e.g. 'unstable_avobenzone', 'strong_retinol')
    redFlags?: string[]; // Expected red flags
  };
}

/**
 * Ребейс коридоров 2026-10 (11 средств, каждое ровно +1, ширина сохранена).
 * Причина та же, что и в qaProducts.ts: разбор кладёт в `ing.name` имя записи
 * реестра, а скорер/акции ищут по нему же в карте, собранной по введённым
 * именам. Химические синонимы реестра давали ложный штраф «неизвестный
 * ингредиент» и выключали бонус «чистой мягкой формулы». Значения коридоров
 * равны замеру после починки — планка не поднималась как «стало щедрее».
 */
export const GOLDEN_DATASET: GoldenProduct[] = [
  {
    id: 'gd-spf-1',
    name: 'Modern Stable Broad Spectrum SPF',
    category: 'spf',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Tinosorb S' },
      { name: 'Tinosorb M' },
      { name: 'Uvinul A Plus' },
      { name: 'Uvinul T 150' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [7, 10], // Excellent modern filters (bonus compression trims stacked UV bonus)
      keyFindings: ['Широкий спектр', 'Фотостабильная формула'],
    },
  },
  {
    id: 'gd-spf-2',
    name: 'Unstable Avobenzone SPF',
    category: 'spf',
    ingredients: [
      { name: 'Water' },
      { name: 'Avobenzone' },
      { name: 'Homosalate' },
      { name: 'Octisalate' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [4, 6], // Penalized for instability
      redFlags: ['Авобензон без стабилизаторов'],
    },
  },
  {
    id: 'gd-cleanser-1',
    name: 'Harsh Sulfate Cleanser',
    category: 'cleanser',
    ingredients: [
      { name: 'Water' },
      { name: 'Sodium Lauryl Sulfate' },
      { name: 'Sodium Laureth Sulfate' },
      { name: 'Cocamidopropyl Betaine' },
      { name: 'Fragrance' },
      { name: 'Methylisothiazolinone' },
    ],
    expected: {
      scoreRange: [3, 5], // Very harsh
      keyFindings: ['риск пересушивания'],
    },
  },
  {
    id: 'gd-cleanser-2',
    name: 'Gentle Barrier Cleanser',
    category: 'cleanser',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Cocamidopropyl Betaine' },
      { name: 'Sodium Cocoyl Isethionate' },
      { name: 'Ceramide NP' },
      { name: 'Ceramide AP' },
      { name: 'Cholesterol' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 10], // ENG-10: blanket wash-off ×0.82 удалён — мягкая моющая система ценится сама по себе
      keyFindings: ['мягкие пав'],
    },
  },
  {
    id: 'gd-serum-1',
    name: 'Strong Active Serum (Niacinamide + Zinc)',
    category: 'serum',
    ingredients: [
      { name: 'Water' },
      { name: 'Niacinamide' }, // High pos
      { name: 'Pentylene Glycol' },
      { name: 'Zinc PCA' },
      { name: 'Dimethyl Isosorbide' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [8, 10],
      efficacyRange: [8, 10], // High efficacy
      // ENG-13: legacy-дописка «активов в достаточной концентрации» удалена
      // вместе с мёртвой веткой; production-conclusion называет сами активы.
      keyFindings: ['niacinamide'],
    },
  },
  {
    id: 'gd-cream-1',
    name: 'Basic Moisturizer',
    category: 'cream',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Caprylic/Capric Triglyceride' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Dimethicone' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [5, 9], // Solid basic, but nothing mind-blowing, cream analyzer seems to give ~40-50 for basic creams
      efficacyRange: [5, 7],
    },
  },
  // --- RETINOL PRODUCTS ---
  {
    id: 'gd-retinol-1',
    name: 'Gentle Encapsulated Retinol Serum',
    category: 'retinol',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Squalane' },
      { name: 'Caprylic/Capric Triglyceride' },
      { name: 'Retinol' },
      { name: 'Ceramide NP' },
      { name: 'Niacinamide' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [8, 10], // Good, gentle retinol with ceramides
      keyFindings: ['retinol'],
    },
  },
  {
    id: 'gd-retinol-2',
    name: 'Harsh Retinol with Fragrance',
    category: 'retinol',
    ingredients: [
      { name: 'Water' },
      { name: 'Retinol' },
      { name: 'Alcohol Denat' },
      { name: 'Fragrance' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // Adjusted up
      keyFindings: ['retinol'],
    },
  },
  // --- EXFOLIANT PRODUCTS ---
  {
    id: 'gd-exfoliant-1',
    name: 'Gentle Lactic Acid Exfoliant',
    category: 'exfoliant',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Lactic Acid' },
      { name: 'Sodium Hydroxide' },
      { name: 'Panthenol' },
      { name: 'Allantoin' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [8, 10], // Gentle AHA with soothing
      keyFindings: ['кислот(ы)', 'успокаивающих'],
    },
  },
  {
    id: 'gd-exfoliant-2',
    name: 'High Concentration Salicylic Acid',
    category: 'exfoliant',
    ingredients: [
      { name: 'Water' },
      { name: 'Salicylic Acid' },
      { name: 'Alcohol Denat' },
      { name: 'Fragrance' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [3, 5], // Strong but irritating
      keyFindings: [],
    },
  },
  // --- HAIR PRODUCTS ---
  {
    id: 'gd-shampoo-1',
    name: 'Gentle Sulfate-Free Shampoo',
    category: 'shampoo',
    ingredients: [
      { name: 'Water' },
      { name: 'Sodium Cocoyl Isethionate' },
      { name: 'Cocamidopropyl Betaine' },
      { name: 'Glycerin' },
      { name: 'Panthenol' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // Gentle, sulfate-free (wash-off discount)
      keyFindings: ['sulfate-free', 'мягкими пав'],
    },
  },
  {
    id: 'gd-shampoo-2',
    name: 'Harsh Sulfate Shampoo with SLS',
    category: 'shampoo',
    ingredients: [
      { name: 'Water' },
      { name: 'Sodium Lauryl Sulfate' },
      { name: 'Sodium Laureth Sulfate' },
      { name: 'Fragrance' },
      { name: 'Methylisothiazolinone' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [2, 6], // Harsh SLS + wash-off discount
      keyFindings: ['сульфат(ов)'],
    },
  },
  {
    id: 'gd-conditioner-1',
    name: 'Rich Hydrating Conditioner',
    category: 'conditioner',
    ingredients: [
      { name: 'Water' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Behentrimonium Chloride' },
      { name: 'Cetyl Esters' },
      { name: 'Cetyl Alcohol' },
      { name: 'Glycerin' },
      { name: 'Panthenol' },
      { name: 'Argania Spinosa Kernel Oil' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // Good, hydrating conditioner (wash-off discount)
      keyFindings: ['катионных пав'],
    },
  },
  {
    id: 'gd-hair_mask-1',
    name: 'Deep Repair Hair Mask',
    category: 'hair_mask',
    ingredients: [
      { name: 'Water' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Behentrimonium Chloride' },
      { name: 'Shea Butter' },
      { name: 'Cocos Nucifera Oil' },
      { name: 'Hydrolyzed Keratin' },
      { name: 'Panthenol' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // v2 rebasing: rich conditioning formula no longer diluted-penalized
      keyFindings: ['восстанавливающих протеинов'],
    },
  },
  {
    id: 'gd-hair_oil-1',
    name: 'Lightweight Argan Hair Oil',
    category: 'hair_oil',
    ingredients: [
      { name: 'Cyclopentasiloxane' },
      { name: 'Argania Spinosa Kernel Oil' },
      { name: 'Camellia Japonica Seed Oil' },
      { name: 'Tocopherol' },
      { name: 'Fragrance' },
    ],
    expected: {
      scoreRange: [5, 8], // B6 recalibration: argan/camellia now carry real low-comedogenic data → +1
      keyFindings: ['масел защищают и удерживают влагу'],
    },
  },
  {
    id: 'gd-leave_in-1',
    name: 'Leave-In Conditioner with Heat Protectant',
    category: 'leave_in',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Behentrimonium Chloride' },
      { name: 'Panthenol' },
      { name: 'Silicone Quaternium-16' },
      { name: 'Undeceth-11' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [7, 10], // v2 rebasing: heat protectant + conditioning credited
      keyFindings: ['термозащитных агентов'],
    },
  },
  {
    id: 'gd-scalp_care-1',
    name: 'Gentle Scalp Exfoliant with Salicylic Acid',
    category: 'scalp_care',
    ingredients: [
      { name: 'Water' },
      { name: 'Sodium Cocoyl Isethionate' },
      { name: 'Salicylic Acid' },
      { name: 'Niacinamide' },
      { name: 'Panthenol' },
      { name: 'Zinc Pyrithione' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      // ENG-01: Zinc Pyrithione запрещён в ЕС (Annex II, CMR, с 2022) —
      // жёсткий потолок 20 → 2/10. Прежний коридор [3,7] отражал до-запретный
      // cap 35 и похвалу «хорошая формула» рядом с запрещённым веществом.
      scoreRange: [1, 3],
      keyFindings: ['антимикробных агентов'],
    },
  },
  {
    id: 'gd-hair_spf-1',
    name: 'Hair SPF Protection Spray',
    category: 'hair_spf',
    ingredients: [
      { name: 'Water' },
      { name: 'Ethylhexyl Methoxycinnamate' },
      { name: 'Butyl Methoxydibenzoylmethane' },
      { name: 'Glycerin' },
      { name: 'Panthenol' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [5, 8], // Good hair SPF, adjusted
      keyFindings: ['uv-фильтров'],
    },
  },
  {
    id: 'gd-shampoo-3',
    name: 'Harsh Shampoo with Deep Cleansing',
    category: 'shampoo',
    ingredients: [
      { name: 'Water' },
      { name: 'Sodium Laureth Sulfate' },
      { name: 'Sodium Chloride' },
      { name: 'Cocamidopropyl Betaine' },
      { name: 'Fragrance' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [4, 6],
      keyFindings: ['сульфат(ов)'],
    },
  },
  {
    id: 'gd-shampoo-4',
    name: 'Ultra Gentle Co-Wash',
    category: 'shampoo',
    ingredients: [
      { name: 'Water' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Behentrimonium Methosulfate' },
      { name: 'Glycerin' },
      { name: 'Cocamidopropyl Betaine' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // Ultra-gentle co-wash (wash-off discount)
      keyFindings: ['мягкими пав'],
    },
  },
  {
    id: 'gd-conditioner-2',
    name: 'Silicone Heavy Conditioner',
    category: 'conditioner',
    ingredients: [
      { name: 'Water' },
      { name: 'Dimethicone' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Amodimethicone' },
      { name: 'Behentrimonium Chloride' },
      { name: 'Fragrance' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [5, 7],
      keyFindings: ['силикон'],
    },
  },
  {
    id: 'gd-retinol-3',
    name: 'High Strength Pure Retinol',
    category: 'retinol',
    ingredients: [
      { name: 'Water' },
      { name: 'Retinol' }, // Expecting high concentration logic
      { name: 'Caprylic/Capric Triglyceride' },
      { name: 'BHT' },
      { name: 'BHA' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [5, 7], // Strong but needs soothing, BHT/BHA flags
      keyFindings: ['retinol'],
    },
  },
  {
    id: 'gd-exfoliant-3',
    name: 'Harsh Glycolic Acid Peel',
    category: 'exfoliant',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycolic Acid' }, // Needs high conc
      { name: 'Alcohol Denat' },
      { name: 'Sodium Hydroxide' },
      { name: 'Fragrance' },
    ],
    expected: {
      scoreRange: [2, 5], // Harsh, alcohol, fragrance
      keyFindings: ['кислот(ы)'],
    },
  },
  {
    id: 'gd-exfoliant-4',
    name: 'Balanced AHA/BHA Exfoliant',
    category: 'exfoliant',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycolic Acid' },
      { name: 'Salicylic Acid' },
      { name: 'Glycerin' },
      { name: 'Panthenol' },
      { name: 'Sodium Hydroxide' },
      { name: 'Allantoin' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [8, 10], // Well balanced with soothing
      keyFindings: ['кислот(ы)', 'успокаивающих'],
    },
  },
  // --- OTHER FACE PRODUCTS ---
  {
    id: 'gd-eye_cream-1',
    name: 'Gentle Eye Cream with Caffeine',
    category: 'eye_cream',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Caprylic/Capric Triglyceride' },
      { name: 'Caffeine' },
      { name: 'Niacinamide' },
      { name: 'Tocopherol' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [7, 9], // Good gentle eye cream
      keyFindings: ['кофеин', 'пептиды'],
    },
  },
  {
    id: 'gd-face_oil-1',
    name: 'Rosehip + Squalane Face Oil',
    category: 'face_oil',
    ingredients: [
      { name: 'Squalane' },
      { name: 'Rosa Canina Fruit Oil' },
      { name: 'Camellia Japonica Seed Oil' },
      { name: 'Tocopherol' },
      { name: 'Ascorbyl Tetraisopalmitate' },
    ],
    expected: {
      scoreRange: [6, 9], // v2 rebasing: clean oil blend, no penalties
      keyFindings: ['защищен от окисления'],
    },
  },
  {
    id: 'gd-essence-1',
    name: 'Hydrating Hyaluronic Acid Essence',
    category: 'essence',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Sodium Hyaluronate' },
      { name: 'Panthenol' },
      { name: 'Allantoin' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // v2 rebasing
      keyFindings: ['активами'],
    },
  },
  {
    id: 'gd-spot_treatment-1',
    name: 'Spot Treatment with Salicylic Acid',
    category: 'spot_treatment',
    ingredients: [
      { name: 'Water' },
      { name: 'Alcohol Denat' },
      { name: 'Salicylic Acid' },
      { name: 'Zinc Oxide' },
      { name: 'Niacinamide' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      // ENG-10: моно-ZnO теперь даёт частичный UV-бонус (типонезависимо,
      // «один INCI → один балл»), поэтому потолок коридора поднят до 7.
      scoreRange: [3, 7],
      keyFindings: ['salicylic acid'],
    },
  },
  {
    id: 'gd-toner-1',
    name: 'Hydrating Alcohol-Free Toner',
    category: 'toner',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Sodium Hyaluronate' },
      { name: 'Panthenol' },
      { name: 'Allantoin' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // Good hydrating toner, adjusted
      keyFindings: ['тонер для баланса'],
    },
  },
  {
    id: 'gd-mask-1',
    name: 'Hydrating Sheet Mask',
    category: 'mask',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Sodium Hyaluronate' },
      { name: 'Ceramide NP' },
      { name: 'Niacinamide' },
      { name: 'Panthenol' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // Good hydrating mask, adjusted
      keyFindings: ['маска для усиленного ухода'],
    },
  },
  {
    id: 'gd-leave_in-2',
    name: 'Silicone-Free Curly Leave-in',
    category: 'leave_in',
    ingredients: [
      { name: 'Water' },
      { name: 'Aloe Barbadensis Leaf Juice' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Behentrimonium Methosulfate' },
      { name: 'Glycerin' },
      { name: 'Butyrospermum Parkii (Shea) Butter' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // Very good for curly, but may lack heat protection
      keyFindings: [],
    },
  },
  {
    id: 'gd-face_oil-2',
    name: 'Comedogenic Heavy Face Oil',
    category: 'face_oil',
    ingredients: [
      { name: 'Cocos Nucifera (Coconut) Oil' },
      { name: 'Theobroma Cacao (Cocoa) Seed Butter' },
      { name: 'Isopropyl Myristate' },
      { name: 'Fragrance' },
    ],
    expected: {
      scoreRange: [3, 5], // Heavy, comedogenic
      keyFindings: [],
    },
  },
  {
    id: 'gd-serum-2',
    name: 'Basic Hyaluronic Acid Serum',
    category: 'serum',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycerin' },
      { name: 'Sodium Hyaluronate' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [7, 9], // Safe but very basic, not a powerhouse
      keyFindings: [],
    },
  },
  {
    id: 'gd-cleanser-3',
    name: 'Gentle Salicylic Cleanser',
    category: 'cleanser',
    ingredients: [
      { name: 'Water' },
      { name: 'Sodium Cocoyl Isethionate' },
      { name: 'Glycerin' },
      { name: 'Salicylic Acid' },
      { name: 'Ceramide NP' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9], // Effective acne cleanser but gentle
      keyFindings: ['мягких пав'],
    },
  },
  {
    id: 'gd-hair_mask-2',
    name: 'Protein Heavy Mask',
    category: 'hair_mask',
    ingredients: [
      { name: 'Water' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Hydrolyzed Keratin' },
      { name: 'Hydrolyzed Wheat Protein' },
      { name: 'Hydrolyzed Silk' },
      { name: 'Behentrimonium Chloride' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [5, 8], // v2 rebasing: protein+lipid balance credited
      keyFindings: ['протеинов'],
    },
  },
  {
    id: 'gd-spf-3',
    name: 'Mineral SPF 50',
    category: 'spf',
    ingredients: [
      { name: 'Water' },
      { name: 'Zinc Oxide' },
      { name: 'Titanium Dioxide' },
      { name: 'Caprylic/Capric Triglyceride' },
      { name: 'Glycerin' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [8, 10], // Safe mineral SPF
      keyFindings: ['reef-safe'], // Should detect physical filters
    },
  },
  {
    id: 'gd-toner-2',
    name: 'Exfoliating Glycolic Toner',
    category: 'toner',
    ingredients: [
      { name: 'Water' },
      { name: 'Glycolic Acid' },
      { name: 'Glycerin' },
      { name: 'Sodium Hydroxide' },
      { name: 'Panthenol' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [7, 10], // Good exfoliating toner
      keyFindings: [],
    },
  },
  // --- HAIR CARE EXPANSION ---
  {
    id: 'gd-hair_serum-1',
    name: 'Growth-Stimulating Hair Serum with Peptides',
    category: 'hair_serum',
    ingredients: [
      { name: 'Water' },
      { name: 'Propanediol' },
      { name: 'Caffeine' },
      { name: 'Biotinoyl Tripeptide-1' },
      { name: 'Acetyl Tetrapeptide-3' },
      { name: 'Niacinamide' },
      { name: 'Panthenol' },
      { name: 'Camellia Sinensis Leaf Extract' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9],
      keyFindings: ['актив'],
    },
  },
  {
    id: 'gd-styling-1',
    name: 'Light Hold Styling Mousse',
    category: 'styling',
    ingredients: [
      { name: 'Water' },
      { name: 'PVP' },
      { name: 'Polyquaternium-10' },
      { name: 'Panthenol' },
      { name: 'Glycerin' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [6, 9],
      keyFindings: [],
    },
  },
  {
    id: 'gd-scalp_scrub-1',
    name: 'Sea Salt Scalp Scrub',
    category: 'scalp_scrub',
    ingredients: [
      { name: 'Water' },
      { name: 'Maris Sal' },
      { name: 'Sodium Coco-Sulfate' },
      { name: 'Cocamidopropyl Betaine' },
      { name: 'Cocos Nucifera Oil' },
      { name: 'Panthenol' },
      { name: 'Bisabolol' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      // ENG-10: blanket wash-off ×0.82 для scalp_scrub удалён — балл вырос.
      scoreRange: [5, 9],
      keyFindings: ['пав'],
    },
  },
  {
    id: 'gd-leave_in-3',
    name: 'Bond Repair Leave-In Treatment',
    category: 'leave_in',
    ingredients: [
      { name: 'Water' },
      { name: 'Cetearyl Alcohol' },
      { name: 'Bis-Aminopropyl Diglycol Dimaleate' },
      { name: 'Behentrimonium Chloride' },
      { name: 'Panthenol' },
      { name: 'Hydrolyzed Keratin' },
      { name: 'Phenoxyethanol' },
    ],
    expected: {
      scoreRange: [7, 10],
      keyFindings: ['катионных пав'],
    },
  },
  {
    id: 'gd-hair_oil-2',
    name: 'Pure Penetrating Oil Blend',
    category: 'hair_oil',
    ingredients: [
      { name: 'Cocos Nucifera Oil' },
      { name: 'Argania Spinosa Kernel Oil' },
      { name: 'Helianthus Annuus Seed Oil' },
      { name: 'Tocopherol' },
    ],
    expected: {
      scoreRange: [4, 10],
      keyFindings: [],
    },
  },
];
