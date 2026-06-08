import { supabase } from '../lib/supabase';
import { IngredientDBEntry } from '../data/ingredientsDatabase';

// Types for admin operations
export interface AdminIngredientFilters {
  search?: string;
  category?: string;
  tier?: number;
  verified?: boolean;
  hasHairData?: boolean;
  source?: string;
}

export interface IngredientValidationResult {
  isValid: boolean;
  errors: string[];
}

export interface BulkImportResult {
  success: number;
  failed: number;
  errors: { name: string; error: string }[];
}

export const CATEGORIES = [
  'active', 'emollient', 'surfactant', 'uv_filter', 'antioxidant',
  'soothing', 'humectant', 'peptide', 'botanical', 'preservative',
  'emulsifier', 'fragrance', 'silicone', 'additive', 'moisturizer', 'other'
];

export const SKIN_FUNCTIONS = [
  'brightening', 'barrier_repair', 'sebum_control', 'anti_inflammatory',
  'anti_aging', 'cell_renewal', 'acne_treatment', 'collagen_boost',
  'wrinkle_reduction', 'hydration', 'plumping', 'exfoliation',
  'pore_minimizing', 'pore_cleansing', 'depigmenting', 'rosacea_treatment',
  'healing', 'soothing', 'sun_protection', 'antioxidant', 'skin_protection',
  'ph_balance', 'keratolytic', 'botox_alternative', 'stabilizer',
  'skin_conditioning', 'cell_energy', 'detox', 'moisturizing',
  'barrier_support', 'antimicrobial', 'circulation'
];

export const HAIR_FUNCTIONS = [
  'cleansing', 'conditioning', 'detangling', 'smoothing', 'shine',
  'frizz_control', 'heat_protection', 'color_protection', 'volume',
  'thickening', 'protein_treatment', 'moisturizing', 'hydration',
  'curl_definition', 'curl_enhancement', 'repair', 'strengthening',
  'damage_prevention', 'breakage_prevention', 'split_end_prevention',
  'scalp_soothing', 'scalp_detox', 'anti_dandruff', 'hair_growth',
  'stimulating', 'clarifying', 'deep_cleansing', 'hold', 'flexible_hold'
];

// Validation
export function validateIngredient(ingredient: Partial<IngredientDBEntry>): IngredientValidationResult {
  const errors: string[] = [];

  if (!ingredient.name || ingredient.name.trim().length < 2) {
    errors.push('Название ингредиента должно быть минимум 2 символа');
  }

  if (!ingredient.category || !CATEGORIES.includes(ingredient.category)) {
    errors.push('Необходимо выбрать валидную категорию');
  }

  if (!ingredient.rating || !['good', 'warning', 'bad', 'unknown'].includes(ingredient.rating)) {
    errors.push('Рейтинг должен быть: good, warning, bad или unknown');
  }

  const com = ingredient.comedogenic;
  if (com !== undefined && com !== null && (com < 0 || com > 5)) {
    errors.push('Comedogenic рейтинг должен быть от 0 до 5');
  }

  const minPct = ingredient.minEffectivePct;
  const maxPct = ingredient.maxSafePct;

  if (minPct !== undefined && minPct !== null && minPct < 0) {
    errors.push('Минимальная эффективная концентрация не может быть отрицательной');
  }

  if (maxPct !== undefined && maxPct !== null && maxPct < 0) {
    errors.push('Максимальная безопасная концентрация не может быть отрицательной');
  }

  if (minPct !== undefined && minPct !== null && maxPct !== undefined && maxPct !== null) {
    if (minPct > maxPct) {
      errors.push('Минимальная концентрация не может быть больше максимальной');
    }
  }

  if (ingredient.skinTypeFit) {
    const fit = ingredient.skinTypeFit;
    ['oily', 'dry', 'sensitive', 'acne'].forEach(key => {
      if (fit[key as keyof typeof fit] !== undefined) {
        const val = fit[key as keyof typeof fit];
        if (val < -1 || val > 1) {
          errors.push(`skinTypeFit.${key} должен быть от -1 до +1`);
        }
      }
    });
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

// Admin Service
export const adminIngredientService = {
  // List with filters and pagination
  async listIngredients(
    filters: AdminIngredientFilters = {},
    page: number = 1,
    limit: number = 50
  ): Promise<{ data: IngredientDBEntry[]; total: number; error?: string }> {
    let query = supabase.from('ingredients').select('*', { count: 'exact' });

    // Apply filters
    if (filters.search) {
      query = query.or(`name.ilike.%${filters.search}%,aliases.cs.{"${filters.search}"}`);
    }
    if (filters.category) {
      query = query.eq('category', filters.category);
    }
    if (filters.tier !== undefined) {
      query = query.eq('tier', filters.tier);
    }
    if (filters.verified !== undefined) {
      query = query.eq('verified', filters.verified);
    }
    if (filters.source) {
      query = query.eq('source', filters.source);
    }
    if (filters.hasHairData) {
      query = query.not('hair_functions', 'is', null).gt('hair_functions', '{}');
    }

    // Pagination
    const from = (page - 1) * limit;
    const to = from + limit - 1;
    query = query.order('name').range(from, to);

    const { data, error, count } = await query;

    if (error) {
      return { data: [], total: 0, error: error.message };
    }

    return { data: data || [], total: count || 0 };
  },

  // Get single ingredient
  async getIngredient(name: string): Promise<{ data: IngredientDBEntry | null; error?: string }> {
    const { data, error } = await supabase
      .from('ingredients')
      .select('*')
      .eq('name', name)
      .single();

    if (error) {
      return { data: null, error: error.message };
    }

    return { data };
  },

  // Create ingredient
  async createIngredient(
    ingredient: Omit<IngredientDBEntry, 'id'>
  ): Promise<{ success: boolean; data?: IngredientDBEntry; error?: string }> {
    // Validate
    const validation = validateIngredient(ingredient);
    if (!validation.isValid) {
      return { success: false, error: validation.errors.join(', ') };
    }

    const { data, error } = await supabase
      .from('ingredients')
      .insert(ingredient)
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data };
  },

  // Update ingredient
  async updateIngredient(
    name: string,
    updates: Partial<IngredientDBEntry>
  ): Promise<{ success: boolean; data?: IngredientDBEntry; error?: string }> {
    // Validate
    const validation = validateIngredient(updates);
    if (!validation.isValid) {
      return { success: false, error: validation.errors.join(', ') };
    }

    const { data, error } = await supabase
      .from('ingredients')
      .update(updates)
      .eq('name', name)
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data };
  },

  // Delete ingredient
  async deleteIngredient(name: string): Promise<{ success: boolean; error?: string }> {
    const { error } = await supabase
      .from('ingredients')
      .delete()
      .eq('name', name);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  },

  // Bulk import
  async bulkImport(ingredients: Omit<IngredientDBEntry, 'id'>[]): Promise<BulkImportResult> {
    const result: BulkImportResult = { success: 0, failed: 0, errors: [] };

    for (const ingredient of ingredients) {
      const validation = validateIngredient(ingredient);
      if (!validation.isValid) {
        result.failed++;
        result.errors.push({
          name: ingredient.name || 'Unknown',
          error: validation.errors.join(', ')
        });
        continue;
      }

      const { error } = await supabase
        .from('ingredients')
        .upsert(ingredient, { onConflict: 'name' });

      if (error) {
        result.failed++;
        result.errors.push({ name: ingredient.name, error: error.message });
      } else {
        result.success++;
      }
    }

    return result;
  },

  // Export all ingredients
  async exportAll(): Promise<{ data: IngredientDBEntry[]; error?: string }> {
    const { data, error } = await supabase
      .from('ingredients')
      .select('*')
      .order('name');

    if (error) {
      return { data: [], error: error.message };
    }

    return { data: data || [] };
  },

  // Get stats
  async getStats(): Promise<{
    total: number;
    byCategory: { category: string; count: number }[];
    byTier: { tier: number; count: number }[];
    bySource: { source: string; count: number }[];
    error?: string;
  }> {
    // Total count
    const { count: total, error: countError } = await supabase
      .from('ingredients')
      .select('*', { count: 'exact', head: true });

    if (countError) {
      return { total: 0, byCategory: [], byTier: [], bySource: [], error: countError.message };
    }

    // By category
    const { data: byCategory, error: catError } = await supabase.rpc('get_ingredient_stats_by_category');
    if (catError) {
      // Fallback to manual query
      const { data } = await supabase.from('ingredients').select('category');
      const counts: Record<string, number> = {};
      data?.forEach((i: any) => {
        counts[i.category] = (counts[i.category] || 0) + 1;
      });
      const categoryStats = Object.entries(counts).map(([category, count]) => ({ category, count }));

      // By tier
      const tierCounts: Record<number, number> = {};
      data?.forEach((i: any) => {
        tierCounts[i.tier || 0] = (tierCounts[i.tier || 0] || 0) + 1;
      });
      const tierStats = Object.entries(tierCounts).map(([tier, count]) => ({ tier: parseInt(tier), count }));

      return {
        total: total || 0,
        byCategory: categoryStats,
        byTier: tierStats,
        bySource: []
      };
    }

    return {
      total: total || 0,
      byCategory: byCategory || [],
      byTier: [],
      bySource: []
    };
  },

  // Check for duplicates
  async checkDuplicates(names: string[]): Promise<{ duplicates: string[]; available: string[] }> {
    const { data } = await supabase
      .from('ingredients')
      .select('name')
      .in('name', names);

    const existing = new Set(data?.map((i: any) => i.name.toLowerCase()) || []);
    const duplicates: string[] = [];
    const available: string[] = [];

    names.forEach(name => {
      if (existing.has(name.toLowerCase())) {
        duplicates.push(name);
      } else {
        available.push(name);
      }
    });

    return { duplicates, available };
  }
};

export default adminIngredientService;
