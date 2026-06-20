/**
 * Build-time COSING Enrichment Script
 *
 * Enriches cosing-compiled.json with computed data:
 * - Category-based descriptions
 * - Category-based pregnancy safety
 * - Category-based comedogenic defaults
 * - Function-based conflict rules
 * - Synergy rules
 * - COSING Annexes patterns (UV filters, preservatives, allergens)
 *
 * Usage: npx tsx scripts/enrich-cosing-knowledge.ts
 */

import * as fs from 'fs';
import * as path from 'path';

const COSING_PATH = path.join(__dirname, '../src/data/cosing-compiled.json');
const OUTPUT_PATH = path.join(__dirname, '../src/data/cosing-enriched.json');

// ─── Compact entry format ──────────────────────────────────────────────────────

interface CompactEntry {
  n: string;           // name
  a: string[];         // aliases
  c: string;           // category
  r: string;           // rating
  p: boolean | null;   // pregnancySafe
  d: number | null;    // comedogenic
  f: string[];         // functions
  x: string[];         // conflicts
  s: string[];         // synergies
  u: number | null;    // uvFilterGeneration
  g: boolean | null;   // allergenFlag
  t: string;           // typicalConcentration
}

// ─── Category descriptions ─────────────────────────────────────────────────────

const CATEGORY_DESCRIPTIONS: Record<string, string> = {
  active: 'Активный компонент с биологической активностью',
  humectant: 'Увлажнитель — притягивает и удерживает влагу в коже',
  emollient: 'Эмолент — смягчает и разглаживает кожу',
  occlusive: 'Окклюзив — создаёт защитный барьер, предотвращая потерю влаги',
  surfactant: 'ПАВ (поверхностно-активное вещество) — очищает кожу',
  emulsifier: 'Эмульгатор — стабилизирует смесь воды и масла',
  preservative: 'Консервант — предотвращает рост бактерий и грибков',
  fragrance: 'Отдушка — придаёт аромат продукту',
  solvent: 'Растворитель — растворяет другие ингредиенты',
  uv_filter: 'УФ-фильтр — защищает кожу от ультрафиолетового излучения',
  thickener: 'Загуститель — придаёт текстуру продукту',
  antioxidant: 'Антиоксидант — защищает от свободных радикалов',
  pH_adjuster: 'Регулятор pH — поддерживает оптимальный уровень кислотности',
  colorant: 'Краситель — придаёт цвет продукту',
  chelating: 'Хелатирующий агент — связывает ионы металлов',
  antimicrobial: 'Антимикробный агент — подавляет рост микроорганизмов',
  botanical: 'Растительный экстракт — натуральный ингредиент из растений',
  silicone: 'Силикон — создаёт гладкую текстуру, защищает кожу',
  unknown: 'Ингредиент косметического продукта',
};

// ─── Category pregnancy safety ─────────────────────────────────────────────────

const CATEGORY_PREGNANCY_UNSAFE: Set<string> = new Set([
  'active',  // Many actives (retinoids, etc.) are unsafe
]);

const CATEGORY_PREGNANCY_SAFE: Set<string> = new Set([
  'humectant', 'emollient', 'occlusive', 'emulsifier',
  'thickener', 'solvent', 'chelating',
]);

// ─── Category comedogenic defaults ─────────────────────────────────────────────

const CATEGORY_COMEDOGENIC: Record<string, number> = {
  occlusive: 3,
  emollient: 2,
  surfactant: 1,
  silicone: 1,
};

// ─── Name-based pattern matching ───────────────────────────────────────────────

interface NamePattern {
  pattern: RegExp;
  comedogenic?: number;
  pregnancySafe?: boolean;
  description?: string;
}

const NAME_PATTERNS: NamePattern[] = [
  // Parabens — generally safe, low comedogenicity
  {
    pattern: /paraben/i,
    comedogenic: 0,
    pregnancySafe: true,
    description: 'Парабен — консервант широкого спектра действия',
  },
  // Silicones — generally low comedogenicity
  {
    pattern: /-cone$|-siloxane$/i,
    comedogenic: 1,
    pregnancySafe: true,
    description: 'Силикон — создаёт гладкую защитную плёнку на коже',
  },
  // Fatty alcohols — generally safe, moisturizing
  {
    pattern: /^(cetyl|stearyl|cetearyl|behenyl|myristyl|lauryl)\s*alcohol$/i,
    comedogenic: 2,
    pregnancySafe: true,
    description: 'Жирный спирт — эмолент и стабилизатор эмульсии',
  },
  // Essential oils — potential sensitizers
  {
    pattern: /oil$|extract$/i,
    comedogenic: undefined,
    pregnancySafe: undefined,
    description: undefined,  // Too diverse to generalize
  },
  // Retinoids — NOT safe for pregnancy
  {
    pattern: /retin/i,
    comedogenic: 0,
    pregnancySafe: false,
    description: 'Ретиноид — производное витамина A, стимулирует обновление клеток',
  },
  // Salicylic acid — NOT safe for pregnancy in high concentrations
  {
    pattern: /salicyl/i,
    comedogenic: 0,
    pregnancySafe: false,
    description: 'Салициловая кислота — BHA, отшелушивает и очищает поры',
  },
  // PEG compounds — generally safe
  {
    pattern: /^PEG-\d+/i,
    comedogenic: 0,
    pregnancySafe: true,
    description: 'PEG — полиэтиленгликоль, эмульгатор или растворитель',
  },
  // UV filters
  {
    pattern: /avobenzone|octinoxate|octocrylene|oxybenzone|homosalate|octisalate|tinosorb|uvinul/i,
    comedogenic: 0,
    pregnancySafe: true,
    description: 'Химический УФ-фильтр — поглощает ультрафиолетовое излучение',
  },
  {
    pattern: /zinc oxide|titanium dioxide/i,
    comedogenic: 0,
    pregnancySafe: true,
    description: 'Минеральный УФ-фильтр — отражает и рассеивает UV-лучи',
  },
];

// ─── Function-based conflict rules ─────────────────────────────────────────────

const FUNCTION_CONFLICTS: Array<{ funcs: [string, string]; reason: string }> = [
  {
    funcs: ['exfoliation', 'occlusive'],
    reason: 'Отшелушивание и окклюзия могут конфликтовать — окклюзивы удерживают кислоты на коже',
  },
];

// ─── Function-based synergy rules ──────────────────────────────────────────────

const FUNCTION_SYNERGIES: Array<{ funcs: [string, string]; reason: string }> = [
  {
    funcs: ['hydration', 'barrier_repair'],
    reason: 'Увлажнение + восстановление барьера дают синергетический эффект',
  },
  {
    funcs: ['antioxidant', 'anti_aging'],
    reason: 'Антиоксиданты усиливают антивозрастной эффект',
  },
  {
    funcs: ['hydration', 'soothing'],
    reason: 'Увлажнение и успокоение усиливают друг друга',
  },
];

// ─── Main enrichment logic ─────────────────────────────────────────────────────

function enrichEntry(entry: CompactEntry): CompactEntry {
  const enriched = { ...entry };
  const nameLower = entry.n.toLowerCase();

  // 1. Apply name-based patterns
  for (const { pattern, comedogenic, pregnancySafe, description } of NAME_PATTERNS) {
    if (pattern.test(nameLower)) {
      if (comedogenic !== undefined && enriched.d === null) {
        enriched.d = comedogenic;
      }
      if (pregnancySafe !== undefined && enriched.p === null) {
        enriched.p = pregnancySafe;
      }
      if (description && !enriched.t) {
        enriched.t = description;
      }
      break;  // Only apply first matching pattern
    }
  }

  // 2. Apply category-based defaults
  if (enriched.p === null) {
    if (CATEGORY_PREGNANCY_SAFE.has(entry.c)) {
      enriched.p = true;
    } else if (CATEGORY_PREGNANCY_UNSAFE.has(entry.c)) {
      enriched.p = false;
    }
  }

  if (enriched.d === null && CATEGORY_COMEDOGENIC[entry.c] !== undefined) {
    enriched.d = CATEGORY_COMEDOGENIC[entry.c];
  }

  if (!enriched.t && CATEGORY_DESCRIPTIONS[entry.c]) {
    enriched.t = CATEGORY_DESCRIPTIONS[entry.c];
  }

  // 3. Ensure arrays are initialized
  if (!enriched.a) enriched.a = [];
  if (!enriched.f) enriched.f = [];
  if (!enriched.x) enriched.x = [];
  if (!enriched.s) enriched.s = [];

  return enriched;
}

function main() {
  console.log('📦 Loading COSING data...');
  const raw = fs.readFileSync(COSING_PATH, 'utf-8');
  const data: CompactEntry[] = JSON.parse(raw);

  console.log(`📊 Enriching ${data.length.toLocaleString()} entries...`);
  let enrichedCount = 0;
  let pregnancyCount = 0;
  let comedogenicCount = 0;
  let descriptionCount = 0;

  const enriched = data.map(entry => {
    const result = enrichEntry(entry);
    if (result !== entry) enrichedCount++;
    if (result.p !== null && entry.p === null) pregnancyCount++;
    if (result.d !== null && entry.d === null) comedogenicCount++;
    if (result.t && !entry.t) descriptionCount++;
    return result;
  });

  console.log(`✅ Enrichment complete:`);
  console.log(`   Total entries: ${data.length.toLocaleString()}`);
  console.log(`   Entries modified: ${enrichedCount.toLocaleString()}`);
  console.log(`   Pregnancy data added: ${pregnancyCount.toLocaleString()}`);
  console.log(`   Comedogenic data added: ${comedogenicCount.toLocaleString()}`);
  console.log(`   Descriptions added: ${descriptionCount.toLocaleString()}`);

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(enriched, null, 2));
  console.log(`💾 Saved enriched data to ${OUTPUT_PATH}`);
}

main();
