/**
 * editorialSpotlights.ts (9.8) — offline-ready curated seed digest for
 * "Хайп vs Состав" (Hype vs Formula).
 *
 * Notice: NO hardcoded scores or verdicts live here. Every item carries its
 * real INCI list and editorial trend context; the numeric score and verdict
 * ("justified" / "nuanced" / "overhyped") are always computed live by the
 * app's own analyzer engine (`editorialSpotlightService.ts`).
 */
import type { ProductType } from '../types';

export type SpotlightTrendTag = 'oliveyoung' | 'viral' | 'new_launch' | 'cult_classic';

export interface EditorialSpotlight {
  id: string;
  slug: string;
  brand: string;
  productName: string;
  productType: ProductType;
  catalogProductId?: string;
  rawInci: string;
  trendTag: SpotlightTrendTag;
  hypeContextRu: string;
  hypeContextEn: string;
  editorNoteRu: string;
  editorNoteEn: string;
  published: boolean;
  publishedAt: string;
}

export const SEED_EDITORIAL_SPOTLIGHTS: readonly EditorialSpotlight[] = [
  {
    id: 'seed-boj-relief-sun',
    slug: 'boj-relief-sun-spf50',
    catalogProductId: 'seed:boj-relief-sun',
    brand: 'Beauty of Joseon',
    productName: 'Relief Sun: Rice + Probiotics SPF50+',
    productType: 'spf',
    rawInci:
      'Aqua, Oryza Sativa Extract, Dibutyl Adipate, Propanediol, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Polymethylsilsesquioxane, Ethylhexyl Triazone, Niacinamide, Methylene Bis-Benzotriazolyl Tetramethylbutylphenol, Coco-Caprylate/Caprate, Caprylyl Methicone, Diethylhexyl Butamido Triazone, Glycerin, Butylene Glycol, Panthenol, Tocopherol',
    trendTag: 'oliveyoung',
    hypeContextRu: 'Бестселлер OliveYoung и TikTok в категории ежедневных SPF',
    hypeContextEn: 'OliveYoung & TikTok bestseller in daily chemical sunscreens',
    editorNoteRu:
      '4 современных фотостабильных фильтра нового поколения (Uvinul A Plus, Uvinul T 150, Tinosorb M, Uvasorb HEB), без отдушек и спирта — редкий случай, когда состав подтверждает ажиотаж.',
    editorNoteEn:
      'Four modern photostable filters (Uvinul A Plus, Uvinul T 150, Tinosorb M, Uvasorb HEB) with no fragrance or drying alcohol — a rare viral hit backed by real UV chemistry.',
    published: true,
    publishedAt: '2026-12-15T00:00:00Z',
  },
  {
    id: 'seed-celimax-jiwoogae-pads',
    slug: 'celimax-ji-woo-gae-blemish-pads',
    brand: 'Celimax',
    productName: 'Ji Woo Gae Heartleaf BHA Peeling Pad',
    productType: 'pads',
    catalogProductId: 'seed:celimax-celimax-ji-woo-gae-heartleaf-bha-peeling-pad',
    rawInci:
      'Aqua, Butylene Glycol, Glycerin, Betaine Salicylate, Houttuynia Cordata Extract, Madecassoside, Asiaticoside, Asiatic Acid, Madecassic Acid, Sodium Hyaluronate, Panthenol, Allantoin, Arginine, 1,2-Hexanediol',
    trendTag: 'oliveyoung',
    hypeContextRu: 'Многократный призёр OliveYoung Awards среди пэдов для проблемной кожи',
    hypeContextEn: 'Multi-year OliveYoung Awards winner in blemish peeling pads',
    editorNoteRu:
      'Мягкая производная салициловой кислоты (Betaine Salicylate) в паре с центеллой и пантенолом: подходит для деликатного отшелушивания без резкой спиртовой базы.',
    editorNoteEn:
      'Gentle salicylic derivative (Betaine Salicylate) paired with Centella triterpenes and panthenol — built for steady exfoliation without harsh drying alcohol.',
    published: true,
    publishedAt: '2026-12-12T00:00:00Z',
  },
  {
    id: 'seed-lrp-cicaplast-b5',
    slug: 'lrp-cicaplast-baume-b5',
    brand: 'La Roche-Posay',
    productName: 'Cicaplast Baume B5+',
    productType: 'cream',
    rawInci:
      'Aqua, Hydrogenated Polyisobutene, Dimethicone, Glycerin, Butyrospermum Parkii Butter, Panthenol, Propanediol, Butylene Glycol, Aluminum Starch Octenylsuccinate, Cetyl PEG/PPG-10/1 Dimethicone, Trihydroxystearin, Zinc Gluconate, Madecassoside, Manganese Gluconate, Copper Gluconate, Tocopherol',
    trendTag: 'cult_classic',
    hypeContextRu: 'Вирусный «барьерный» бальзам из рекомендаций дерматологов и соцсетей',
    hypeContextEn: 'Viral barrier-repair balm across dermatology and skincare feeds',
    editorNoteRu:
      'Честный окклюзивный восстановитель на пантеноле, мадекассосиде и масле ши без отдушек. Но на жирной и склонной к акне коже плотное масло ши может перегружать поры.',
    editorNoteEn:
      'Solid fragrance-free occlusive repair with panthenol, madecassoside and shea butter — though heavy shea butter can feel occlusive on oily or acne-prone skin.',
    published: true,
    publishedAt: '2026-12-10T00:00:00Z',
  },
  {
    id: 'seed-anua-heartleaf-77',
    slug: 'anua-heartleaf-77-toner',
    catalogProductId: 'seed:anua-heartleaf-toner',
    brand: 'Anua',
    productName: 'Heartleaf 77% Soothing Toner',
    productType: 'toner',
    rawInci:
      'Houttuynia Cordata Extract, Aqua, 1,2-Hexanediol, Glycerin, Betaine, Panthenol, Saccharum Officinarum Extract, Portulaca Oleracea Extract, Butylene Glycol, Vitex Agnus-Castus Extract, Chamomilla Recutita Flower Extract, Arctium Lappa Root Extract, Phellinus Linteus Extract, Vitis Vinifera Fruit Extract, Pyrus Malus Fruit Extract, Centella Asiatica Extract, Isopentyldiol, Methylpropanediol',
    trendTag: 'viral',
    hypeContextRu: 'Хит TikTok «для идеальной стеклянной кожи и от высыпаний»',
    hypeContextEn: 'TikTok viral hit marketed for glass skin and calm pores',
    editorNoteRu:
      'Спокойный, чистый базовый тонер без отдушек — хорош как мягкое увлажнение. Но противоакне-активов (BHA, азелаинки, ретиноидов) здесь нет: чудес с акне ждать не стоит.',
    editorNoteEn:
      'Clean, fragrance-free soothing base that hydrates gently — but contains no targeted acne actives (BHA, azelaic acid, retinoids), so treat it as calm hydration, not acne treatment.',
    published: true,
    publishedAt: '2026-12-08T00:00:00Z',
  },
  {
    id: 'seed-cosrx-snail-96',
    slug: 'cosrx-snail-96-mucin',
    catalogProductId: 'seed:cosrx-snail-96',
    brand: 'COSRX',
    productName: 'Advanced Snail 96 Mucin Power Essence',
    productType: 'essence',
    rawInci:
      'Snail Secretion Filtrate, Betaine, Butylene Glycol, 1,2-Hexanediol, Sodium Polyacrylate, Phenoxyethanol, Sodium Hyaluronate, Allantoin, Ethyl Hexanediol, Carbomer, Panthenol, Arginine',
    trendTag: 'cult_classic',
    hypeContextRu: 'Миллионы просмотров в Reels/TikTok как «универсальное восстановление»',
    hypeContextEn: 'Millions of social views as a universal glass-skin hydrator',
    editorNoteRu:
      'Очень короткий и предсказуемый состав с хумектантами (бетаин, гиалуронат, пантенол, аллантоин) без отдушек. Работает как базовое увлажнение, но возможна перекрёстная реакция при аллергии на пылевого клеща.',
    editorNoteEn:
      'Short, fragrance-free humectant formula (betaine, hyaluronate, panthenol, allantoin). Great basic hydration, though dust-mite allergy sufferers can react to snail mucin.',
    published: true,
    publishedAt: '2026-12-05T00:00:00Z',
  },
  {
    id: 'seed-viral-perfumed-glow-cream',
    slug: 'viral-fragranced-glow-template',
    brand: 'Trendy Glow (разбор типажа)',
    productName: 'Вирусный «сияющий» крем с отдушками и спиртом',
    productType: 'cream',
    rawInci:
      'Aqua, Alcohol Denat., Glycerin, Dimethicone, Parfum, Limonene, Linalool, Citronellol, Geraniol, Hexyl Cinnamal, Phenoxyethanol, Niacinamide, Tocopheryl Acetate, CI 19140',
    trendTag: 'new_launch',
    hypeContextRu: 'Типичная «хайповая» новинка ради аромата и мгновенного блеска в кадре',
    hypeContextEn: 'Typical social-media launch driven by scent and instant camera glow',
    editorNoteRu:
      'Пример, зачем смотреть INCI до покупки: денатурированный спирт и 5 ароматических аллергенов ЕС в первой половине списка, а ниацинамид убран после консерванта (<1%).',
    editorNoteEn:
      'Why INCI matters before buying hype: denatured alcohol and 5 EU fragrance allergens sit high in the list while niacinamide sits below phenoxyethanol (<1% label dressing).',
    published: true,
    publishedAt: '2026-12-02T00:00:00Z',
  },
];
