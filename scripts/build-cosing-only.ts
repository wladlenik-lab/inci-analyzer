/**
 * build-cosing-only.ts
 *
 * Compiles the official COSING 2026 ingredient registry
 * (data/cosing-raw-2026.json, 36,493 entries) into the compact
 * browser-bundleable format (src/data/cosing-compiled.json).
 *
 * This script ONLY uses verified COSING 2026 data — no OBF scraped
 * entries, no auto-generated noise, no Wikipedia/Wikidata blending.
 *
 * Run: npx tsx scripts/build-cosing-only.ts
 *
 * Output compact key reference:
 *   n = name (inciName)
 *   a = aliases (nameOfCommonIngredientsGlossary when different)
 *   c = category (mapped from functionName)
 *   r = rating  ("good" | "warning" | "unknown")
 *   p = pregnancySafe (null — not in COSING)
 *   d = comedogenic (null — not in COSING)
 *   f = functions[] (mapped COSING function labels)
 *   x = conflicts[] (empty — not in COSING)
 *   s = synergies[] (empty — not in COSING)
 *   u = uvFilterGeneration (1|2|3|null)
 *   g = allergenFlag (true for known fragrance allergens)
 *   t = typicalConcentration ("")
 */

import { readFileSync, writeFileSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const INPUT = resolve(ROOT, "data", "cosing-raw-2026.json");
const OUTPUT = resolve(ROOT, "src", "data", "cosing-compiled.json");

// ─── COSING raw entry shape ────────────────────────────────────────────────
interface CosignRawEntry {
  inciName: string;
  nameOfCommonIngredientsGlossary?: string;
  functionName?: string;
  chemicalDescription?: string;
  status?: string;   // "Active" | "Inactive" | undefined
  perfuming?: string; // "Y" | "N"
}

// ─── Output compact entry (matches cosingLoader.ts CompactEntry) ──────────
interface CompactEntry {
  n: string;   // name
  a: string[]; // aliases
  c: string;   // category
  r: string;   // rating
  p: null;     // pregnancySafe
  d: null;     // comedogenic
  f: string[]; // functions
  x: string[]; // conflicts
  s: string[]; // synergies
  u: number | null; // uvFilterGeneration
  g: boolean | null; // allergenFlag
  t: string;   // typicalConcentration
}

// ─── Category mapping from COSING functionName ─────────────────────────────
type Category =
  | "active" | "emollient" | "surfactant" | "uv_filter" | "antioxidant"
  | "soothing" | "humectant" | "peptide" | "protein" | "amino_acid"
  | "botanical" | "preservative" | "emulsifier" | "fragrance" | "silicone"
  | "additive" | "moisturizer" | "other";

/**
 * Maps a single COSING function string (lowercase, trimmed) to our category.
 * Returns null if the function maps to no recognised category.
 */
function mapFnToCategory(fn: string): Category | null {
  if (!fn) return null;

  // UV filters
  if (fn === "uv absorber" || fn === "uv filter") return "uv_filter";
  if (fn === "light stabilizer") return "uv_filter";

  // Antioxidant
  if (fn === "antioxidant") return "antioxidant";

  // Preservative
  if (fn === "preservative" || fn === "antimicrobial") return "preservative";

  // Fragrance
  if (fn === "fragrance" || fn === "perfuming" || fn === "flavouring") return "fragrance";

  // Surfactant / cleansing
  if (
    fn.startsWith("surfactant") ||
    fn === "cleansing" ||
    fn === "foaming" ||
    fn === "emulsion stabilising"
  ) return "surfactant";

  // Emollient
  if (
    fn === "skin conditioning - emollient" ||
    fn === "skin conditioning - occlusive" ||
    fn === "refatting" ||
    fn === "smoothing" ||
    fn === "slip modifier"
  ) return "emollient";

  // Humectant / moisturizer
  if (fn === "humectant" || fn === "skin conditioning - humectant") return "humectant";
  if (fn === "moisturising") return "moisturizer";

  // Soothing
  if (fn === "soothing" || fn === "refreshing" || fn === "tonic") return "soothing";

  // General skin conditioning → emollient
  if (
    fn === "skin conditioning" ||
    fn === "skin conditioning - miscellaneous" ||
    fn === "skin protecting"
  ) return "emollient";

  // Film-forming / binding / additive type
  if (
    fn === "film forming" ||
    fn === "binding" ||
    fn === "bulking" ||
    fn === "viscosity controlling" ||
    fn === "gel forming" ||
    fn === "opacifying" ||
    fn === "plasticiser" ||
    fn === "pearlescent" ||
    fn === "anticaking" ||
    fn === "solvent" ||
    fn === "buffering" ||
    fn === "ph adjusters" ||
    fn === "denaturant" ||
    fn === "chelating" ||
    fn === "propellant" ||
    fn === "dispersing non-surfactant" ||
    fn === "surface modifier" ||
    fn === "antifoaming" ||
    fn === "anticorrosive" ||
    fn === "antistatic"
  ) return "additive";

  // Botanical / hair
  if (
    fn === "hair conditioning" ||
    fn === "hair dyeing" ||
    fn === "hair fixing" ||
    fn === "hair waving or straightening" ||
    fn === "eyelash conditioning" ||
    fn === "nail conditioning" ||
    fn === "nail sculpting" ||
    fn === "detangling"
  ) return "botanical";

  // Exfoliating / keratolytic → active
  if (
    fn === "exfoliating" ||
    fn === "keratolytic" ||
    fn === "bleaching" ||
    fn === "tanning" ||
    fn === "depilatory" ||
    fn === "epilating" ||
    fn === "reducing" ||
    fn === "oxidising"
  ) return "active";

  // Colorant
  if (fn === "colorant") return "additive";

  // Deodorant / antiperspirant
  if (fn === "deodorant" || fn === "antiperspirant" || fn === "astringent") return "active";

  // Abrasive, absorbent
  if (fn === "abrasive" || fn === "absorbent") return "additive";

  // Oral, anti-sebum, etc.
  if (fn === "oral care" || fn === "anti-sebum" || fn === "anti-seborrheic" || fn === "antiplaque") return "active";

  // Adhesive, lytic, cmr → other
  return null;
}

/**
 * Picks the best category from a multi-value functionName string like
 * "SKIN CONDITIONING - EMOLLIENT; SKIN CONDITIONING"
 */
function selectCategory(functionName: string, isPerfuming: boolean): Category {
  if (isPerfuming) return "fragrance";

  if (!functionName) return "other";

  const parts = functionName.split(";").map(p => p.trim().toLowerCase()).filter(Boolean);

  // Priority order: uv_filter > preservative > surfactant > antioxidant > active > humectant > emollient > fragrance > moisturizer > soothing > botanical > additive > other
  const priorities: Category[] = [
    "uv_filter", "preservative", "surfactant", "antioxidant",
    "active", "humectant", "emollient", "fragrance",
    "moisturizer", "soothing", "botanical", "additive", "other",
  ];

  // collect all mapped categories
  const mapped = new Set<Category>();
  for (const fn of parts) {
    const cat = mapFnToCategory(fn);
    if (cat) mapped.add(cat);
  }

  for (const prio of priorities) {
    if (mapped.has(prio)) return prio;
  }

  return "other";
}

// ─── Map COSING functionName parts to our internal function labels ─────────
const COSING_FN_TO_INTERNAL: Record<string, string> = {
  "cleansing": "cleansing",
  "surfactant - cleansing": "cleansing",
  "foaming": "foaming",
  "surfactant - foam boosting": "foaming",
  "surfactant - emulsifying": "emulsifying",
  "emulsion stabilising": "emulsifying",
  "surfactant": "cleansing",
  "surfactant - dispersing": "cleansing",
  "surfactant - hydrotrope": "cleansing",
  "surfactant - solubilizing": "cleansing",
  "humectant": "hydration",
  "skin conditioning - humectant": "hydration",
  "moisturising": "hydration",
  "skin conditioning - emollient": "emollient",
  "skin conditioning - occlusive": "barrier_repair",
  "skin conditioning": "emollient",
  "skin conditioning - miscellaneous": "emollient",
  "skin protecting": "barrier_repair",
  "refatting": "emollient",
  "smoothing": "emollient",
  "slip modifier": "emollient",
  "antioxidant": "antioxidant",
  "soothing": "soothing",
  "refreshing": "soothing",
  "tonic": "soothing",
  "preservative": "preservative",
  "antimicrobial": "preservative",
  "uv absorber": "uv_protection",
  "uv filter": "uv_protection",
  "light stabilizer": "uv_protection",
  "fragrance": "fragrance",
  "perfuming": "fragrance",
  "flavouring": "fragrance",
  "colorant": "colorant",
  "film forming": "film_forming",
  "binding": "binding",
  "gel forming": "gelling",
  "viscosity controlling": "thickener",
  "exfoliating": "exfoliation",
  "keratolytic": "exfoliation",
  "bleaching": "brightening",
  "tanning": "tanning",
  "hair conditioning": "conditioning",
  "hair dyeing": "hair_dyeing",
  "hair fixing": "hair_fixing",
  "detangling": "detangling",
  "eyelash conditioning": "conditioning",
  "antiperspirant": "antiperspirant",
  "deodorant": "deodorant",
  "astringent": "astringent",
  "antistatic": "antistatic",
  "oral care": "oral_care",
  "antiplaque": "oral_care",
  "anti-sebum": "sebum_control",
  "anti-seborrheic": "sebum_control",
  "abrasive": "abrasive",
  "buffering": "buffering",
  "chelating": "chelating",
  "solvent": "solvent",
  "opacifying": "opacifying",
  "bulking": "bulking",
  "absorbent": "absorbent",
  "pearlescent": "pearlescent",
  "denaturant": "denaturant",
  "ph adjusters": "buffering",
  "reducing": "reducing",
  "oxidising": "oxidising",
  "depilatory": "depilatory",
  "epilating": "epilating",
};

function mapFunctions(functionName: string): string[] {
  if (!functionName) return [];
  const parts = functionName.split(";").map(p => p.trim().toLowerCase()).filter(Boolean);
  const result = new Set<string>();
  for (const fn of parts) {
    const mapped = COSING_FN_TO_INTERNAL[fn];
    if (mapped) result.add(mapped);
  }
  return [...result];
}

// ─── Status → rating ───────────────────────────────────────────────────────
function mapRating(status: string | undefined): string {
  if (status === "Active") return "good";
  if (status === "Inactive") return "warning";
  return "unknown";
}

// ─── UV filter generation ─────────────────────────────────────────────────
const UV_GEN1 = [
  "benzophenone-3", "benzophenone-4", "oxybenzone", "sulisobenzone",
  "octinoxate", "ethylhexyl methoxycinnamate", "octyl methoxycinnamate",
  "homosalate", "octisalate", "ethylhexyl salicylate", "octyl salicylate",
  "ensulizole", "phenylbenzimidazole sulfonic acid", "padimate o", "paba",
];
const UV_GEN3 = [
  "tinosorb", "mexoryl", "ecamsule", "drometrizole trisiloxane",
  "bis-ethylhexyloxyphenol", "bisoctrizole", "methylene bis-benzotriazolyl",
  "ethylhexyl triazone", "diethylamino hydroxybenzoyl",
  "diethylhexyl butamido triazone", "bemotrizinol", "uvinul", "avobenzone",
  "butyl methoxydibenzoylmethane",
];

function getUvGeneration(name: string): number {
  const lower = name.toLowerCase();
  if (UV_GEN3.some(p => lower.includes(p))) return 3;
  if (UV_GEN1.some(p => lower.includes(p))) return 1;
  return 2;
}

function isUvFilter(category: string): boolean {
  return category === "uv_filter";
}

// ─── Category + function overrides for key actives COSING under-classifies ─
// COSING sometimes lists actives as "skin conditioning" or "smoothing"
// because it's a regulatory function registry, not a cosmetic science DB.
// These overrides fix the most important cases for analyzer UX.

// Common aliases not present in COSING glossary
const COMMON_ALIASES: Record<string, string[]> = {
  "BUTYROSPERMUM PARKII BUTTER": ["shea butter", "butyrospermum parkii"],
};

const CATEGORY_OVERRIDES: Record<string, { category: Category; functions?: string[] }> = {
  // Vitamins / actives
  "niacinamide":                { category: "active", functions: ["brightening", "sebum_control", "barrier_repair"] },
  "retinol":                    { category: "active", functions: ["anti_aging", "cell_renewal", "exfoliation"] },
  "retinyl palmitate":          { category: "active", functions: ["anti_aging", "cell_renewal"] },
  "retinyl acetate":            { category: "active", functions: ["anti_aging", "cell_renewal"] },
  // D-38: CosIng перечисляет остальные формы ретиноидов как emollient/skin
  // conditioning, и у средства на ретинале (Medik8 Crystal Retinal) антивозрастная
  // ось исчезала. Список форм = тот же, что в реестре беременности (retinoids.ts).
  "retinal":                    { category: "active", functions: ["anti_aging", "cell_renewal"] },
  "retinyl retinoate":          { category: "active", functions: ["anti_aging", "cell_renewal"] },
  "retinyl propionate":         { category: "active", functions: ["anti_aging", "cell_renewal"] },
  "retinyl linoleate":          { category: "active", functions: ["anti_aging", "cell_renewal"] },
  "hydroxypinacolone retinoate": { category: "active", functions: ["anti_aging", "cell_renewal"] },
  "ascorbic acid":              { category: "antioxidant", functions: ["brightening", "antioxidant", "anti_aging"] },
  "sodium ascorbyl phosphate":  { category: "antioxidant", functions: ["brightening", "antioxidant"] },
  "ascorbyl glucoside":         { category: "antioxidant", functions: ["brightening", "antioxidant"] },
  "tocopherol":                 { category: "antioxidant", functions: ["antioxidant", "barrier_repair"] },
  "tocopheryl acetate":         { category: "antioxidant", functions: ["antioxidant", "barrier_repair"] },
  "cholesterol":                { category: "emollient", functions: ["barrier_repair", "emollient", "emulsifying"] },
  // Acids / exfoliants
  "salicylic acid":             { category: "active", functions: ["anti_acne", "exfoliation", "pore_care"] },
  "glycolic acid":              { category: "active", functions: ["exfoliation", "brightening", "anti_aging"] },
  "lactic acid":                { category: "active", functions: ["exfoliation", "hydration"] },
  "mandelic acid":              { category: "active", functions: ["exfoliation", "brightening"] },
  "azelaic acid":               { category: "active", functions: ["anti_acne", "brightening", "anti_inflammatory"] },
  "citric acid":                { category: "additive",  functions: ["buffering", "chelating"] },
  // Peptides
  "palmitoyl pentapeptide-4":   { category: "peptide",   functions: ["anti_aging", "firming"] },
  "acetyl hexapeptide-3":       { category: "peptide",   functions: ["anti_aging"] },
  "acetyl hexapeptide-8":       { category: "peptide",   functions: ["anti_aging"] },
  "tripeptide-1":               { category: "peptide",   functions: ["anti_aging"] },
  "palmitoyl tripeptide-1":       { category: "peptide",   functions: ["anti_aging"] },
  "nonapeptide-1":               { category: "peptide",   functions: ["anti_aging"] },
  "hexapeptide-9":               { category: "peptide",   functions: ["anti_aging"] },
  "dipeptide-2":               { category: "peptide",   functions: ["anti_aging"] },
  "copper tripeptide-1":        { category: "peptide",   functions: ["anti_aging", "barrier_repair"] },
  "acetyl tetrapeptide-5":        { category: "peptide",   functions: ["anti_aging"] },
  "adenosine":                   { category: "active",   functions: ["anti_aging"] },
  "hydrolyzed sponge":           { category: "active",   functions: ["anti_aging", "exfoliation", "cell_renewal"] },
  "hydrolyzed elastin":          { category: "active",   functions: ["anti_aging", "hydration"] },
  // Humectants often under-classified
  "glycerin":                   { category: "humectant", functions: ["hydration", "barrier_repair"] },
  "propylene glycol":           { category: "humectant", functions: ["hydration", "solvent"] },
  "butylene glycol":            { category: "humectant", functions: ["hydration", "solvent"] },
  "panthenol":                  { category: "active",    functions: ["soothing", "barrier_repair", "hydration"] },
  "allantoin":                  { category: "soothing",  functions: ["soothing", "barrier_repair"] },
  // Additional humectants
  "biosaccharide gum-1":        { category: "humectant", functions: ["hydration", "soothing"] },
  "fructan":                    { category: "humectant", functions: ["hydration"] },
  "propanediol":                { category: "humectant", functions: ["hydration", "solvent"] },
  "methylpropanediol":          { category: "humectant", functions: ["hydration", "solvent"] },
  "pentylene glycol":           { category: "humectant", functions: ["hydration", "solvent"] },
  "ethylhexylglycerin":         { category: "humectant", functions: ["hydration", "preservative"] },
  // Centella derivatives misclassified in COSING raw export
  "centella asiatica extract":  { category: "botanical", functions: ["soothing", "barrier_repair", "antioxidant"] },
  "asiatic acid":               { category: "active", functions: ["soothing", "barrier_repair", "antioxidant"] },
  "madecassic acid":            { category: "active", functions: ["soothing", "barrier_repair", "antioxidant"] },
  "asiaticoside":               { category: "active", functions: ["soothing", "barrier_repair", "antioxidant"] },
  "madecassoside":              { category: "active", functions: ["soothing", "barrier_repair", "antioxidant"] },
  // Ceramides
  "ceramide np":                { category: "emollient", functions: ["barrier_repair", "emollient"] },
  "ceramide ap":                { category: "emollient", functions: ["barrier_repair", "emollient"] },
  "ceramide eop":               { category: "emollient", functions: ["barrier_repair", "emollient"] },
  "ceramide ns":                { category: "emollient", functions: ["barrier_repair", "emollient"] },
  // UV filters that may be misclassified
  "butyl methoxydibenzoylmethane": { category: "uv_filter", functions: ["uv_protection"] },
  "1-(4-tert-butylphenyl)-3-(4-methoxyphenyl) propane-1,3-dione": { category: "uv_filter", functions: ["uv_protection"] },
  "palmitoyl grapevine shoot extract": { category: "botanical", functions: ["antioxidant", "brightening", "soothing"] },
  "microcrystalline cellulose": { category: "other", functions: ["absorbent", "viscosity_controlling"] },
};

// ─── Fragrance allergens ──────────────────────────────────────────────────
const FRAGRANCE_ALLERGENS = new Set([
  "limonene", "linalool", "citronellol", "geraniol", "citral",
  "eugenol", "farnesol", "coumarin", "benzyl salicylate",
  "benzyl benzoate", "benzyl cinnamate", "benzyl alcohol",
  "anise alcohol", "cinnamal", "cinnamyl alcohol", "isoeugenol",
  "evernia prunastri extract", "evernia furfuracea extract",
  "hydroxycitronellal", "hydroxyisohexyl 3-cyclohexene carboxaldehyde",
  "alpha-isomethyl ionone", "butylphenyl methylpropional",
  "hexyl cinnamal", "methyl 2-octynoate", "tree moss extract",
  "oak moss extract",
]);

// ─── Name normalization ──────────────────────────────────────────────────
function normalizeName(raw: string): string {
  return (raw || "").trim();
}

// ─── Main ─────────────────────────────────────────────────────────────────
function main() {
  console.log(`📂 Reading COSING 2026: ${INPUT}`);
  const raw: CosignRawEntry[] = JSON.parse(readFileSync(INPUT, "utf-8"));
  console.log(`   Source entries: ${raw.length.toLocaleString()}`);

  let skipped = 0;
  const transformed: CompactEntry[] = [];

  for (const entry of raw) {
    const rawName = normalizeName(entry.inciName);
    if (!rawName) { skipped++; continue; }

    const isPerfuming = entry.perfuming === "Y";
    let category = selectCategory(entry.functionName || "", isPerfuming);
    let rating = mapRating(entry.status);

    // Build aliases: add glossary name + common aliases
    const aliases: string[] = [];
    const glossaryName = normalizeName(entry.nameOfCommonIngredientsGlossary || "");
    if (glossaryName && glossaryName.toLowerCase() !== rawName.toLowerCase()) {
      aliases.push(glossaryName);
    }
    const commonAliases = COMMON_ALIASES[rawName] || [];
    for (const alias of commonAliases) {
      if (!aliases.includes(alias)) aliases.push(alias);
    }

    // Map functions
    const functions = mapFunctions(entry.functionName || "");
    // If perfuming:Y but function list doesn't include fragrance yet, add it
    if (isPerfuming && !functions.includes("fragrance")) {
      functions.unshift("fragrance");
    }

    // Apply category/function overrides for key ingredients
    const nameLower = rawName.toLowerCase().replace(/\.$/, "");
    const override = CATEGORY_OVERRIDES[nameLower];
    if (override) {
      category = override.category;
      if (override.functions) {
        functions.length = 0;
        functions.push(...override.functions);
      }
    }

    // Allergen detection
    let allergenFlag: boolean | null = null;
    if (FRAGRANCE_ALLERGENS.has(nameLower)) {
      allergenFlag = true;
      if (rating === "good" || rating === "unknown") rating = "warning";
    }

    // UV filter generation
    let uvFilterGeneration: number | null = null;
    if (isUvFilter(category)) {
      uvFilterGeneration = getUvGeneration(rawName);
    }

    transformed.push({
      n: rawName,
      a: aliases,
      c: category,
      r: rating,
      p: null,
      d: null,
      f: functions,
      x: [],
      s: [],
      u: uvFilterGeneration,
      g: allergenFlag,
      t: "",
    });
  }

  console.log(`   Skipped (no name): ${skipped}`);
  console.log(`   Transformed: ${transformed.length.toLocaleString()}`);

  // Deduplicate by INCI name (case-insensitive, strip trailing dot)
  const ratingPriority: Record<string, number> = { good: 1, warning: 2, bad: 3, unknown: 4 };
  const deduped = new Map<string, CompactEntry>();
  let dups = 0;

  for (const e of transformed) {
    const key = e.n.toLowerCase().trim().replace(/\.$/, "");
    if (!key) continue;
    const existing = deduped.get(key);
    if (existing) {
      dups++;
      const ep = ratingPriority[existing.r] ?? 5;
      const np = ratingPriority[e.r] ?? 5;
      if (np < ep || (np === ep && e.f.length > existing.f.length)) {
        deduped.set(key, e);
      }
    } else {
      deduped.set(key, e);
    }
  }

  const result = Array.from(deduped.values());
  console.log(`   Duplicates merged: ${dups}, Final entries: ${result.length.toLocaleString()}`);

  writeFileSync(OUTPUT, JSON.stringify(result), "utf-8");
  const stats = statSync(OUTPUT);
  console.log(`\n✅ Written: ${OUTPUT}`);
  console.log(`   File size: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);

  // Stats breakdown
  const cats = new Map<string, number>();
  const rats = new Map<string, number>();
  let uv = 0, allergens = 0, withFunctions = 0;
  for (const e of result) {
    cats.set(e.c, (cats.get(e.c) || 0) + 1);
    rats.set(e.r, (rats.get(e.r) || 0) + 1);
    if (e.u != null) uv++;
    if (e.g) allergens++;
    if (e.f.length > 0) withFunctions++;
  }

  console.log("\n📊 Categories:");
  for (const [c, n] of [...cats.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`   ${c}: ${n}`);
  }
  console.log("\n📊 Ratings:");
  for (const [r, n] of [...rats.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`   ${r}: ${n}`);
  }
  console.log(`\n🔆 UV filters: ${uv}`);
  console.log(`⚠️  Allergens flagged: ${allergens}`);
  console.log(`📋 With mapped functions: ${withFunctions} / ${result.length}`);
  console.log(`\n🏛️  Source: Official COSING 2026 Registry only`);
  console.log(`   verified: true | source: "cosing"`);
}

main();
