import { ProductType } from '../types';

interface TypeHint {
  type: ProductType;
  keywords: string[];
  weight: number;
}

const TYPE_HINTS: TypeHint[] = [
  {
    type: 'spf',
    keywords: [
      'titanium dioxide',
      'zinc oxide',
      'avobenzone',
      'oxybenzone',
      'octinoxate',
      'octisalate',
      'homosalate',
      'uv filter',
      'sunscreen',
      'spf',
      'uva',
      'uvb',
      'broad spectrum',
    ],
    weight: 3,
  },
  {
    type: 'cleanser',
    keywords: [
      'sodium lauryl sulfate',
      'sodium laureth sulfate',
      'sls',
      'sles',
      'coco-glucoside',
      'decyl glucoside',
      'lauryl glucoside',
      'surfactant',
      'cleansing',
      'face wash',
      'foam',
      'disodium cocoamphodiacetate',
      'cocamidopropyl betaine',
    ],
    weight: 3,
  },
  {
    type: 'toner',
    // Цветочные воды/гидролаты — сильный тонер-сигнал (вес 3): без них
    // увлажняющий тонер с гиалуронкой проигрывал сыворотке (audit-фидбек 11.08.2026).
    keywords: [
      'witch hazel',
      'hamamelis',
      'rose water',
      'toner',
      'flower water',
      'centaurea cyanus',
      'hydrosol',
      'rosa damascena',
      'fleur',
    ],
    weight: 3,
  },
  {
    type: 'essence',
    keywords: [
      'ferment',
      'galactomyces',
      'saccharomyces',
      'essence',
      'snail secretion',
      'bee venom',
    ],
    weight: 2,
  },
  {
    type: 'serum',
    keywords: [
      'niacinamide',
      'retinol',
      'vitamin c',
      'ascorbic acid',
      'hyaluronic acid',
      'peptide',
      'ceramide',
      'bakuchiol',
      'azelaic acid',
      'salicylic acid',
      'glycolic acid',
      'lactic acid',
      'mandelic acid',
      'aha',
      'bha',
      'pha',
      'serum',
      'ampoule',
      'active',
    ],
    weight: 2,
  },
  {
    type: 'ampoule',
    keywords: ['ampoule', 'concentrate', 'booster'],
    weight: 2,
  },
  {
    type: 'eye_cream',
    keywords: ['eye', 'eyelid', 'under-eye', 'caffeine', 'dark circle', 'puffiness', "crow's feet"],
    weight: 2,
  },
  {
    type: 'mask',
    keywords: [
      'clay',
      'kaolin',
      'bentonite',
      'charcoal',
      'mask',
      'peel-off',
      'wash-off',
      'sheet mask',
    ],
    weight: 2,
  },
  {
    type: 'cream',
    keywords: [
      'shea butter',
      'ceramide',
      'squalane',
      'petrolatum',
      'dimethicone',
      'cyclopentasiloxane',
      'moisturizer',
      'cream',
      'lotion',
      'emollient',
      'occlusive',
    ],
    weight: 1,
  },
];

/**
 * Auto-detect product type from raw INCI composition.
 * Returns the best matching ProductType or 'other' if no strong match.
 */
export function autoDetectProductType(rawComposition: string): ProductType {
  const lower = rawComposition.toLowerCase();
  const scores: Record<string, number> = {};

  for (const hint of TYPE_HINTS) {
    let matchCount = 0;
    for (const kw of hint.keywords) {
      if (lower.includes(kw.toLowerCase())) {
        matchCount++;
      }
    }
    if (matchCount > 0) {
      scores[hint.type] = (scores[hint.type] || 0) + matchCount * hint.weight;
    }
  }

  const entries = Object.entries(scores);
  if (entries.length === 0) return 'other';

  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0] as ProductType;
}
