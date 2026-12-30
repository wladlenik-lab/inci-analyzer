import type { Ingredient } from '../../types';
import type { MatchProduct } from '../../services/match/types';
import { primaryBrandCategory, type BrandCategoryKey } from '../../services/match/brandCatalog';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import {
  detectCleansingSystem,
  detectEmollientOrBarrierSystem,
  detectExfoliantSystem,
  detectHydratingOrSoothingOrActives,
  detectRetinoidSystem,
  detectUvSystem,
} from '../../services/scoring/functionalGroups';

export interface CatalogFormulaHighlight {
  id: string;
  label: string;
  tone: 'good' | 'info' | 'warning';
}

export interface CatalogFormulaSummary {
  keyActives: string[];
  highlights: CatalogFormulaHighlight[];
  totalCount: number;
  shortDescription: string;
}

export interface ShortDescriptionOptions {
  includeFaceReason?: boolean;
}

const MAX_KEY_ACTIVES = 6;
const MAX_HIGHLIGHTS = 4;

const TRAIT_TOKENS = new Set([
  'no-fragrance',
  'no-alcohol',
  'no-silicones',
  'no-essential-oils',
  'no-sls',
  'vegan-friendly',
  'mineral-filters',
  'chemical-filters',
]);

const BASIC_SOLVENT_HUMECTANTS = new Set([
  'glycerin',
  'butylene glycol',
  'propanediol',
  'pentylene glycol',
  'dipropylene glycol',
  'propylene glycol',
]);

function toMinimalIngredients(names: readonly string[]): Ingredient[] {
  return names.map((name, idx) => ({
    name,
    russianName: name,
    rating: 'unknown',
    functions: [],
    concentration: '',
    isMarketing: false,
    position: idx,
  }));
}

function isInciCandidate(token: string): boolean {
  const trimmed = token.trim().toLowerCase();
  if (!trimmed) return false;
  if (trimmed.startsWith('hc:')) return false;
  if (TRAIT_TOKENS.has(trimmed)) return false;
  return true;
}

/**
 * Pure, synchronous formula summary for ProductDetailSheet so users get
 * immediate clarity on key actives & functional architecture without rendering
 * a 30+ pill wall by default.
 */
export function buildCatalogFormulaSummary(
  product: MatchProduct,
  matched: Set<string>,
  language: 'ru' | 'en',
): CatalogFormulaSummary {
  const rawNames = product.face?.rawInci?.length ? product.face.rawInci : product.ci;
  const ingredients = toMinimalIngredients(rawNames);

  const exfoliants = detectExfoliantSystem(ingredients);
  const retinoids = detectRetinoidSystem(ingredients);
  const uv = detectUvSystem(ingredients);
  const cleansing = detectCleansingSystem(ingredients);
  const emollient = detectEmollientOrBarrierSystem(ingredients);
  const hydrated = detectHydratingOrSoothingOrActives(ingredients);

  // Map normalized name -> canonical ci entry when available so links & labels match product.ci
  const ciByNorm = new Map<string, string>();
  for (const inci of product.ci) {
    const norm = inci.trim().toLowerCase();
    if (norm && !ciByNorm.has(norm)) ciByNorm.set(norm, inci);
  }

  const keyActives: string[] = [];
  const seenActives = new Set<string>();
  const pushActive = (raw: string) => {
    if (keyActives.length >= MAX_KEY_ACTIVES) return;
    if (!isInciCandidate(raw)) return;
    const norm = raw.trim().toLowerCase();
    if (!norm || seenActives.has(norm)) return;
    seenActives.add(norm);
    keyActives.push(ciByNorm.get(norm) ?? raw);
  };

  // 1. User's matched goal actives first
  for (const inci of product.ci) {
    if (matched.has(inci)) pushActive(inci);
  }
  for (const token of matched) {
    pushActive(token);
  }

  // 2. Catalog-curated hero actives
  for (const hero of product.hero ?? []) {
    pushActive(hero);
  }

  // 3. Synchronously detected functional actives
  for (const name of [
    ...retinoids.allRetinoids,
    ...retinoids.bakuchiolFound,
    ...exfoliants.aha,
    ...exfoliants.bha,
    ...exfoliants.pha,
    ...exfoliants.enzymes,
    ...uv.allFilters.map((f) => f.name),
    ...hydrated.actives,
    ...emollient.barrierLipids,
    ...hydrated.soothers,
    ...hydrated.humectants.filter((h) => !BASIC_SOLVENT_HUMECTANTS.has(h.trim().toLowerCase())),
    ...hydrated.humectants,
  ]) {
    pushActive(name);
  }

  const highlights: CatalogFormulaHighlight[] = [];
  const seenHighlightIds = new Set<string>();
  const pushHighlight = (item: CatalogFormulaHighlight) => {
    if (highlights.length >= MAX_HIGHLIGHTS || seenHighlightIds.has(item.id)) return;
    seenHighlightIds.add(item.id);
    highlights.push(item);
  };

  // 1. Exfoliant system
  if (exfoliants.hasChemicalExfoliant) {
    const parts: string[] = [];
    if (exfoliants.aha.length > 0) parts.push('AHA');
    if (exfoliants.bha.length > 0) parts.push('BHA');
    if (exfoliants.pha.length > 0) parts.push('PHA');
    if (exfoliants.enzymes.length > 0) {
      parts.push(language === 'ru' ? 'энзимы' : 'enzymes');
    }
    const suffix = parts.length > 0 ? ` (${parts.join(' · ')})` : '';
    pushHighlight({
      id: 'exfoliant',
      label: language === 'ru' ? `Отшелушивание${suffix}` : `Exfoliation${suffix}`,
      tone: 'info',
    });
  } else if (exfoliants.hasPhysicalScrub) {
    pushHighlight({
      id: 'physical-exfoliant',
      label: language === 'ru' ? 'Механическое отшелушивание' : 'Physical exfoliation',
      tone: 'info',
    });
  }

  // 2. Retinoid system
  if (retinoids.trueRetinoids.length > 0) {
    pushHighlight({
      id: 'retinoid',
      label: language === 'ru' ? 'Ретиноидный актив' : 'Retinoid active',
      tone: 'info',
    });
  } else if (retinoids.retinoidEsters.length > 0) {
    pushHighlight({
      id: 'retinoid-ester',
      label: language === 'ru' ? 'Мягкий эфир ретинола' : 'Gentle retinyl ester',
      tone: 'info',
    });
  } else if (retinoids.hasBakuchiol) {
    pushHighlight({
      id: 'bakuchiol',
      label: language === 'ru' ? 'Бакучиол в составе' : 'Bakuchiol active',
      tone: 'good',
    });
  }

  // 3. UV system (spectrum only — filter type traits live in POSITIVE_TRAITS)
  if (uv.hasPrimaryPositionFilter && uv.hasBroadSpectrum) {
    pushHighlight({
      id: 'uv-broad',
      label: language === 'ru' ? 'Широкий спектр UVA + UVB' : 'Broad-spectrum UVA + UVB',
      tone: 'good',
    });
  } else if (uv.hasPrimaryPositionFilter) {
    pushHighlight({
      id: 'uv-filters',
      label: language === 'ru' ? 'Защита от УФ-лучей' : 'UV filter system',
      tone: 'info',
    });
  }
  if (uv.hasUnstableAvobenzone) {
    pushHighlight({
      id: 'uv-unstable',
      label: language === 'ru' ? 'Авобензон без стабилизатора' : 'Unstabilized avobenzone',
      tone: 'warning',
    });
  }

  // 4. Cleansing system
  if (cleansing.hasHarshSulfatesInTop5) {
    pushHighlight({
      id: 'cleansing-harsh',
      label: language === 'ru' ? 'Интенсивные сульфаты в базе' : 'Strong sulfates in base',
      tone: 'warning',
    });
  } else if (cleansing.mildSyndets.length > 0 || cleansing.micellarOrOilEmulsifiers.length > 0) {
    pushHighlight({
      id: 'cleansing-mild',
      label: language === 'ru' ? 'Мягкое очищение' : 'Gentle cleansing base',
      tone: 'good',
    });
  } else if (cleansing.alkalineSoaps.length > 0) {
    pushHighlight({
      id: 'cleansing-soap',
      label: language === 'ru' ? 'Щелочное очищение' : 'Soap-based cleansing',
      tone: 'warning',
    });
  }

  // 5. Hydration & barrier
  const hasBarrier = emollient.barrierLipids.length > 0;
  const hasHydrators = hydrated.humectants.length > 0;
  if (hasBarrier && hasHydrators) {
    pushHighlight({
      id: 'hydration-barrier',
      label: language === 'ru' ? 'Увлажнение и барьер' : 'Hydration & barrier support',
      tone: 'good',
    });
  } else if (hasBarrier) {
    pushHighlight({
      id: 'barrier',
      label: language === 'ru' ? 'Поддержка барьера' : 'Barrier support',
      tone: 'good',
    });
  } else if (hasHydrators) {
    pushHighlight({
      id: 'hydration',
      label: language === 'ru' ? 'Увлажняющая база' : 'Hydrating base',
      tone: 'good',
    });
  }

  // 6. Soothing care
  if (hydrated.soothers.length > 0) {
    pushHighlight({
      id: 'soothing',
      label: language === 'ru' ? 'Успокаивающий уход' : 'Soothing care',
      tone: 'good',
    });
  } else if (emollient.hasEmollientOrBarrier && !hasBarrier) {
    pushHighlight({
      id: 'emollients',
      label: language === 'ru' ? 'Смягчающие липиды' : 'Emollient lipids',
      tone: 'info',
    });
  }

  // 7. General targeted actives (peptides / antioxidants / brighteners)
  if (hydrated.actives.length > 0 && highlights.length < MAX_HIGHLIGHTS) {
    pushHighlight({
      id: 'actives',
      label: language === 'ru' ? 'Целевые активы' : 'Targeted actives',
      tone: 'info',
    });
  }

  const baseSummary = {
    keyActives,
    highlights,
    totalCount: product.ci.length,
  };

  return {
    ...baseSummary,
    shortDescription: buildCatalogShortDescription(product, baseSummary, language),
  };
}

const HAIR_CATEGORY_LABELS: Record<NonNullable<MatchProduct['hc']>, { ru: string; en: string }> = {
  shampoo: { ru: 'Шампунь', en: 'Shampoo' },
  conditioner: { ru: 'Кондиционер для волос', en: 'Hair conditioner' },
  hair_mask: { ru: 'Маска для волос', en: 'Hair mask' },
  hair_oil: { ru: 'Масло для волос', en: 'Hair oil' },
  hair_serum: { ru: 'Сыворотка для волос', en: 'Hair serum' },
  leave_in: { ru: 'Несмываемый уход для волос', en: 'Leave-in hair care' },
  scalp: { ru: 'Уход для кожи головы', en: 'Scalp care product' },
  styling: { ru: 'Средство для укладки волос', en: 'Hair styling product' },
};

const BRAND_CATEGORY_LABELS: Record<BrandCategoryKey, { ru: string; en: string }> = {
  spf: { ru: 'Солнцезащитное средство', en: 'Sunscreen' },
  serum: { ru: 'Сыворотка', en: 'Serum' },
  cream: { ru: 'Крем', en: 'Cream' },
  toner: { ru: 'Тонер', en: 'Toner' },
  cleanser: { ru: 'Очищающее средство', en: 'Cleanser' },
  exfoliant: { ru: 'Пилинг', en: 'Exfoliant' },
  mask: { ru: 'Маска', en: 'Mask' },
  pads: { ru: 'Пэды', en: 'Toner pads' },
  hair: { ru: 'Уход для волос', en: 'Hair care product' },
  other: { ru: 'Косметическое средство', en: 'Skincare product' },
};

function resolveCategoryPhrase(product: MatchProduct, language: 'ru' | 'en'): string {
  let base: string;
  if (product.eye === 1) {
    base = language === 'ru' ? 'Средство для глаз' : 'Eye care product';
  } else if (product.hc && product.hc in HAIR_CATEGORY_LABELS) {
    base = HAIR_CATEGORY_LABELS[product.hc][language];
  } else {
    const category = primaryBrandCategory(product);
    base = BRAND_CATEGORY_LABELS[category][language];
  }

  return product.spf != null ? `${base} (SPF ${product.spf})` : base;
}

function formatActiveLabel(inci: string, language: 'ru' | 'en'): string {
  const raw = language === 'ru' ? (getRuIngredientDisplayName(inci) ?? inci.trim()) : inci.trim();
  if (!raw) return '';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function ruRecognizedComponentsPhrase(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  let form = 'распознанных компонентов';
  if (mod100 < 11 || mod100 > 14) {
    if (mod10 === 1) form = 'распознанный компонент';
    else if (mod10 >= 2 && mod10 <= 4) form = 'распознанных компонента';
  }
  return `В составе ${count} ${form}.`;
}

/**
 * Resolves a concise, honest 1–2 sentence description for ProductDetailSheet:
 * 1) Explicit catalog description (matching language),
 * 2) Curated face reason when requested (skipped if FaceEvidence already renders it),
 * 3) Deterministic, nominative-safe RU/EN summary synthesized from product fields.
 */
export function buildCatalogShortDescription(
  product: MatchProduct,
  summary: Pick<CatalogFormulaSummary, 'keyActives' | 'highlights'>,
  language: 'ru' | 'en',
  options?: ShortDescriptionOptions,
): string {
  if (typeof product.description === 'string') {
    const trimmed = product.description.trim();
    if (trimmed) return trimmed;
  } else if (product.description && typeof product.description === 'object') {
    const localized = product.description[language]?.trim();
    if (localized) return localized;
  }

  if (options?.includeFaceReason) {
    const faceReason = product.face?.support?.[0]?.reason?.[language]?.trim();
    if (faceReason) return faceReason;
  }

  const categoryPhrase = resolveCategoryPhrase(product, language);

  const profileParts: string[] = [];
  for (const h of summary.highlights.slice(0, 2)) {
    const label = h.label.trim();
    if (!label) continue;
    const formatted = /^[A-ZА-ЯЁ]{2,}/.test(label)
      ? label
      : label.charAt(0).toLowerCase() + label.slice(1);
    profileParts.push(formatted);
  }
  if ((product.tr ?? []).includes('no-fragrance')) {
    profileParts.push(language === 'ru' ? 'без отдушек' : 'fragrance-free');
  }

  const sentences: string[] = [
    profileParts.length > 0
      ? `${categoryPhrase} — ${profileParts.join(', ')}.`
      : `${categoryPhrase}.`,
  ];

  const activeNames: string[] = [];
  const seenActives = new Set<string>();
  for (const inci of summary.keyActives) {
    if (activeNames.length >= 3) break;
    const formatted = formatActiveLabel(inci, language);
    const key = formatted.toLowerCase();
    if (!formatted || seenActives.has(key)) continue;
    seenActives.add(key);
    activeNames.push(formatted);
  }

  if (activeNames.length > 0) {
    sentences.push(
      language === 'ru'
        ? `Ключевые компоненты: ${activeNames.join(', ')}.`
        : `Key actives: ${activeNames.join(', ')}.`,
    );
  } else if (summary.highlights.length === 0 && product.ci.length > 0) {
    sentences.push(
      language === 'ru'
        ? ruRecognizedComponentsPhrase(product.ci.length)
        : `${product.ci.length} recognized ${product.ci.length === 1 ? 'ingredient' : 'ingredients'}.`,
    );
  }

  return sentences.join(' ');
}
