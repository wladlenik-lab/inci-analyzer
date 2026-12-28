/**
 * build-cosing-only.ts
 *
 * Compiles the locally retained CosIng inventory snapshot
 * (data/cosing-2026-full.json) and fresh official EU Annex exports into the compact
 * browser-bundleable format (src/data/cosing-compiled.json).
 *
 * It does not reconstruct the Inventory by crawling search results. The dated
 * Annex CSV source hashes and this snapshot's hash are recorded in the manifest.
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
import { createHash } from "node:crypto";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { findUvFilter, isUvFilterIdentity } from "../src/data/uvRegistry";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const INPUT = resolve(ROOT, "data", "cosing-2026-full.json");
const OUTPUT = resolve(ROOT, "src", "data", "cosing-compiled.json");
const REGULATORY_INPUT = resolve(ROOT, "src", "data", "eu-cosmetic-regulation.json");
const ALLERGEN_INPUT = resolve(ROOT, "src", "data", "fragrance-allergens.json");

// ─── COSING raw entry shape ────────────────────────────────────────────────
interface CosignRawEntry {
  inciName: string;
  nameOfCommonIngredientsGlossary?: string;
  functionName?: string;
  functions?: string[] | string;
  casNumber?: string;
  ecNumber?: string;
  chemicalDescription?: string;
  status?: string;   // "Active" | "Inactive" | undefined
  perfuming?: string; // "Y" | "N"
}

// ─── Output compact entry (matches cosingDecode.ts CompactEntry) ───────────
interface CompactEntry {
  n: string;   // name
  a?: string[]; // aliases
  c: string;   // category
  r: string;   // rating
  p?: boolean | "c" | null; // pregnancySafe
  d?: number | null;        // comedogenic
  f: string[]; // functions
  x?: string[]; // conflicts
  s?: string[]; // synergies
  u?: number | null; // uvFilterGeneration
  g?: boolean | null; // allergenFlag
  t?: string;   // typicalConcentration
  ca?: string[]; // CAS numbers from CosIng / EU Annexes
  ec?: string[]; // EC numbers from CosIng / EU Annexes
  v?: CompactRegulatoryEntry[];
}

function stripDefaults(entry: CompactEntry): CompactEntry {
  const out: CompactEntry = {
    n: entry.n,
    c: entry.c,
    r: entry.r,
    f: entry.f,
  };
  if (entry.a && entry.a.length > 0) out.a = entry.a;
  if (entry.p != null) out.p = entry.p;
  if (entry.d != null) out.d = entry.d;
  if (entry.x && entry.x.length > 0) out.x = entry.x;
  if (entry.s && entry.s.length > 0) out.s = entry.s;
  if (entry.u != null) out.u = entry.u;
  if (entry.g != null) out.g = entry.g;
  if (entry.t) out.t = entry.t;
  if (entry.ca && entry.ca.length > 0) out.ca = entry.ca;
  if (entry.ec && entry.ec.length > 0) out.ec = entry.ec;
  if (entry.v && entry.v.length > 0) out.v = entry.v;
  return out;
}

interface RegulatoryRecord {
  annex: "II" | "III" | "V" | "VI";
  referenceNumber: string;
  chemicalName: string;
  commonIngredientName: string;
  casNumbers: string[];
  ecNumbers: string[];
  productTypes: string;
  maximumConcentration: string;
  otherConditions: string;
  labelConditions: string;
  regulation: string;
  identifiedIngredients: string[];
}

interface CompactRegulatoryEntry {
  a: "II" | "III" | "V" | "VI";
  r: string;
  ca: string[];
  ec: string[];
  m: string;
  p: string;
  c: string;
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
  // A light stabilizer protects the formula from light; Annex VI and the
  // canonical UV registry alone determine whether the substance is a UV filter.
  if (fn === "light stabilizer") return "additive";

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

  // Hair and nail functions describe product role, not plant origin.
  if (fn === "hair conditioning" || fn === "eyelash conditioning" || fn === "nail conditioning" || fn === "detangling") return "emollient";
  if (fn === "hair fixing" || fn === "nail sculpting") return "additive";
  if (fn === "hair dyeing" || fn === "hair waving or straightening") return "additive";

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
  "hair waving or straightening": "hair_waving",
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

function categoryFromRegulatoryFunctions(functionName: string, perfuming: boolean): Category {
  const mapped = selectCategory(functionName, perfuming);
  return mapped;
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
const allergenData = JSON.parse(readFileSync(ALLERGEN_INPUT, "utf8")) as {
  records: Array<{ labelNames: string[]; casNumbers: string[]; ecNumbers: string[]; annexReference: string }>;
  legacyRecords?: Array<{ legacyName: string; casNumbers: string[] }>;
};
const FRAGRANCE_ALLERGENS = new Set(
  allergenData.records.flatMap((record) => record.labelNames.map(canonicalName)),
);
const LEGACY_FRAGRANCE_ALLERGENS = new Set(
  (allergenData.legacyRecords ?? []).map((record) => canonicalName(record.legacyName)),
);
const ALL_FRAGRANCE_ALLERGEN_CAS = new Set([
  ...allergenData.records.flatMap((record) => record.casNumbers),
  ...(allergenData.legacyRecords ?? []).flatMap((record) => record.casNumbers),
]);

const regulatoryData = JSON.parse(readFileSync(REGULATORY_INPUT, "utf8")) as { records: RegulatoryRecord[] };
const regulatoryByCas = new Map<string, RegulatoryRecord[]>();
const regulatoryByEc = new Map<string, RegulatoryRecord[]>();
const regulatoryByName = new Map<string, RegulatoryRecord[]>();
for (const record of regulatoryData.records) {
  const names = [record.commonIngredientName, ...record.identifiedIngredients, record.chemicalName];
  for (const rawName of names) {
    const key = canonicalName(rawName);
    if (!key || key === "-") continue;
    regulatoryByName.set(key, [...(regulatoryByName.get(key) ?? []), record]);
  }
  for (const cas of record.casNumbers) regulatoryByCas.set(cas, [...(regulatoryByCas.get(cas) ?? []), record]);
  for (const ec of record.ecNumbers) regulatoryByEc.set(ec, [...(regulatoryByEc.get(ec) ?? []), record]);
}

function canonicalName(value: string): string {
  return (value || "").toLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim().replace(/[.;]+$/, "");
}

function splitIdentifiers(value: string | undefined): string[] {
  return [...new Set((value ?? "").split(/[;/]/).map((part) => part.trim()).filter((part) => part && part !== "-"))];
}

function regulatoryFor(entry: CosignRawEntry): CompactRegulatoryEntry[] {
  const names = [entry.inciName, entry.nameOfCommonIngredientsGlossary ?? ""].map(canonicalName).filter(Boolean);
  const cas = splitIdentifiers(entry.casNumber);
  const ec = splitIdentifiers(entry.ecNumber);
  const found = new Map<string, RegulatoryRecord>();
  for (const name of names) for (const record of regulatoryByName.get(name) ?? []) found.set(`${record.annex}:${record.referenceNumber}`, record);
  for (const number of cas) for (const record of regulatoryByCas.get(number) ?? []) found.set(`${record.annex}:${record.referenceNumber}`, record);
  for (const number of ec) for (const record of regulatoryByEc.get(number) ?? []) found.set(`${record.annex}:${record.referenceNumber}`, record);
  return [...found.values()].map((record) => ({
    a: record.annex,
    r: record.referenceNumber,
    ca: record.casNumbers,
    ec: record.ecNumbers,
    m: record.maximumConcentration,
    p: record.productTypes,
    c: [record.otherConditions, record.labelConditions].filter(Boolean).join("\n"),
  }));
}

/**
 * Annex V sometimes calls the same preservative by its chemical name and
 * gives the INCI in `identifiedIngredients` (for example 2-Phenoxyethanol →
 * PHENOXYETHANOL). Re-key only when that official INCI is present in the
 * retained Inventory snapshot, preserving the chemical spelling as an alias.
 */
function canonicalInventoryNameFromAnnexV(
  sourceName: string,
  inventoryNames: ReadonlyMap<string, string>,
): string {
  const sourceKey = canonicalName(sourceName);
  const records = regulatoryByName.get(sourceKey) ?? [];
  const candidates = new Set<string>();
  for (const record of records) {
    if (record.annex !== "V" || canonicalName(record.chemicalName) !== sourceKey) continue;
    for (const identified of record.identifiedIngredients) {
      const inventoryName = inventoryNames.get(canonicalName(identified));
      if (inventoryName && canonicalName(inventoryName) !== sourceKey) candidates.add(inventoryName);
    }
  }
  return candidates.size === 1 ? [...candidates][0] : sourceName;
}

// ─── Name normalization ──────────────────────────────────────────────────
function normalizeName(raw: string): string {
  return (raw || "").trim();
}

const BOTANICAL_PART = /\b(?:leaf|leaves|root|roots|flower|fruit|seed|bark|wood|peel|kernel|herb|plant|whole|stem|tuber|bulb|bud|twig|branch|grass|algae|alga|moss|mushroom|pulp|juice|extract|oil|water|ferment|resin|sap|pollen|gum|nectar|rhizome)\b/i;
const NON_BOTANICAL_PREFIX = /^(?:hydrolyzed|sodium|potassium|calcium|magnesium|zinc|iron|copper|poly|peg-|ppg-|di-|tri-|tetra-|penta-|hexa-|octa-|iso-|mineral\s+oil\b|paraffin\b|hydrogenated\s+poly|benzyl\s+)/i;
const NON_BOTANICAL_ORIGIN = /\b(?:homo sapiens|human|animal|equine|equus|porcine|sus|bovine|bos|ovine|ovis|cervus|capra hircus|gallus|fish|salmon|gadus|silk|milk|egg|honey|beeswax|royal jelly|abalone|sulculus|haliotis|mollusc|mollusk|caviar|sponge|pearl|conchiolin|placenta|snail|saccharomyces|yeast|lactobacillus|bifida)\b/i;

/** Plant-part INCI names are botanical; technological hair functions are not. */
function isBotanicalInciName(name: string): boolean {
  return (
    !NON_BOTANICAL_PREFIX.test(name) &&
    !NON_BOTANICAL_ORIGIN.test(name) &&
    /^[A-Z][A-Z'-]+\s+[A-Z][A-Z'-]+/i.test(name) &&
    BOTANICAL_PART.test(name)
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────
function main() {
  console.log(`📂 Reading retained CosIng snapshot: ${INPUT}`);
  const rawBytes = readFileSync(INPUT);
  const raw: CosignRawEntry[] = JSON.parse(rawBytes.toString("utf-8"));
  const inventoryHash = createHash("sha256").update(rawBytes).digest("hex");
  const inventoryNames = new Map(
    raw.filter((entry) => entry.inciName?.trim()).map((entry) => [canonicalName(entry.inciName), entry.inciName.trim()]),
  );
  console.log(`   Source entries: ${raw.length.toLocaleString()}`);

  const previous = JSON.parse(readFileSync(OUTPUT, "utf8")) as CompactEntry[];
  const previousByName = new Map(previous.map((entry) => [canonicalName(entry.n), entry]));

  let skipped = 0;
  const transformed: CompactEntry[] = [];

  for (const entry of raw) {
    const sourceName = normalizeName(entry.inciName);
    if (!sourceName) { skipped++; continue; }
    const rawName = canonicalInventoryNameFromAnnexV(sourceName, inventoryNames);

    const isPerfuming = entry.perfuming === "Y";
    const functionName = Array.isArray(entry.functions) ? entry.functions.join("; ") : (entry.functionName || entry.functions || "");
    let category = categoryFromRegulatoryFunctions(functionName, isPerfuming);
    if (isBotanicalInciName(rawName)) category = "botanical";
    const prev = previousByName.get(canonicalName(rawName));
    let rating = entry.status ? mapRating(entry.status) : (prev?.r ?? "unknown");
    const pregnancy = prev?.p ?? null;

    // Build aliases: add glossary name + common aliases
    const aliases: string[] = [];
    if (canonicalName(sourceName) !== canonicalName(rawName)) aliases.push(sourceName);
    const glossaryName = normalizeName(entry.nameOfCommonIngredientsGlossary || "");
    if (glossaryName && glossaryName.toLowerCase() !== rawName.toLowerCase()) {
      aliases.push(glossaryName);
    }
    const commonAliases = COMMON_ALIASES[rawName] || [];
    for (const alias of commonAliases) {
      if (!aliases.includes(alias)) aliases.push(alias);
    }

    // Map functions
    const functions = mapFunctions(functionName);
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

    const regulatory = regulatoryFor(entry);
    const casNumbers = splitIdentifiers(entry.casNumber);
    const ecNumbers = splitIdentifiers(entry.ecNumber);
    const uv = findUvFilter(rawName);
    const inAnnexVI = isUvFilterIdentity(rawName, casNumbers);
    if (uv || inAnnexVI) {
      category = "uv_filter";
      if (!functions.includes("uv_protection")) functions.push("uv_protection");
    }
    else if (category === "uv_filter") category = "other";

    // Allergen detection: exact INCI/CAS identity from Annex III.
    let allergenFlag: boolean | null = null;
    if (
      FRAGRANCE_ALLERGENS.has(canonicalName(rawName)) ||
      LEGACY_FRAGRANCE_ALLERGENS.has(canonicalName(rawName)) ||
      casNumbers.some((cas) => ALL_FRAGRANCE_ALLERGEN_CAS.has(cas))
    ) {
      allergenFlag = true;
      if (rating === "good" || rating === "unknown") rating = "warning";
    }

    // UV filter generation
    let uvFilterGeneration: number | null = null;
    if (uv) {
      uvFilterGeneration = uv.generation;
    }
    if (!inAnnexVI) {
      const uvProtectionIndex = functions.indexOf("uv_protection");
      if (uvProtectionIndex >= 0) functions.splice(uvProtectionIndex, 1);
    }

    transformed.push({
      n: rawName,
      a: aliases,
      c: category,
      r: rating,
      p: pregnancy,
      d: null,
      f: functions,
      x: [],
      s: [],
      u: uvFilterGeneration,
      g: allergenFlag,
      t: "",
      ca: [...new Set([...casNumbers, ...regulatory.flatMap((r) => r.ca)])],
      ec: [...new Set([...ecNumbers, ...regulatory.flatMap((r) => r.ec)])],
      v: regulatory,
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
      const keep = np < ep || (np === ep && e.f.length > existing.f.length) ? e : existing;
      const other = keep === existing ? e : existing;
      keep.a = [...new Set([...(keep.a ?? []), ...(other.a ?? [])])];
      keep.f = [...new Set([...keep.f, ...other.f])];
      keep.ca = [...new Set([...(keep.ca ?? []), ...(other.ca ?? [])])];
      keep.ec = [...new Set([...(keep.ec ?? []), ...(other.ec ?? [])])];
      const mergedRegulatory = new Map(
        [...(keep.v ?? []), ...(other.v ?? [])].map((item) => [`${item.a}:${item.r}`, item]),
      );
      keep.v = [...mergedRegulatory.values()];
      keep.u ??= other.u;
      if (keep.g == null) keep.g = other.g;
      deduped.set(key, keep);
    } else {
      deduped.set(key, e);
    }
  }

  const result = Array.from(deduped.values()).map(stripDefaults);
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
  const manifestPath = resolve(ROOT, "data", "cosing-official-2026-12-21", "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, unknown>;
  manifest.inventory = {
    sourceFile: "data/cosing-2026-full.json",
    sha256: inventoryHash,
    rows: raw.length,
    snapshotDate: "2026-10-08",
    note: "Retained local CosIng Inventory snapshot. The current public API exposes no bulk Inventory CSV endpoint; this workflow does not crawl search results to reconstruct one.",
  };
  manifest.compiledInventory = {
    sourceFile: "src/data/cosing-compiled.json",
    sha256: createHash("sha256").update(readFileSync(OUTPUT)).digest("hex"),
    rows: result.length,
    categories: Object.fromEntries([...cats.entries()].sort(([a], [b]) => a.localeCompare(b))),
  };
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  console.log(`\n🏛️  Source: retained CosIng snapshot + official Annex II/III/V/VI exports`);
  console.log(`   inventory sha256: ${inventoryHash} | rows: ${raw.length}`);
}

main();
