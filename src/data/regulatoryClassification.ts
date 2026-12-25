/**
 * regulatoryClassification.ts — 4-Tier Regulatory Risk Model.
 *
 * Replaces the blunt binary "EU Annex II -> red stop" rule with four distinct,
 * scientifically honest regulatory severity tiers:
 *
 *  1. `banned_health`           — Genuine health/toxicology bans (heavy metals,
 *     hydroquinone consumer, benzene, steroids, formaldehyde, borates, pure D4, etc.).
 *     Score cap: 20 (2/10), pregnancy: unsafe.
 *  2. `regional_eu_ban`         — EU Annex II bans that remain legal in US/global
 *     formulas, legacy snapshots, or OTC/Rx medicated shampoos (Lilial, Lyral,
 *     4-MBC, DTPA chelators, Vitamin K1, Zinc Pyrithione, Ketoconazole).
 *     Score cap: 60 (5-6/10 "usable with caveats"), hairHeroCap: 75 for OTC scalp actives.
 *  3. `eco_restricted`          — EU REACH environmental persistence (PBT/vPvB)
 *     restrictions on cyclic silicones (Cyclomethicone, D5, D6). SCCS-assessed safe
 *     for skin/hair in leave-on creams/serums; avoid sprays/aerosols.
 *     Score cap: null (0 dermal score penalty).
 *  4. `concentration_restricted`— Annex III / V / VI concentration or labeling limits.
 *     Score cap: null.
 */
import {
  canonicalProhibitedName,
  isEuBannedForConsumerUse,
  isProhibitedExactName,
} from './prohibitedSubstances';

export type RegulatorySeverityTier =
  | 'banned_health'
  | 'regional_eu_ban'
  | 'eco_restricted'
  | 'concentration_restricted';

export interface RegulatoryClassification {
  tier: RegulatorySeverityTier;
  scoreCap: number | null;
  hairHeroCap?: number;
  pregnancyOverride?: 'safe' | 'caution' | 'unsafe';
  triggersSensitiveSkin: boolean;
  reasonRu: string;
  reasonEn: string;
  labelRu: string;
  labelEn: string;
  aerosolWarning?: boolean;
}

/** Structural subset of IngredientDBEntry accepted by regulatory classifiers. */
export interface RegulatoryCheckEntry {
  name?: string | null;
  aliases?: readonly string[] | null;
  prohibitedFlag?: boolean | null;
  regulatoryTier?: RegulatorySeverityTier | null;
  regulatoryRestrictions?: ReadonlyArray<{
    annex: string;
    productTypes?: string;
    conditions?: string;
  }>;
}

// ── Tier 3: Eco-restricted cyclic silicones (EU REACH PBT/vPvB, 0 dermal penalty) ──

const CYCLOMETHICONE_CLASSIFICATION: RegulatoryClassification = {
  tier: 'eco_restricted',
  scoreCap: null,
  pregnancyOverride: 'caution',
  triggersSensitiveSkin: false,
  aerosolWarning: true,
  labelRu: 'Эко-ограничение ЕС (REACH)',
  labelEn: 'EU environmental restriction (REACH)',
  reasonRu:
    'Смесь летучих силиконов (D4/D5/D6): в ЕС ограничивают из-за экологии (плохо разлагаются в воде), но при наружном применении в кремах и сыворотках безопасен. Избегайте в спреях и учитывайте при беременности из-за возможных следов D4.',
  reasonEn:
    'Cyclic silicone blend (D4/D5/D6): EU REACH limits it for environmental persistence, not skin toxicity. Safe in leave-on creams and serums; avoid sprays/aerosols and use with caution in pregnancy due to possible D4 traces.',
};

const D5_D6_CLASSIFICATION: RegulatoryClassification = {
  tier: 'eco_restricted',
  scoreCap: null,
  pregnancyOverride: 'safe',
  triggersSensitiveSkin: false,
  aerosolWarning: true,
  labelRu: 'Эко-ограничение ЕС (REACH)',
  labelEn: 'EU environmental restriction (REACH)',
  reasonRu:
    'Летучий силикон (D5/D6): в ЕС ограничивают из-за экологии (стойкость в воде), при наружном применении в кремах и сыворотках безопасен. Избегайте в спреях и аэрозолях.',
  reasonEn:
    'Volatile cyclic silicone (D5/D6): EU REACH limits it for environmental persistence, not topical toxicity. Safe in creams and serums; avoid sprays and aerosols.',
};

const ECO_RESTRICTED_MAP: Record<string, RegulatoryClassification> = {
  cyclomethicone: CYCLOMETHICONE_CLASSIFICATION,
  cyclopentasiloxane: D5_D6_CLASSIFICATION,
  cyclohexasiloxane: D5_D6_CLASSIFICATION,
};

// ── Tier 2: Regional EU Annex II bans (score cap 60; OTC scalp drugs hairHeroCap 75) ──

const LILIAL_CLASSIFICATION: RegulatoryClassification = {
  tier: 'regional_eu_ban',
  scoreCap: 60,
  pregnancyOverride: 'unsafe',
  triggersSensitiveSkin: true,
  labelRu: 'Региональный запрет ЕС (Annex II)',
  labelEn: 'Regional EU ban (Annex II)',
  reasonRu:
    'Парфюмерный контактный аллерген и вещество CMR 1B (Лилиаль, Annex II #1666). Запрещён в косметике ЕС с марта 2022 года, но встречается в более старых или неевропейских формулах.',
  reasonEn:
    'Fragrance contact allergen and CMR 1B substance (Lilial, Annex II #1666). Banned in EU cosmetics since March 2022, though still present in older or non-EU formulas.',
};

const LYRAL_CLASSIFICATION: RegulatoryClassification = {
  tier: 'regional_eu_ban',
  scoreCap: 60,
  pregnancyOverride: 'safe',
  triggersSensitiveSkin: true,
  labelRu: 'Региональный запрет ЕС (Annex II)',
  labelEn: 'Regional EU ban (Annex II)',
  reasonRu:
    'Контактный парфюмерный аллерген (Лираль / HICC, Annex II #1380). Запрещён в косметике ЕС (2019/2021), но встречается в более старых или неевропейских формулах.',
  reasonEn:
    'Fragrance contact allergen (Lyral / HICC, Annex II #1380). Banned in EU cosmetics (2019/2021), though still present in legacy or non-EU formulas.',
};

const FOUR_MBC_CLASSIFICATION: RegulatoryClassification = {
  tier: 'regional_eu_ban',
  scoreCap: 60,
  pregnancyOverride: 'caution',
  triggersSensitiveSkin: false,
  labelRu: 'Региональный запрет ЕС (Annex II)',
  labelEn: 'Regional EU ban (Annex II)',
  reasonRu:
    'УФ-фильтр с подозрением на эндокринное воздействие (4-MBC, Annex II #1730). Выводится из оборота в ЕС (май 2025 / май 2026), но ещё встречается в ряде неевропейских санскринов.',
  reasonEn:
    'UV filter with suspected endocrine-disrupting activity (4-MBC, Annex II #1730). Phased out in the EU (May 2025 / May 2026), still used in some non-EU sunscreens.',
};

const DTPA_CLASSIFICATION: RegulatoryClassification = {
  tier: 'regional_eu_ban',
  scoreCap: 60,
  pregnancyOverride: 'unsafe',
  triggersSensitiveSkin: false,
  labelRu: 'Региональный запрет ЕС (Annex II)',
  labelEn: 'Regional EU ban (Annex II)',
  reasonRu:
    'Следовой хелатор DTPA (~0,05–0,1%, Annex II #1720/#1721): запрещён в косметике ЕС пакетом Omnibus VI (декабрь 2023) по классификации CMR 1B, но по-прежнему применяется в американских и глобальных формулах (например, LRP Lipikar AP+M).',
  reasonEn:
    'Trace DTPA chelator (~0.05–0.1%, Annex II #1720/#1721): banned in EU cosmetics under Omnibus VI (Dec 2023) due to CMR 1B classification, but still used in US and global formulas (e.g., LRP Lipikar AP+M).',
};

const PHYTONADIONE_CLASSIFICATION: RegulatoryClassification = {
  tier: 'regional_eu_ban',
  scoreCap: 60,
  pregnancyOverride: 'safe',
  triggersSensitiveSkin: true,
  labelRu: 'Региональный запрет ЕС (Annex II)',
  labelEn: 'Regional EU ban (Annex II)',
  reasonRu:
    'Витамин K1 (Annex II #1371): контактный сенсибилизатор, запрещённый в косметике ЕС, но легальный в косметике США.',
  reasonEn:
    'Vitamin K1 (Annex II #1371): contact sensitizer banned in EU cosmetics, legal in US cosmetics.',
};

const ZINC_PYRITHIONE_CLASSIFICATION: RegulatoryClassification = {
  tier: 'regional_eu_ban',
  scoreCap: 60,
  hairHeroCap: 75,
  pregnancyOverride: 'unsafe',
  triggersSensitiveSkin: false,
  labelRu: 'Региональный запрет ЕС / OTC-актив',
  labelEn: 'Regional EU ban / OTC active',
  reasonRu:
    'Противоперхотный актив (Annex II #1670): запрещён в косметике ЕС с марта 2022 года (CMR 1B), но остаётся легальным OTC-компонентом шампуней против перхоти в США и других странах.',
  reasonEn:
    'Anti-dandruff active (Annex II #1670): banned in EU cosmetics since March 2022 (CMR 1B), but remains a legal US/global OTC anti-dandruff shampoo active.',
};

const KETOCONAZOLE_CLASSIFICATION: RegulatoryClassification = {
  tier: 'regional_eu_ban',
  scoreCap: 60,
  hairHeroCap: 75,
  pregnancyOverride: 'unsafe',
  triggersSensitiveSkin: false,
  labelRu: 'Лекарственный OTC/Rx-актив',
  labelEn: 'OTC/Rx medicated active',
  reasonRu:
    'Противогрибковый лекарственный препарат (Annex II #1528): запрещён в обычной косметике ЕС, но легально применяется как OTC/Rx лечебный шампунь от перхоти и себорейного дерматита.',
  reasonEn:
    'Antifungal drug (Annex II #1528): banned in standard EU cosmetics, legally used as an OTC/Rx medicated anti-dandruff shampoo.',
};

const VITAMIN_D_CLASSIFICATION: RegulatoryClassification = {
  tier: 'regional_eu_ban',
  scoreCap: 60,
  pregnancyOverride: 'safe',
  triggersSensitiveSkin: false,
  labelRu: 'Региональный запрет ЕС (Annex II)',
  labelEn: 'Regional EU ban (Annex II)',
  reasonRu:
    'Витамин D2/D3 (эргокальциферол / холекальциферол, Annex II #335): запрещён в косметике ЕС, но легально используется в американской косметике (например, US-версии CeraVe Renewing SA).',
  reasonEn:
    'Vitamin D2/D3 (ergocalciferol / cholecalciferol, Annex II #335): banned in EU cosmetics, legally used in US skincare formulas (e.g. US CeraVe Renewing SA).',
};

const REGIONAL_EU_BAN_MAP: Record<string, RegulatoryClassification> = {
  'butylphenyl methylpropional': LILIAL_CLASSIFICATION,
  lilial: LILIAL_CLASSIFICATION,
  'hydroxyisohexyl 3-cyclohexene carboxaldehyde': LYRAL_CLASSIFICATION,
  lyral: LYRAL_CLASSIFICATION,
  hicc: LYRAL_CLASSIFICATION,
  '4-methylbenzylidene camphor': FOUR_MBC_CLASSIFICATION,
  enzacamene: FOUR_MBC_CLASSIFICATION,
  '4-mbc': FOUR_MBC_CLASSIFICATION,
  'pentasodium pentetate': DTPA_CLASSIFICATION,
  'pentetic acid': DTPA_CLASSIFICATION,
  dtpa: DTPA_CLASSIFICATION,
  phytonadione: PHYTONADIONE_CLASSIFICATION,
  'vitamin k1': PHYTONADIONE_CLASSIFICATION,
  cholecalciferol: VITAMIN_D_CLASSIFICATION,
  ergocalciferol: VITAMIN_D_CLASSIFICATION,
  'zinc pyrithione': ZINC_PYRITHIONE_CLASSIFICATION,
  ketoconazole: KETOCONAZOLE_CLASSIFICATION,
};

// ── Tier 1 & Tier 4 default descriptors ──────────────────────────────────────

const GENERIC_REGIONAL_EU_BAN: RegulatoryClassification = {
  tier: 'regional_eu_ban',
  scoreCap: 60,
  triggersSensitiveSkin: false,
  labelRu: 'Региональный запрет ЕС (Annex II)',
  labelEn: 'Regional EU ban (Annex II)',
  reasonRu:
    'Вещество запрещено в косметике ЕС (Annex II), но может встречаться в легальных неевропейских или более ранних формулах.',
  reasonEn:
    'Substance banned in EU cosmetics (Annex II), though it may appear in legal non-EU or legacy formulas.',
};

const BANNED_HEALTH_CLASSIFICATION: RegulatoryClassification = {
  tier: 'banned_health',
  scoreCap: 20,
  pregnancyOverride: 'unsafe',
  triggersSensitiveSkin: false,
  labelRu: 'Запрещено по здоровью (Annex II)',
  labelEn: 'Prohibited for health safety (Annex II)',
  reasonRu:
    'Вещество запрещено к применению в потребительской косметике по соображениям токсикологической безопасности (EU Regulation 1223/2009 Annex II).',
  reasonEn:
    'Substance prohibited in consumer cosmetics due to toxicological health risks (EU Regulation 1223/2009 Annex II).',
};

const CONCENTRATION_RESTRICTED_CLASSIFICATION: RegulatoryClassification = {
  tier: 'concentration_restricted',
  scoreCap: null,
  triggersSensitiveSkin: false,
  labelRu: 'Ограничение по концентрации (Annex III/V/VI)',
  labelEn: 'Concentration-restricted (Annex III/V/VI)',
  reasonRu:
    'Легальный косметический ингредиент с установленными предельными концентрациями или требованиями к маркировке (EU Regulation 1223/2009 Annex III/V/VI).',
  reasonEn:
    'Legal cosmetic ingredient subject to maximum concentration limits or labeling rules (EU Regulation 1223/2009 Annex III/V/VI).',
};

function candidateNamesFor(entry?: RegulatoryCheckEntry | null, rawName?: string): string[] {
  const out: string[] = [];
  if (rawName) out.push(canonicalProhibitedName(rawName));
  if (entry?.name) out.push(canonicalProhibitedName(entry.name));
  if (entry?.aliases) {
    for (const alias of entry.aliases) {
      if (alias) out.push(canonicalProhibitedName(alias));
    }
  }
  return out.filter(Boolean);
}

/**
 * Classify an ingredient into one of the 4 regulatory severity tiers (or null
 * if it carries no Annex II/III/V/VI or REACH restriction).
 */
export function classifyIngredientRegulatoryTier(
  entry?: RegulatoryCheckEntry | null,
  rawName?: string,
): RegulatoryClassification | null {
  const names = candidateNamesFor(entry, rawName);

  // 1. Curated Tier 3: eco_restricted cyclic silicones (highest precedence so
  //    Cyclomethicone / D5 / D6 never leak into hard ban even from stale cache).
  for (const name of names) {
    const eco = ECO_RESTRICTED_MAP[name];
    if (eco) return eco;
  }
  if (entry?.regulatoryTier === 'eco_restricted') {
    return D5_D6_CLASSIFICATION;
  }

  // 2. Curated Tier 2: regional_eu_ban (EU Annex II bans legal elsewhere / OTC).
  for (const name of names) {
    const regional = REGIONAL_EU_BAN_MAP[name];
    if (regional) return regional;
  }
  if (entry?.regulatoryTier === 'regional_eu_ban') {
    return GENERIC_REGIONAL_EU_BAN;
  }

  // 3. Tier 1: banned_health (all other consumer-banned Annex II substances).
  if (entry?.regulatoryTier === 'banned_health') {
    return BANNED_HEALTH_CLASSIFICATION;
  }
  if (entry && isEuBannedForConsumerUse(entry)) {
    return BANNED_HEALTH_CLASSIFICATION;
  }
  if (!entry && rawName && isProhibitedExactName(rawName)) {
    return BANNED_HEALTH_CLASSIFICATION;
  }

  // 4. Tier 4: concentration_restricted (Annex III / V / VI limits).
  if (entry?.regulatoryTier === 'concentration_restricted') {
    return CONCENTRATION_RESTRICTED_CLASSIFICATION;
  }
  if (
    entry?.regulatoryRestrictions?.some(
      (r) => r.annex === 'III' || r.annex === 'V' || r.annex === 'VI',
    )
  ) {
    return CONCENTRATION_RESTRICTED_CLASSIFICATION;
  }

  return null;
}

/** True only for Tier 1 health/toxicology prohibitions (score cap 20). */
export function isHardHealthBanned(entry?: RegulatoryCheckEntry | null, rawName?: string): boolean {
  return classifyIngredientRegulatoryTier(entry, rawName)?.tier === 'banned_health';
}

/** True for Tier 2 regional EU Annex II bans (score cap 60 / OTC hair cap 75). */
export function isRegionalEuBanned(entry?: RegulatoryCheckEntry | null, rawName?: string): boolean {
  return classifyIngredientRegulatoryTier(entry, rawName)?.tier === 'regional_eu_ban';
}

/** True for Tier 3 REACH environmental restrictions (0 dermal score penalty). */
export function isEcoRestricted(entry?: RegulatoryCheckEntry | null, rawName?: string): boolean {
  return classifyIngredientRegulatoryTier(entry, rawName)?.tier === 'eco_restricted';
}

export interface CollectedRegulatoryFindings {
  prohibited: string[];
  regionalBanned: Array<{
    name: string;
    tier: RegulatorySeverityTier;
    labelRu: string;
    labelEn: string;
    reasonRu: string;
    reasonEn: string;
    triggersSensitiveSkin?: boolean;
    aerosolWarning?: boolean;
  }>;
  ecoRestricted: Array<{
    name: string;
    tier: RegulatorySeverityTier;
    labelRu: string;
    labelEn: string;
    reasonRu: string;
    reasonEn: string;
    triggersSensitiveSkin?: boolean;
    aerosolWarning?: boolean;
  }>;
}

/**
 * Partition formula ingredients into Tier 1 (`prohibited`), Tier 2 (`regionalBanned`),
 * and Tier 3 (`ecoRestricted`) without duplicates.
 */
export function collectRegulatoryFindings(
  ingredients: ReadonlyArray<{ name: string }>,
  dbMatches: ReadonlyArray<RegulatoryCheckEntry | null | undefined>,
): CollectedRegulatoryFindings {
  const prohibited: string[] = [];
  const regionalBanned: CollectedRegulatoryFindings['regionalBanned'] = [];
  const ecoRestricted: CollectedRegulatoryFindings['ecoRestricted'] = [];
  const seenProhibited = new Set<string>();
  const seenRegional = new Set<string>();
  const seenEco = new Set<string>();

  for (let i = 0; i < ingredients.length; i++) {
    const rawName = ingredients[i]?.name ?? '';
    const entry = dbMatches[i] ?? null;
    const cls = classifyIngredientRegulatoryTier(entry, rawName);
    if (!cls) continue;
    const displayName = entry?.name || rawName;
    const key = canonicalProhibitedName(displayName);
    if (!key) continue;

    if (cls.tier === 'banned_health') {
      if (!seenProhibited.has(key)) {
        seenProhibited.add(key);
        prohibited.push(displayName);
      }
    } else if (cls.tier === 'regional_eu_ban') {
      if (!seenRegional.has(key)) {
        seenRegional.add(key);
        regionalBanned.push({
          name: displayName,
          tier: cls.tier,
          labelRu: cls.labelRu,
          labelEn: cls.labelEn,
          reasonRu: cls.reasonRu,
          reasonEn: cls.reasonEn,
          triggersSensitiveSkin: cls.triggersSensitiveSkin,
          aerosolWarning: cls.aerosolWarning,
        });
      }
    } else if (cls.tier === 'eco_restricted') {
      if (!seenEco.has(key)) {
        seenEco.add(key);
        ecoRestricted.push({
          name: displayName,
          tier: cls.tier,
          labelRu: cls.labelRu,
          labelEn: cls.labelEn,
          reasonRu: cls.reasonRu,
          reasonEn: cls.reasonEn,
          triggersSensitiveSkin: cls.triggersSensitiveSkin,
          aerosolWarning: cls.aerosolWarning,
        });
      }
    }
  }

  return { prohibited, regionalBanned, ecoRestricted };
}
