/**
 * shelfCompatibility.ts — deterministic cross-product compatibility & active
 * overlap evaluator between a candidate product (from ResultScreen or Wishlist)
 * and the user's current active shelf (`cosmeticBag`).
 */
import type { CosmeticBagItem } from '../types';
import { findBagDuplicate, normalizeBagComposition } from './bagIdentity';
import { isRetinoid } from './retinoids';

export type ActiveFamilyId =
  | 'retinoid'
  | 'aha'
  | 'bha'
  | 'vitamin_c_acid'
  | 'benzoyl_peroxide'
  | 'copper_peptides'
  | 'niacinamide'
  | 'azelaic_acid';

export interface ShelfConflictMatch {
  shelfItemId: string;
  shelfItemName: string;
  candidateFamily: ActiveFamilyId;
  shelfFamily: ActiveFamilyId;
  severity: 'high' | 'moderate';
  adviceRu: string;
  adviceEn: string;
}

export interface ShelfDuplicateMatch {
  family: ActiveFamilyId;
  shelfItemNames: string[];
}

export interface ShelfDuplicateProduct {
  shelfItemId: string;
  shelfItemName: string;
}

export interface ShelfCandidateIdentity {
  catalogProductId?: string;
  name?: string;
  brand?: string;
}

export interface ShelfCompatibilityReport {
  shelfCount: number;
  conflicts: ShelfConflictMatch[];
  duplicates: ShelfDuplicateMatch[];
  duplicateProducts: ShelfDuplicateProduct[];
  status: 'empty' | 'compatible' | 'conflict' | 'duplicate';
}

const FAMILY_LABELS: Record<ActiveFamilyId, { ru: string; en: string }> = {
  retinoid: { ru: 'Ретиноиды', en: 'Retinoids' },
  aha: { ru: 'AHA-кислоты', en: 'AHA acids' },
  bha: { ru: 'BHA (салициловая)', en: 'BHA (Salicylic)' },
  vitamin_c_acid: { ru: 'Кислая форма вит. C', en: 'L-Ascorbic Acid' },
  benzoyl_peroxide: { ru: 'Бензоил пероксид', en: 'Benzoyl Peroxide' },
  copper_peptides: { ru: 'Пептиды меди', en: 'Copper Peptides' },
  niacinamide: { ru: 'Ниацинамид', en: 'Niacinamide' },
  azelaic_acid: { ru: 'Азелаиновая кислота', en: 'Azelaic Acid' },
};

export function activeFamilyLabel(id: ActiveFamilyId, lang: 'ru' | 'en'): string {
  return FAMILY_LABELS[id][lang];
}

const AHA_RE = /\b(glycolic|lactic|mandelic|tartaric|malic|citric acid)\b/i;
const BHA_RE = /\b(salicylic acid|betaine salicylate|capryloyl salicylic acid)\b/i;
const VIT_C_ACID_RE = /\b(ascorbic acid|l-ascorbic acid)\b/i;
const BPO_RE = /\b(benzoyl peroxide)\b/i;
const COPPER_PEPTIDE_RE = /\b(copper tripeptide|ghk-cu|bis\(tripeptide-1\) copper)\b/i;
const NIACINAMIDE_RE = /\b(niacinamide)\b/i;
const AZELAIC_RE = /\b(azelaic acid|potassium azeloyl diglycinate)\b/i;

/** Detect key dermatological active families from a list of INCI ingredient names. */
export function detectActiveFamilies(inciNames: readonly string[]): Set<ActiveFamilyId> {
  const found = new Set<ActiveFamilyId>();
  for (let idx = 0; idx < inciNames.length; idx++) {
    const raw = String(inciNames[idx] || '').trim();
    if (!raw) continue;
    const lower = raw.toLowerCase();

    if (isRetinoid(lower)) found.add('retinoid');
    // Citric acid deep in the list (pos > 6) is usually a pH adjuster, not an exfoliant
    if (AHA_RE.test(lower)) {
      if (!/^citric acid$/i.test(lower) || idx < 6) {
        found.add('aha');
      }
    }
    if (BHA_RE.test(lower)) found.add('bha');
    if (
      VIT_C_ACID_RE.test(lower) &&
      !/glucoside|phosphate|palmitate|tetraisopalmitate|ethyl/i.test(lower)
    ) {
      found.add('vitamin_c_acid');
    }
    if (BPO_RE.test(lower)) found.add('benzoyl_peroxide');
    if (COPPER_PEPTIDE_RE.test(lower)) found.add('copper_peptides');
    if (NIACINAMIDE_RE.test(lower)) found.add('niacinamide');
    if (AZELAIC_RE.test(lower)) found.add('azelaic_acid');
  }
  return found;
}

interface ConflictRule {
  a: ActiveFamilyId;
  b: ActiveFamilyId;
  severity: 'high' | 'moderate';
  adviceRu: string;
  adviceEn: string;
}

const CONFLICT_RULES: readonly ConflictRule[] = [
  {
    a: 'retinoid',
    b: 'benzoyl_peroxide',
    severity: 'high',
    adviceRu:
      'Бензоил пероксид окисляет ретиноиды и усиливает раздражение — разведите на утро и вечер.',
    adviceEn: 'Benzoyl peroxide degrades retinoids and increases irritation — split AM/PM.',
  },
  {
    a: 'retinoid',
    b: 'aha',
    severity: 'high',
    adviceRu:
      'Ретиноиды + AHA в один вечер повышают риск ожога барьера — чередуйте по разным дням.',
    adviceEn:
      'Retinoids + AHA in the same evening raise barrier irritation risk — alternate nights.',
  },
  {
    a: 'retinoid',
    b: 'bha',
    severity: 'moderate',
    adviceRu: 'Ретиноиды + BHA могут пересушивать — используйте BHA утром или в отдельные вечера.',
    adviceEn:
      'Retinoids + BHA can over-dry skin — use BHA in the morning or on alternate evenings.',
  },
  {
    a: 'retinoid',
    b: 'vitamin_c_acid',
    severity: 'moderate',
    adviceRu: 'Кислая форма витамина C + ретиноид: разведите на утро (вит. C) и вечер (ретиноид).',
    adviceEn: 'L-Ascorbic Acid + retinoid: split to morning (Vitamin C) and evening (retinoid).',
  },
  {
    a: 'aha',
    b: 'bha',
    severity: 'moderate',
    adviceRu:
      'Двойная эксфолиация AHA + BHA из двух средств — риск переотшелушивания, лучше чередовать.',
    adviceEn: 'Layering AHA + BHA across two products risks over-exfoliation — alternate days.',
  },
  {
    a: 'copper_peptides',
    b: 'aha',
    severity: 'moderate',
    adviceRu:
      'Низкий pH AHA-кислот снижает стабильность пептидов меди — используйте в разное время суток.',
    adviceEn: 'Low-pH AHA acids destabilize copper peptides — separate to AM and PM.',
  },
  {
    a: 'copper_peptides',
    b: 'bha',
    severity: 'moderate',
    adviceRu: 'Кислая среда BHA конфликтует с пептидами меди — разведите по разным рутинам.',
    adviceEn: 'Acidic BHA clashes with copper peptides — use in separate routines.',
  },
  {
    a: 'copper_peptides',
    b: 'vitamin_c_acid',
    severity: 'moderate',
    adviceRu:
      'Кислая форма витамина C и пептиды меди взаимно ослабляют стабильность — разведите утро/вечер.',
    adviceEn: 'L-Ascorbic Acid and copper peptides reduce each other’s stability — split AM/PM.',
  },
];

function extractShelfItemNames(item: CosmeticBagItem): string[] {
  if (item.ingredients && item.ingredients.length > 0) {
    return item.ingredients.map((ing) => ing.name);
  }
  if (item.rawComposition) {
    return item.rawComposition
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeProductToken(value?: string): string {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function isSameShelfProduct(
  shelfItem: CosmeticBagItem,
  candidateInciNames: readonly string[],
  candidate?: ShelfCandidateIdentity,
): boolean {
  if (candidate?.catalogProductId && shelfItem.catalogProductId === candidate.catalogProductId) {
    return true;
  }

  const candName = normalizeProductToken(candidate?.name);
  const shelfName = normalizeProductToken(shelfItem.name);
  const candBrand = normalizeProductToken(candidate?.brand);

  if (candName.length >= 3 && shelfName.length >= 3) {
    const namesEqual =
      shelfName === candName ||
      (candBrand &&
        (shelfName === normalizeProductToken(`${candBrand} ${candName}`) ||
          (shelfName.startsWith(`${candBrand} `) && shelfName.endsWith(` ${candName}`)))) ||
      (candBrand &&
        candName.startsWith(`${candBrand} `) &&
        shelfName === candName.slice(candBrand.length).trim());
    if (namesEqual) {
      return true;
    }
  }

  // Exact INCI fallback only for substantial formulas (≥ 4 ingredients) and when names don't conflict
  if (candidateInciNames.length >= 4) {
    const candComp = normalizeBagComposition(candidateInciNames.join(', '));
    const shelfComp = normalizeBagComposition(extractShelfItemNames(shelfItem).join(', '));
    if (candComp && shelfComp && candComp === shelfComp) {
      if (!candName || !shelfName || candName === shelfName) return true;
    }
  }

  return false;
}

/**
 * Evaluate how a candidate product (INCI list) fits with the user's active shelf.
 */
export function evaluateShelfCompatibility(
  candidateInciNames: readonly string[],
  shelfItems: readonly CosmeticBagItem[],
  excludeItemId?: string,
  candidate?: ShelfCandidateIdentity,
): ShelfCompatibilityReport {
  const activeShelf = shelfItems.filter((item) => !item.archived && item.id !== excludeItemId);
  if (activeShelf.length === 0) {
    return { shelfCount: 0, conflicts: [], duplicates: [], duplicateProducts: [], status: 'empty' };
  }

  const duplicateProducts: ShelfDuplicateProduct[] = [];
  const dupProductIds = new Set<string>();
  const addDupProduct = (item: CosmeticBagItem) => {
    if (dupProductIds.has(item.id)) return;
    dupProductIds.add(item.id);
    duplicateProducts.push({ shelfItemId: item.id, shelfItemName: item.name });
  };

  if (candidate?.catalogProductId) {
    const matchedById = findBagDuplicate(activeShelf, {
      catalogProductId: candidate.catalogProductId,
    });
    if (matchedById) addDupProduct(matchedById);
  }
  for (const shelfItem of activeShelf) {
    if (isSameShelfProduct(shelfItem, candidateInciNames, candidate)) {
      addDupProduct(shelfItem);
    }
  }

  const candidateFamilies = detectActiveFamilies(candidateInciNames);
  const conflicts: ShelfConflictMatch[] = [];
  const dupMap = new Map<ActiveFamilyId, string[]>();

  for (const shelfItem of activeShelf) {
    const shelfFamilies = detectActiveFamilies(extractShelfItemNames(shelfItem));
    if (shelfFamilies.size === 0) continue;

    // Pairwise conflict rules
    for (const rule of CONFLICT_RULES) {
      if (candidateFamilies.has(rule.a) && shelfFamilies.has(rule.b)) {
        conflicts.push({
          shelfItemId: shelfItem.id,
          shelfItemName: shelfItem.name,
          candidateFamily: rule.a,
          shelfFamily: rule.b,
          severity: rule.severity,
          adviceRu: rule.adviceRu,
          adviceEn: rule.adviceEn,
        });
      } else if (candidateFamilies.has(rule.b) && shelfFamilies.has(rule.a)) {
        conflicts.push({
          shelfItemId: shelfItem.id,
          shelfItemName: shelfItem.name,
          candidateFamily: rule.b,
          shelfFamily: rule.a,
          severity: rule.severity,
          adviceRu: rule.adviceRu,
          adviceEn: rule.adviceEn,
        });
      }
    }

    // Active overlap detection
    for (const fam of candidateFamilies) {
      if (shelfFamilies.has(fam)) {
        const list = dupMap.get(fam) ?? [];
        if (!list.includes(shelfItem.name)) list.push(shelfItem.name);
        dupMap.set(fam, list);
      }
    }
  }

  const duplicates: ShelfDuplicateMatch[] = [...dupMap.entries()].map(([family, names]) => ({
    family,
    shelfItemNames: names,
  }));

  const status: ShelfCompatibilityReport['status'] =
    duplicateProducts.length > 0 ? 'duplicate' : conflicts.length > 0 ? 'conflict' : 'compatible';

  return {
    shelfCount: activeShelf.length,
    conflicts,
    duplicates,
    duplicateProducts,
    status,
  };
}

/** Check internal active conflicts across all active items currently on the shelf. */
export function countShelfInternalConflicts(shelfItems: readonly CosmeticBagItem[]): number {
  const active = shelfItems.filter((i) => !i.archived);
  if (active.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < active.length; i++) {
    const aFams = detectActiveFamilies(extractShelfItemNames(active[i]));
    if (aFams.size === 0) continue;
    for (let j = i + 1; j < active.length; j++) {
      const bFams = detectActiveFamilies(extractShelfItemNames(active[j]));
      if (bFams.size === 0) continue;
      for (const rule of CONFLICT_RULES) {
        if ((aFams.has(rule.a) && bFams.has(rule.b)) || (aFams.has(rule.b) && bFams.has(rule.a))) {
          total++;
        }
      }
    }
  }
  return total;
}
