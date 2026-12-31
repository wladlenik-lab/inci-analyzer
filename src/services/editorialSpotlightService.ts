/**
 * editorialSpotlightService.ts (9.8) — fetches published "Hype vs Formula"
 * curated spotlights from Supabase (falling back cleanly to offline seeds)
 * and evaluates EVERY spotlight live through our own analyzer engine.
 */
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { analyzeProductLocally } from './localAnalysisService';
import { glanceProfileKey } from './productGlance';
import { formulaView } from './scoring/formulaView';
import {
  SEED_EDITORIAL_SPOTLIGHTS,
  type EditorialSpotlight,
  type SpotlightTrendTag,
} from '../data/editorialSpotlights';
import type { AnalysisResult, ProductType, UserProfile } from '../types';

export type SpotlightVerdictTier = 'justified' | 'nuanced' | 'overhyped';

export interface EvaluatedSpotlight {
  spotlight: EditorialSpotlight;
  analysis: AnalysisResult;
  score: number;
  verdictTier: SpotlightVerdictTier;
  prohibitedCount: number;
  warningCount: number;
}

interface SpotlightRow {
  id: string;
  slug: string;
  brand: string;
  product_name: string;
  product_type: string;
  catalog_product_id: string | null;
  raw_inci: string;
  trend_tag: string;
  hype_context_ru: string;
  hype_context_en: string;
  editor_note_ru: string;
  editor_note_en: string;
  published: boolean;
  published_at: string;
}

const VALID_TAGS: SpotlightTrendTag[] = ['oliveyoung', 'viral', 'new_launch', 'cult_classic'];

function rowToSpotlight(row: SpotlightRow): EditorialSpotlight {
  const tag = VALID_TAGS.includes(row.trend_tag as SpotlightTrendTag)
    ? (row.trend_tag as SpotlightTrendTag)
    : 'viral';
  return {
    id: row.id,
    slug: row.slug,
    brand: row.brand,
    productName: row.product_name,
    productType: (row.product_type || 'cream') as ProductType,
    catalogProductId: row.catalog_product_id ?? undefined,
    rawInci: row.raw_inci,
    trendTag: tag,
    hypeContextRu: row.hype_context_ru,
    hypeContextEn: row.hype_context_en,
    editorNoteRu: row.editor_note_ru,
    editorNoteEn: row.editor_note_en,
    published: row.published,
    publishedAt: row.published_at,
  };
}

/** Встроенные разборы: показываются сразу, пока сервер не ответил. */
export const offlineSpotlights = (): EditorialSpotlight[] => [...SEED_EDITORIAL_SPOTLIGHTS];

/**
 * Load published spotlights from Supabase, falling back to the verified offline
 * seed digest if offline, unconfigured, or before the table is populated.
 */
export async function loadEditorialSpotlights(): Promise<EditorialSpotlight[]> {
  if (!isSupabaseConfigured) {
    return offlineSpotlights();
  }
  try {
    const { data, error } = await supabase
      .from('editorial_spotlights')
      .select(
        'id, slug, brand, product_name, product_type, catalog_product_id, raw_inci, trend_tag, hype_context_ru, hype_context_en, editor_note_ru, editor_note_en, published, published_at',
      )
      .eq('published', true)
      .order('published_at', { ascending: false })
      .limit(20);

    if (!error && Array.isArray(data) && data.length > 0) {
      return (data as SpotlightRow[]).map(rowToSpotlight);
    }
  } catch {
    /* offline / local mode — serve verified offline seeds */
  }
  return [...SEED_EDITORIAL_SPOTLIGHTS];
}

const evalCache = new Map<string, EvaluatedSpotlight>();

/**
 * Compute live score & verdict tier through `analyzeProductLocally` so the
 * spotlight card NEVER relies on hardcoded marketing numbers.
 */
export async function evaluateSpotlight(
  spotlight: EditorialSpotlight,
  profile: UserProfile,
): Promise<EvaluatedSpotlight> {
  // Разбор зависит от профиля (предупреждения), поэтому и помним его вместе с ним.
  const cacheKey = `${spotlight.id}:${spotlight.rawInci.length}:${glanceProfileKey(profile)}`;
  const cached = evalCache.get(cacheKey);
  if (cached) return cached;

  const analysis = await analyzeProductLocally(
    spotlight.rawInci,
    spotlight.productType,
    `${spotlight.brand} — ${spotlight.productName}`,
    profile,
    spotlight.productName,
  );
  analysis.productName = `${spotlight.brand} — ${spotlight.productName}`;

  const prohibitedCount =
    (analysis.prohibited?.length ?? 0) +
    analysis.ingredients.filter((i) => i.prohibited === true).length;
  const warningCount = analysis.ingredients.filter(
    (i) => i.rating === 'bad' || i.rating === 'warning',
  ).length;
  // Вердикт хайпу — про формулу: беременность читателя его менять не должна.
  const score = formulaView(analysis).overallScore;
  const verdictTier: SpotlightVerdictTier =
    prohibitedCount > 0 || score < 6
      ? 'overhyped'
      : score >= 8 && warningCount <= 1
        ? 'justified'
        : 'nuanced';

  const evaluated: EvaluatedSpotlight = {
    spotlight,
    analysis,
    score,
    verdictTier,
    prohibitedCount,
    warningCount,
  };
  evalCache.set(cacheKey, evaluated);
  return evaluated;
}

export function clearSpotlightEvalCacheForTests(): void {
  evalCache.clear();
}

// ── Admin CRUD (enforced by Supabase RLS `is_current_user_admin()`) ─────────

export async function adminListSpotlights(): Promise<{
  items: EditorialSpotlight[];
  error: string | null;
}> {
  const { data, error } = await supabase
    .from('editorial_spotlights')
    .select(
      'id, slug, brand, product_name, product_type, catalog_product_id, raw_inci, trend_tag, hype_context_ru, hype_context_en, editor_note_ru, editor_note_en, published, published_at',
    )
    .order('published_at', { ascending: false })
    .limit(50);

  if (error) return { items: [], error: error.message };
  return {
    items: ((data ?? []) as SpotlightRow[]).map(rowToSpotlight),
    error: null,
  };
}

export interface UpsertSpotlightPayload {
  slug: string;
  brand: string;
  productName: string;
  productType: ProductType;
  rawInci: string;
  trendTag: SpotlightTrendTag;
  hypeContextRu: string;
  hypeContextEn: string;
  editorNoteRu: string;
  editorNoteEn: string;
  published: boolean;
}

export async function adminUpsertSpotlight(
  payload: UpsertSpotlightPayload,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.from('editorial_spotlights').upsert(
    {
      slug: payload.slug.trim().toLowerCase(),
      brand: payload.brand.trim(),
      product_name: payload.productName.trim(),
      product_type: payload.productType,
      raw_inci: payload.rawInci.trim(),
      trend_tag: payload.trendTag,
      hype_context_ru: payload.hypeContextRu.trim(),
      hype_context_en: payload.hypeContextEn.trim(),
      editor_note_ru: payload.editorNoteRu.trim(),
      editor_note_en: payload.editorNoteEn.trim(),
      published: payload.published,
    },
    { onConflict: 'slug' },
  );
  if (error) return { ok: false, error: error.message };
  evalCache.clear();
  return { ok: true };
}

export async function adminDeleteSpotlight(id: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.from('editorial_spotlights').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  evalCache.clear();
  return { ok: true };
}
