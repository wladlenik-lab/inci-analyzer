import { supabase } from "../lib/supabase";
import { IngredientDBEntry, IngredientCategory } from "../data/ingredientsDatabase";
import { withRetry } from "../utils/retry";

// ---- In-memory LRU cache for offline resilience ----
const CACHE_MAX = 500;
const cache = new Map<string, IngredientDBEntry | null>();

// ---- Local DB for audit and speed (Phase 4 Professional) ----
const LOCAL_DB: Record<string, Partial<IngredientDBEntry>> = {
  "water": { name: "Water", rating: "good", category: "other", functions: ["solvent"], description: "Основной растворитель в косметике" },
  "aqua": { name: "Water", rating: "good", category: "other", functions: ["solvent"], description: "Основной растворитель в косметике" },
  "glycerin": { name: "Glycerin", rating: "good", category: "humectant", functions: ["hydration"], description: "Классический увлажнитель", minEffectivePct: 3 },
  "sodium cocoyl isethionate": { name: "Sodium Cocoyl Isethionate", rating: "good", category: "surfactant", functions: ["cleansing"], description: "Мягкий ПАВ из кокосового масла" },
  "cocamidopropyl betaine": { name: "Cocamidopropyl Betaine", rating: "good", category: "surfactant", functions: ["cleansing", "foaming"], description: "Мягкий амфотерный ПАВ" },
  "sodium methyl cocoyl taurate": { name: "Sodium Methyl Cocoyl Taurate", rating: "good", category: "surfactant", functions: ["cleansing"], description: "Мягкий анионный ПАВ" },
  "decyl glucoside": { name: "Decyl Glucoside", rating: "good", category: "surfactant", functions: ["cleansing"], description: "Неионогенный ПАВ природного происхождения" },
  "sodium chloride": { name: "Sodium Chloride", rating: "good", category: "additive", functions: ["thickener"], description: "Поваренная соль, загуститель для ПАВ" },
  "citric acid": { name: "Citric Acid", rating: "good", category: "additive", functions: ["ph_adjuster"], description: "Лимонная кислота, регулятор кислотности" },
  "1,2-hexanediol": { name: "1,2-Hexanediol", rating: "good", category: "preservative", functions: ["preservative", "humectant"], description: "Растворитель и консервант" },
  "ethylhexylglycerin": { name: "Ethylhexylglycerin", rating: "good", category: "preservative", functions: ["preservative", "penetration_enhancer"], description: "Мягкий консервант и эмолент" },
  "niacinamide": { name: "Niacinamide", rating: "good", category: "active", functions: ["brightening", "barrier_repair"], description: "Витамин B3", minEffectivePct: 2 },
  "xanthan gum": { name: "Xanthan Gum", rating: "good", category: "additive", functions: ["thickener"], description: "Натуральный загуститель" },
  "panthenol": { name: "Panthenol", rating: "good", category: "active", functions: ["soothing", "hydration"], description: "Провитамин B5" },
  "adenosine": { name: "Adenosine", rating: "good", category: "active", functions: ["anti_aging"], description: "Клеточный активатор, разглаживает морщины" },
  "glyceryl stearate": { name: "Glyceryl Stearate", rating: "good", category: "emulsifier", functions: ["emulsifying"], description: "Популярный эмульгатор" },
  "cholesterol": { name: "Cholesterol", rating: "good", category: "active", functions: ["barrier_repair"], description: "Часть защитного барьера кожи" },
  "phytosphingosine": { name: "Phytosphingosine", rating: "good", category: "active", functions: ["barrier_repair", "anti_acne"], description: "Предшественник керамидов" },
  "bentonite": { name: "Bentonite", rating: "good", category: "other", functions: ["absorbent"], description: "Природная глина для очистки пор" },
  "argania spinosa kernel oil": { name: "Argania Spinosa Kernel Oil", rating: "good", category: "emollient", functions: ["emollient", "hair_conditioning"], description: "Масло арганы" },
  "polyquaternium-10": { name: "Polyquaternium-10", rating: "good", category: "other", functions: ["hair_conditioning"], description: "Полимер для блеска и расчесывания" },
  "aloe barbadensis leaf juice": { name: "Aloe Barbadensis Leaf Juice", rating: "good", category: "soothing", functions: ["soothing", "hydration"], description: "Сок алоэ вера" },
  "glycol distearate": { name: "Glycol Distearate", rating: "good", category: "additive", functions: ["opacifier"], description: "Придает жемчужный блеск" },
  "silica": { name: "Silica", rating: "good", category: "other", functions: ["absorbent"], description: "Кремний, матирует и впитывает жир" },
};

function cacheGet(key: string): IngredientDBEntry | null | undefined {
  return cache.get(key);
}

function cacheSet(key: string, value: IngredientDBEntry | null) {
  if (cache.size >= CACHE_MAX && !cache.has(key)) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, value);
}

/** Clear the in-memory cache (useful for testing). */
export function clearCache() {
  cache.clear();
}

// ---------------------------------------------------------------------------
// Exact-match batch resolve (primary path)
// ---------------------------------------------------------------------------
export async function resolveIngredientsByNames(
  rawNames: string[],
): Promise<Map<string, IngredientDBEntry>> {
  const result = new Map<string, IngredientDBEntry>();
  if (rawNames.length === 0) return result;

  // Deduplicate + strip empties
  const names = [...new Set(rawNames.map((n) => n.trim()).filter((n) => n.length > 0))];

  // Check cache first
  const uncached: string[] = [];
  for (const n of names) {
    const lowerName = n.toLowerCase();
    
    // Check LOCAL_DB first for audit purposes and tier 1 simulation
    if (LOCAL_DB[lowerName]) {
      const entry = {
        name: n,
        rating: "good",
        category: "other",
        description: "",
        functions: [],
        pregnancySafe: true,
        comedogenic: 0,
        conflicts: [],
        synergies: [],
        typicalConcentration: "",
        notes: "",
        aliases: [],
        skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
        source: 'local',
        tier: 1,
        verified: true,
        ...LOCAL_DB[lowerName]
      } as IngredientDBEntry;
      result.set(n, entry);
      continue;
    }

    const hit = cacheGet(lowerName);
    if (hit === undefined) {
      uncached.push(n);
    } else if (hit) {
      result.set(n, hit);
    }
  }

  if (uncached.length === 0) return result;

  // RPC exact resolve via Supabase Postgres function
  const { data, error } = await withRetry(() =>
    Promise.resolve(
      supabase.rpc("resolve_ingredients_by_names", {
        search_names: uncached,
      })
    )
  );

  if (error) {
    const isDev = typeof import.meta.env !== 'undefined' ? import.meta.env.DEV : process.env.NODE_ENV === 'development';
    if (isDev) console.error("resolve_ingredients_by_names error:", error);
    // Cache misses as null so we don't hammer the API
    for (const n of uncached) cacheSet(n.toLowerCase(), null);
    return result;
  }

  // Map returned rows back to original search names
  const matched = new Set<string>();
  for (const row of (data ?? []) as any[]) {
    const searchName: string = row.search_name;
    const entry: IngredientDBEntry = {
      id: row.matched_id,
      name: row.matched_name,
      rating: row.rating,
      category: row.category as IngredientCategory,
      description: row.description,
      functions: row.functions ?? [],
      pregnancySafe: row.pregnancy_safe,
      comedogenic: row.comedogenic ?? null,
      conflicts: row.conflicts ?? [],
      synergies: row.synergies ?? [],
      typicalConcentration: row.typical_concentration ?? "",
      notes: row.notes ?? "",
      aliases: row.aliases ?? [],
      skinTypeFit: row.skin_type_fit ?? { oily: 0, dry: 0, sensitive: 0, acne: 0 },
      uvFilterGeneration: row.uv_filter_generation ?? null,
      minEffectivePct: row.min_effective_pct ?? null,
      maxSafePct: row.max_safe_pct ?? null,
      fungalAcneSafe: row.fungal_acne_safe ?? null,
      endocrineDisruptor: row.endocrine_disruptor ?? null,
      carcinogenFlag: row.carcinogen_flag ?? null,
      allergenFlag: row.allergen_flag ?? null,
      source: row.source ?? 'supabase',
    tier: row.tier ?? 2,
    verified: row.verified ?? false,
    spiritApproved: row.spirit_approved ?? false,
    
    // === HAIR FIELDS — Phase 4 ===
      hairFunctions: row.hair_functions ?? [],
      scalpIrritant: row.scalp_irritant ?? false,
      hairPorosityFit: row.hair_porosity_fit ?? { low: 0, medium: 0, high: 0 },
      hairTypeFit: row.hair_type_fit ?? { fine: 0, medium: 0, thick: 0, curly: 0, color_treated: 0, damaged: 0 },
      scalpTypeFit: row.scalp_type_fit ?? { dry: 0, oily: 0, sensitive: 0, dandruff: 0 },
      sulfateFree: row.sulfate_free ?? true,
      waterSoluble: row.water_soluble ?? true,
      filmForming: row.film_forming ?? false,
      dhtBlocker: row.dht_blocker ?? false,
      proteinSensitive: row.protein_sensitive ?? false,
      fungalScalpSafe: row.fungal_scalp_safe ?? true,
    };
    cacheSet(searchName.toLowerCase(), entry);
    result.set(searchName, entry);
    matched.add(searchName.toLowerCase());
  }

  // Mark unmatched as null in cache and record for verification
  const missing = uncached.filter(n => !matched.has(n.toLowerCase()));
  if (missing.length > 0) {
    for (const n of missing) cacheSet(n.toLowerCase(), null);
    logUnknownIngredients(missing).catch(err => console.error("logUnknownIngredients failed:", err));
  }

  return result;
}

/**
 * Records ingredients that were not found in the DB for later admin verification.
 */
async function logUnknownIngredients(names: string[]): Promise<void> {
  if (names.length === 0) return;
  
  try {
    // We use an RPC to upsert the unknown ingredients count
    const { error } = await supabase.rpc("log_unknown_ingredients", {
      ingredient_names: names
    });
    
    if (error && (typeof import.meta.env !== 'undefined' ? import.meta.env.DEV : process.env.NODE_ENV === 'development')) {
      console.warn("Could not log unknown ingredients:", error.message);
    }
  } catch (err) {
    // Fail silently in production, we don't want to block the user
  }
}

// ---------------------------------------------------------------------------
// Advanced Search: filter by safety flags, categories, and concerns
// ---------------------------------------------------------------------------
export interface SearchFilters {
  category?: IngredientCategory;
  pregnancySafe?: boolean;
  fungalAcneSafe?: boolean;
  spiritApproved?: boolean;
  comedogenicMax?: number;
  rating?: "good" | "warning" | "bad";
}

export async function advancedSearchIngredients(
  query: string,
  filters: SearchFilters,
  limit = 20
): Promise<IngredientDBEntry[]> {
  const { data, error } = await supabase.rpc("advanced_ingredient_search", {
    search_query: query.trim(),
    f_category: filters.category,
    f_preg_safe: filters.pregnancySafe,
    f_fa_safe: filters.fungalAcneSafe,
    f_spirit_approved: filters.spiritApproved,
    f_comedo_max: filters.comedogenicMax,
    f_rating: filters.rating,
    result_limit: limit
  });

  if (error) {
    const isDev = typeof import.meta.env !== 'undefined' ? import.meta.env.DEV : process.env.NODE_ENV === 'development';
    if (isDev) console.error("advancedSearchIngredients error:", error);
    return [];
  }

  return ((data ?? []) as any[]).map(row => ({
    id: row.id,
    name: row.name,
    rating: row.rating,
    category: row.category as IngredientCategory,
    description: row.description,
    functions: row.functions ?? [],
    pregnancySafe: row.pregnancy_safe,
    comedogenic: row.comedogenic ?? null,
    conflicts: row.conflicts ?? [],
    synergies: row.synergies ?? [],
    typicalConcentration: row.typical_concentration ?? "",
    notes: row.notes ?? "",
    aliases: row.aliases ?? [],
    skinTypeFit: row.skin_type_fit ?? { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: row.uv_filter_generation ?? null,
    minEffectivePct: row.min_effective_pct ?? null,
    maxSafePct: row.max_safe_pct ?? null,
    fungalAcneSafe: row.fungal_acne_safe ?? null,
    endocrineDisruptor: row.endocrine_disruptor ?? null,
    carcinogenFlag: row.carcinogen_flag ?? null,
    allergenFlag: row.allergen_flag ?? null,
    source: row.source ?? 'supabase',
    tier: row.tier ?? 2,
    verified: row.verified ?? false,
    spiritApproved: row.spirit_approved ?? false,
    hairFunctions: row.hair_functions ?? [],
    scalpIrritant: row.scalp_irritant ?? false,
    hairPorosityFit: row.hair_porosity_fit ?? { low: 0, medium: 0, high: 0 },
    hairTypeFit: row.hair_type_fit ?? { fine: 0, medium: 0, thick: 0, curly: 0, color_treated: 0, damaged: 0 },
    scalpTypeFit: row.scalp_type_fit ?? { dry: 0, oily: 0, sensitive: 0, dandruff: 0 },
    sulfateFree: row.sulfate_free ?? true,
    waterSoluble: row.water_soluble ?? true,
    filmForming: row.film_forming ?? false,
    dhtBlocker: row.dht_blocker ?? false,
    proteinSensitive: row.protein_sensitive ?? false,
    fungalScalpSafe: row.fungal_scalp_safe ?? true,
  }));
}

// ---------------------------------------------------------------------------
// Single-ingredient fuzzy fallback (for spirit chat / rare INCI)
// ---------------------------------------------------------------------------
export async function searchIngredientFuzzy(
  query: string,
  limit = 5,
): Promise<IngredientDBEntry[]> {
  if (!query || query.trim().length < 2) return [];

  const { data, error } = await withRetry(() =>
    Promise.resolve(
      supabase.rpc("search_ingredient_fuzzy", {
        query: query.trim(),
        result_limit: limit,
      })
    )
  );

  if (error) {
    if (import.meta.env.DEV) console.error("search_ingredient_fuzzy error:", error);
    return [];
  }

  return ((data ?? []) as any[]).map((row) => ({
    id: row.id,
    name: row.name,
    rating: row.rating,
    category: row.category as IngredientCategory,
    description: row.description,
    functions: row.functions ?? [],
    pregnancySafe: row.pregnancy_safe,
    comedogenic: row.comedogenic ?? null,
    conflicts: row.conflicts ?? [],
    synergies: row.synergies ?? [],
    typicalConcentration: row.typical_concentration ?? "",
    notes: row.notes ?? "",
    aliases: row.aliases ?? [],
    skinTypeFit: row.skin_type_fit ?? { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: row.uv_filter_generation ?? null,
    minEffectivePct: row.min_effective_pct ?? null,
    maxSafePct: row.max_safe_pct ?? null,
    fungalAcneSafe: row.fungal_acne_safe ?? null,
    endocrineDisruptor: row.endocrine_disruptor ?? null,
    carcinogenFlag: row.carcinogen_flag ?? null,
    allergenFlag: row.allergen_flag ?? null,
    source: row.source ?? 'supabase',
    tier: row.tier ?? 2,
    verified: row.verified ?? false,
    spiritApproved: row.spirit_approved ?? false,
    
    // === HAIR FIELDS — Phase 4 ===
    hairFunctions: row.hair_functions ?? [],
    scalpIrritant: row.scalp_irritant ?? false,
    hairPorosityFit: row.hair_porosity_fit ?? { low: 0, medium: 0, high: 0 },
    hairTypeFit: row.hair_type_fit ?? { fine: 0, medium: 0, thick: 0, curly: 0, color_treated: 0, damaged: 0 },
    scalpTypeFit: row.scalp_type_fit ?? { dry: 0, oily: 0, sensitive: 0, dandruff: 0 },
    sulfateFree: row.sulfate_free ?? true,
    waterSoluble: row.water_soluble ?? true,
    filmForming: row.film_forming ?? false,
    dhtBlocker: row.dht_blocker ?? false,
    proteinSensitive: row.protein_sensitive ?? false,
    fungalScalpSafe: row.fungal_scalp_safe ?? true,
  }));
}

// ---------------------------------------------------------------------------
// Convenience: resolve a single name with exact → fuzzy fallback
// ---------------------------------------------------------------------------
export async function findIngredientByName(
  name: string,
): Promise<IngredientDBEntry | null> {
  const map = await resolveIngredientsByNames([name]);
  const exact = map.get(name);
  if (exact) return exact;

  // Try fuzzy fallback (one result)
  const fuzzy = await searchIngredientFuzzy(name, 1);
  return fuzzy[0] ?? null;
}

// ---------------------------------------------------------------------------
// Admin / seed helper: bulk insert (service_role key only!)
// ---------------------------------------------------------------------------
export async function bulkInsertIngredients(
  entries: IngredientDBEntry[],
): Promise<{ inserted: number; errors: string[] }> {
  const rows = entries.map((e) => ({
    name: e.name,
    rating: e.rating,
    category: e.category,
    description: e.description,
    functions: e.functions,
    pregnancy_safe: e.pregnancySafe,
    comedogenic: e.comedogenic,
    conflicts: e.conflicts,
    synergies: e.synergies,
    typical_concentration: e.typicalConcentration,
    notes: e.notes,
  }));

  const { error } = await supabase.from("ingredients").insert(rows);
  if (error) {
    return { inserted: 0, errors: [error.message] };
  }
  return { inserted: rows.length, errors: [] };
}
