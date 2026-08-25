import { supabase } from '../lib/supabase';
import type { AnalysisResult } from '../types';

/**
 * Metadata-only row matching 001_consolidated_schema.
 * Full analysis data lives in the client's IndexedDB; Supabase
 * stores only a lightweight preview for share links.
 */
interface SharedAnalysisRow {
  share_id: string;
  product_name: string;
  product_type: string | null;
  overall_score: number | null;
  ingredient_count: number | null;
}

function isDuplicateKeyError(error: { code?: string } | null): boolean {
  return error?.code === '23505';
}

export async function saveSharedAnalysis(
  shareId: string,
  analysis: AnalysisResult,
): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return false;
  }

  const { error } = await supabase.from('shared_analysis').insert({
    share_id: shareId,
    created_by: user.id,
    product_name: analysis.productTypeRu || analysis.productType || 'Product',
    product_type: analysis.productType || null,
    overall_score: analysis.overallScore ?? null,
    ingredient_count: analysis.ingredients?.length ?? null,
  });

  if (!error || isDuplicateKeyError(error)) {
    return true;
  }

  if (import.meta.env.DEV) {
    console.error('Failed to save shared analysis:', error);
  }

  return false;
}

/**
 * Fetches metadata-only shared analysis from Supabase.
 * Returns a partial AnalysisResult reconstructed from the stored
 * preview columns, or null if not found / expired.
 */
export async function getSharedAnalysisById(
  shareId: string,
): Promise<Pick<AnalysisResult, 'id' | 'productType' | 'productTypeRu' | 'overallScore'> | null> {
  const { data, error } = await supabase
    .from('shared_analysis')
    .select('share_id, product_name, product_type, overall_score')
    .eq('share_id', shareId)
    .maybeSingle();

  if (error) {
    if (import.meta.env.DEV) {
      console.error('Failed to fetch shared analysis:', error);
    }
    return null;
  }

  const row = data as SharedAnalysisRow | null;
  if (!row) return null;

  return {
    id: row.share_id,
    productType: row.product_type ?? '',
    productTypeRu: row.product_name,
    overallScore: row.overall_score ?? 0,
  };
}
